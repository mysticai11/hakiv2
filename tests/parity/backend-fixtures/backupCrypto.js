/**
 * HAKI AES-256-GCM Encrypted Backup Engine (.haki)
 * 100% offline Web Crypto API, zero external dependencies.
 */

export const ENCRYPTED_FORMAT_ID = 'HAKI_ENCRYPTED_VAULT';
export const ENCRYPTED_FORMAT_VERSION = 1;
export const PBKDF2_ITERATIONS = 100000;
export const SALT_BYTES = 16;
export const IV_BYTES = 12;
export const MIN_PASSPHRASE_LENGTH = 6;

function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 8192;
  for (let i = 0; i < bytes.byteLength; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.byteLength));
    binary += String.fromCharCode.apply(null, chunk);
  }
  return btoa(binary);
}

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function compressPayload(bytes) {
  if (typeof CompressionStream !== 'undefined') {
    try {
      const stream = new Response(bytes).body.pipeThrough(new CompressionStream('gzip'));
      const buffer = await new Response(stream).arrayBuffer();
      return { bytes: new Uint8Array(buffer), compressed: true };
    } catch {
      // Fallback to uncompressed
    }
  }
  return { bytes, compressed: false };
}

async function decompressPayload(bytes, isCompressed = true) {
  if (isCompressed && typeof DecompressionStream !== 'undefined') {
    const stream = new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'));
    const buffer = await new Response(stream).arrayBuffer();
    return new Uint8Array(buffer);
  }
  return bytes;
}

async function deriveAesGcmKey(passphrase, saltBytes, iterations = PBKDF2_ITERATIONS) {
  const enc = new TextEncoder();
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return globalThis.crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

function buildAadString(header) {
  return JSON.stringify({
    format: header.format,
    version: header.version,
    appVersion: header.appVersion,
    schemaVersion: header.schemaVersion,
    createdAt: header.createdAt,
    cipher: header.crypto?.cipher,
    kdfAlg: header.crypto?.kdf?.algorithm,
    iterations: header.crypto?.kdf?.iterations,
    salt: header.crypto?.kdf?.salt,
    iv: header.crypto?.iv,
    compressed: header.compressed
  });
}

export function isEncryptedBackup(payloadOrString) {
  if (!payloadOrString) return false;
  try {
    const obj = typeof payloadOrString === 'string' ? JSON.parse(payloadOrString) : payloadOrString;
    return Boolean(obj && obj.format === ENCRYPTED_FORMAT_ID);
  } catch {
    return false;
  }
}

export function inspectBackupHeader(payloadOrString) {
  try {
    const obj = typeof payloadOrString === 'string' ? JSON.parse(payloadOrString) : payloadOrString;
    if (!obj || typeof obj !== 'object') {
      return { isEncrypted: false, valid: false, error: 'Not a valid JSON backup file' };
    }

    if (obj.format === ENCRYPTED_FORMAT_ID) {
      return {
        isEncrypted: true,
        valid: true,
        version: obj.version,
        schemaVersion: obj.schemaVersion,
        createdAt: obj.createdAt,
        cipher: obj.crypto?.cipher || 'AES-GCM',
        iterations: obj.crypto?.kdf?.iterations || PBKDF2_ITERATIONS,
        compressed: Boolean(obj.compressed)
      };
    }

    if (obj.app === 'haki' || obj.app === 'regain' || obj.workouts || obj.weights || obj.profile || obj.profiles) {
      return {
        isEncrypted: false,
        valid: true,
        schemaVersion: obj.schemaVersion || 1,
        exportedAt: obj.exportedAt || obj.createdAt || null,
        stats: obj.stats || {
          workoutsCount: Array.isArray(obj.workouts) ? obj.workouts.length : 0,
          weightsCount: Array.isArray(obj.weights) ? obj.weights.length : 0,
          measurementsCount: Array.isArray(obj.measurements) ? obj.measurements.length : 0
        }
      };
    }

    return { isEncrypted: false, valid: false, error: 'Unrecognized backup file format' };
  } catch (err) {
    return { isEncrypted: false, valid: false, error: err.message };
  }
}

export async function encryptVaultPayload(payload, passphrase) {
  if (!passphrase || typeof passphrase !== 'string' || passphrase.trim().length < MIN_PASSPHRASE_LENGTH) {
    throw new Error(`Passphrase must be at least ${MIN_PASSPHRASE_LENGTH} characters.`);
  }
  if (!payload || typeof payload !== 'object') {
    throw new Error('Backup payload must be a valid object.');
  }

  const cleanPassphrase = passphrase.trim();
  const enc = new TextEncoder();
  const rawBytes = enc.encode(JSON.stringify(payload));
  const { bytes: payloadBytes, compressed } = await compressPayload(rawBytes);

  const salt = globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const derivedKey = await deriveAesGcmKey(cleanPassphrase, salt, PBKDF2_ITERATIONS);

  const header = {
    format: ENCRYPTED_FORMAT_ID,
    version: ENCRYPTED_FORMAT_VERSION,
    appVersion: payload.version || '2.0.0',
    schemaVersion: payload.schemaVersion || 2,
    createdAt: new Date().toISOString(),
    compressed,
    crypto: {
      cipher: 'AES-GCM',
      keyLength: 256,
      tagLength: 128,
      iv: bytesToBase64(iv),
      kdf: {
        algorithm: 'PBKDF2-HMAC-SHA-256',
        iterations: PBKDF2_ITERATIONS,
        salt: bytesToBase64(salt)
      }
    }
  };

  const aadBytes = enc.encode(buildAadString(header));
  const ciphertextBuffer = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aadBytes, tagLength: 128 },
    derivedKey,
    payloadBytes
  );

  const container = {
    ...header,
    ciphertext: bytesToBase64(new Uint8Array(ciphertextBuffer))
  };

  const verified = await decryptVaultPayload(container, cleanPassphrase);
  if (!verified || typeof verified !== 'object') {
    throw new Error('Backup self-verification failed.');
  }
  return container;
}

export async function decryptVaultPayload(container, passphrase) {
  if (!passphrase || typeof passphrase !== 'string') {
    throw new Error('Please enter the backup passphrase.');
  }

  const obj = typeof container === 'string' ? JSON.parse(container) : container;
  if (!obj || obj.format !== ENCRYPTED_FORMAT_ID) {
    throw new Error('Invalid encrypted backup file.');
  }
  if (obj.version !== ENCRYPTED_FORMAT_VERSION) {
    throw new Error(`Unsupported backup version: ${obj.version}.`);
  }

  const cleanPassphrase = passphrase.trim();
  const salt = base64ToBytes(obj.crypto?.kdf?.salt);
  const iv = base64ToBytes(obj.crypto?.iv);
  const iterations = obj.crypto?.kdf?.iterations || PBKDF2_ITERATIONS;
  const ciphertextBytes = base64ToBytes(obj.ciphertext);

  const derivedKey = await deriveAesGcmKey(cleanPassphrase, salt, iterations);
  const aadBytes = new TextEncoder().encode(buildAadString(obj));

  let decryptedBuffer;
  try {
    decryptedBuffer = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: aadBytes, tagLength: 128 },
      derivedKey,
      ciphertextBytes
    );
  } catch {
    throw new Error('Incorrect passphrase or corrupted backup file.');
  }

  const decompressedBytes = await decompressPayload(new Uint8Array(decryptedBuffer), Boolean(obj.compressed));
  const payload = JSON.parse(new TextDecoder().decode(decompressedBytes));
  if (!payload || typeof payload !== 'object') {
    throw new Error('Decrypted payload is invalid.');
  }
  return payload;
}
