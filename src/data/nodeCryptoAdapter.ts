import { createCipheriv, createDecipheriv, pbkdf2, randomBytes } from 'node:crypto';
import { gunzip, gzip } from 'node:zlib';
import { promisify } from 'node:util';
import type { CryptoPort } from '../domain/backup/cryptoPort';

const pbkdf2Async = promisify(pbkdf2);
const gzipAsync = promisify(gzip);
const gunzipAsync = promisify(gunzip);

const GCM_TAG_BYTES = 16;

/**
 * Node.js `crypto` + `zlib` implementation of `CryptoPort`.
 * Byte-compatible with Web Crypto AES-256-GCM (16-byte tag appended to ciphertext)
 * and Android Kotlin `javax.crypto` AES/GCM/NoPadding.
 */
export const nodeCryptoAdapter: CryptoPort = {
  randomBytes(length: number): Uint8Array {
    return new Uint8Array(randomBytes(length));
  },

  async deriveKeyPbkdf2Sha256(
    passphraseUtf8: Uint8Array,
    salt: Uint8Array,
    iterations: number,
    keyLengthBytes: number
  ): Promise<Uint8Array> {
    const derived = await pbkdf2Async(
      Buffer.from(passphraseUtf8),
      Buffer.from(salt),
      iterations,
      keyLengthBytes,
      'sha256'
    );
    return new Uint8Array(derived);
  },

  async encryptAes256Gcm({ key, iv, plaintext, aad }): Promise<Uint8Array> {
    const cipher = createCipheriv('aes-256-gcm', Buffer.from(key), Buffer.from(iv), {
      authTagLength: GCM_TAG_BYTES,
    });
    cipher.setAAD(Buffer.from(aad));
    const encrypted = Buffer.concat([cipher.update(Buffer.from(plaintext)), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return new Uint8Array(Buffer.concat([encrypted, authTag]));
  },

  async decryptAes256Gcm({ key, iv, ciphertextWithTag, aad }): Promise<Uint8Array> {
    const buf = Buffer.from(ciphertextWithTag);
    if (buf.length < GCM_TAG_BYTES) {
      throw new Error('Ciphertext shorter than GCM authentication tag.');
    }
    const ciphertext = buf.subarray(0, buf.length - GCM_TAG_BYTES);
    const authTag = buf.subarray(buf.length - GCM_TAG_BYTES);

    const decipher = createDecipheriv('aes-256-gcm', Buffer.from(key), Buffer.from(iv), {
      authTagLength: GCM_TAG_BYTES,
    });
    decipher.setAAD(Buffer.from(aad));
    decipher.setAuthTag(authTag);

    const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return new Uint8Array(plain);
  },

  async gzip(data: Uint8Array): Promise<Uint8Array> {
    const out = await gzipAsync(Buffer.from(data));
    return new Uint8Array(out);
  },

  async gunzip(data: Uint8Array): Promise<Uint8Array> {
    const out = await gunzipAsync(Buffer.from(data));
    return new Uint8Array(out);
  },

  encodeBase64(bytes: Uint8Array): string {
    return Buffer.from(bytes).toString('base64');
  },

  decodeBase64(base64: string): Uint8Array {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  },
};
