package expo.modules.hakivaultbackup

import android.util.Base64
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.nio.charset.StandardCharsets
import java.security.SecureRandom
import java.util.Locale
import java.util.zip.GZIPInputStream
import java.util.zip.GZIPOutputStream
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * Byte-compatible v1 `.haki` crypto implementation matching `src/domain/backup/hakiCodec.ts`
 * and `/legacy-reference/src/data/backupCrypto.js`:
 * - format: "HAKI_ENCRYPTED_VAULT", version: 1, appVersion: "2.0.0", schemaVersion: 3
 * - Cipher: AES-256-GCM ("AES-GCM", 256-bit key, 12-byte IV, 128-bit appended auth tag)
 * - KDF: PBKDF2-HMAC-SHA-256 (100,000 iterations, 16-byte salt)
 * - Compression: Optional GZIP (enabled by default on encrypt)
 * - AAD: Exact key-ordered JSON matching `buildV1AadString` in `hakiCodec.ts`:
 *   `{"format","version","appVersion","schemaVersion","createdAt","cipher","kdfAlg","iterations","salt","iv","compressed"}`
 */
object HakiVaultCrypto {
  const val FORMAT = "HAKI_ENCRYPTED_VAULT"
  const val VERSION = 1
  const val DEFAULT_APP_VERSION = "2.0.0"
  const val DEFAULT_SCHEMA_VERSION = 3
  const val CIPHER = "AES-GCM"
  const val KDF_ALGORITHM = "PBKDF2-HMAC-SHA-256"
  const val ITERATIONS = 100_000
  const val SALT_BYTES = 16
  const val IV_BYTES = 12
  const val KEY_LENGTH_BITS = 256
  const val TAG_LENGTH_BITS = 128
  const val MIN_PASSPHRASE_LENGTH = 6

  private val random = SecureRandom()

  private fun b64Encode(bytes: ByteArray): String =
    Base64.encodeToString(bytes, Base64.NO_WRAP)

  private fun b64Decode(value: String): ByteArray =
    Base64.decode(value, Base64.DEFAULT)

  private fun deriveKey(passphrase: String, salt: ByteArray, iterations: Int): SecretKeySpec {
    val factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
    val spec = PBEKeySpec(passphrase.toCharArray(), salt, iterations, KEY_LENGTH_BITS)
    val keyBytes = factory.generateSecret(spec).encoded
    spec.clearPassword()
    return SecretKeySpec(keyBytes, "AES")
  }

  private fun escapeJsonString(value: String): String {
    val sb = StringBuilder(value.length + 2)
    sb.append('"')
    for (ch in value) {
      when (ch) {
        '"' -> sb.append("\\\"")
        '\\' -> sb.append("\\\\")
        '\b' -> sb.append("\\b")
        '\u000C' -> sb.append("\\f")
        '\n' -> sb.append("\\n")
        '\r' -> sb.append("\\r")
        '\t' -> sb.append("\\t")
        else -> {
          if (ch.code < 0x20) {
            sb.append(String.format(Locale.US, "\\u%04x", ch.code))
          } else {
            sb.append(ch)
          }
        }
      }
    }
    sb.append('"')
    return sb.toString()
  }

  /**
   * Builds exact key-ordered JSON AAD matching `buildV1AadString` in `hakiCodec.ts`
   * and `/legacy-reference/src/data/backupCrypto.js:73-87`.
   */
  private fun buildV1AadBytes(
    format: String,
    version: Int,
    appVersion: String?,
    schemaVersion: Int?,
    createdAt: String?,
    cipher: String,
    kdfAlg: String,
    iterations: Int,
    saltB64: String,
    ivB64: String,
    compressed: Boolean
  ): ByteArray {
    val parts = mutableListOf<String>()
    parts.add("\"format\":${escapeJsonString(format)}")
    parts.add("\"version\":$version")
    if (appVersion != null) {
      parts.add("\"appVersion\":${escapeJsonString(appVersion)}")
    }
    if (schemaVersion != null) {
      parts.add("\"schemaVersion\":$schemaVersion")
    }
    if (createdAt != null) {
      parts.add("\"createdAt\":${escapeJsonString(createdAt)}")
    }
    parts.add("\"cipher\":${escapeJsonString(cipher)}")
    parts.add("\"kdfAlg\":${escapeJsonString(kdfAlg)}")
    parts.add("\"iterations\":$iterations")
    parts.add("\"salt\":${escapeJsonString(saltB64)}")
    parts.add("\"iv\":${escapeJsonString(ivB64)}")
    parts.add("\"compressed\":$compressed")
    return ("{" + parts.joinToString(",") + "}").toByteArray(StandardCharsets.UTF_8)
  }

  private fun gzip(input: ByteArray): ByteArray {
    val out = ByteArrayOutputStream()
    GZIPOutputStream(out).use { it.write(input) }
    return out.toByteArray()
  }

  private fun gunzip(input: ByteArray): ByteArray {
    val out = ByteArrayOutputStream()
    GZIPInputStream(ByteArrayInputStream(input)).use { stream ->
      val buf = ByteArray(4096)
      var read = stream.read(buf)
      while (read != -1) {
        out.write(buf, 0, read)
        read = stream.read(buf)
      }
    }
    return out.toByteArray()
  }

  fun encryptJsonToHakiString(
    plaintextJson: String,
    passphrase: String,
    createdAtIso: String,
    compress: Boolean = true,
    appVersion: String = DEFAULT_APP_VERSION,
    schemaVersion: Int = DEFAULT_SCHEMA_VERSION
  ): String {
    require(passphrase.length >= MIN_PASSPHRASE_LENGTH) {
      "Passphrase must be at least $MIN_PASSPHRASE_LENGTH characters."
    }

    val salt = ByteArray(SALT_BYTES).also { random.nextBytes(it) }
    val iv = ByteArray(IV_BYTES).also { random.nextBytes(it) }
    val saltB64 = b64Encode(salt)
    val ivB64 = b64Encode(iv)

    val rawBytes = plaintextJson.toByteArray(StandardCharsets.UTF_8)
    val payloadBytes = if (compress) gzip(rawBytes) else rawBytes
    val aad = buildV1AadBytes(
      format = FORMAT,
      version = VERSION,
      appVersion = appVersion,
      schemaVersion = schemaVersion,
      createdAt = createdAtIso,
      cipher = CIPHER,
      kdfAlg = KDF_ALGORITHM,
      iterations = ITERATIONS,
      saltB64 = saltB64,
      ivB64 = ivB64,
      compressed = compress
    )

    val key = deriveKey(passphrase, salt, ITERATIONS)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(TAG_LENGTH_BITS, iv))
    cipher.updateAAD(aad)
    val ciphertextWithTag = cipher.doFinal(payloadBytes)

    val kdfObj = JSONObject().apply {
      put("algorithm", KDF_ALGORITHM)
      put("iterations", ITERATIONS)
      put("salt", saltB64)
    }

    val cryptoObj = JSONObject().apply {
      put("cipher", CIPHER)
      put("keyLength", KEY_LENGTH_BITS)
      put("tagLength", TAG_LENGTH_BITS)
      put("iv", ivB64)
      put("kdf", kdfObj)
    }

    val container = JSONObject().apply {
      put("format", FORMAT)
      put("version", VERSION)
      put("appVersion", appVersion)
      put("schemaVersion", schemaVersion)
      put("createdAt", createdAtIso)
      put("compressed", compress)
      put("crypto", cryptoObj)
      put("ciphertext", b64Encode(ciphertextWithTag))
    }
    return container.toString()
  }

  fun decryptHakiStringToJson(hakiJson: String, passphrase: String): String {
    val obj = JSONObject(hakiJson)
    val format = obj.optString("format")
    require(format == FORMAT) { "Not a valid .haki vault file." }

    val version = obj.optInt("version", VERSION)
    val appVersion = if (obj.has("appVersion") && !obj.isNull("appVersion")) obj.getString("appVersion") else null
    val schemaVersion = if (obj.has("schemaVersion") && !obj.isNull("schemaVersion")) obj.getInt("schemaVersion") else null
    val createdAt = if (obj.has("createdAt") && !obj.isNull("createdAt")) obj.getString("createdAt") else null
    val compressed = obj.optBoolean("compressed", false)

    val cryptoObj = obj.getJSONObject("crypto")
    val cipherName = cryptoObj.optString("cipher", CIPHER)
    val tagBits = cryptoObj.optInt("tagLength", TAG_LENGTH_BITS)
    val ivB64 = cryptoObj.getString("iv")
    val kdfObj = cryptoObj.getJSONObject("kdf")
    val kdfAlg = kdfObj.optString("algorithm", KDF_ALGORITHM)
    val iterations = kdfObj.optInt("iterations", ITERATIONS)
    val saltB64 = kdfObj.getString("salt")
    val ciphertextB64 = obj.getString("ciphertext")

    val salt = b64Decode(saltB64)
    val iv = b64Decode(ivB64)
    val ciphertextWithTag = b64Decode(ciphertextB64)
    val aad = buildV1AadBytes(
      format = format,
      version = version,
      appVersion = appVersion,
      schemaVersion = schemaVersion,
      createdAt = createdAt,
      cipher = cipherName,
      kdfAlg = kdfAlg,
      iterations = iterations,
      saltB64 = saltB64,
      ivB64 = ivB64,
      compressed = compressed
    )

    val key = deriveKey(passphrase, salt, iterations)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(tagBits, iv))
    cipher.updateAAD(aad)
    val plainBytes = cipher.doFinal(ciphertextWithTag)

    val finalBytes = if (compressed) gunzip(plainBytes) else plainBytes
    return String(finalBytes, StandardCharsets.UTF_8)
  }
}
