package expo.modules.hakivaultbackup

import android.util.Base64
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.security.SecureRandom
import java.util.zip.GZIPInputStream
import java.util.zip.GZIPOutputStream
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * Native Android Kotlin CryptoPort adapter for HAKI v1 `.haki` encrypted vaults.
 *
 * Byte-compatible with legacy Web Crypto & Node crypto:
 * - KDF: PBKDF2WithHmacSHA256 (100,000 iterations, 16-byte salt -> 256-bit AES key)
 * - Cipher: AES/GCM/NoPadding (12-byte IV, 128-bit auth tag appended to ciphertext)
 * - AAD: exact key-ordered UTF-8 JSON bytes supplied from TypeScript domain codec
 * - Compression: standard GZIP stream
 */
object HakiVaultCrypto {
  private const val GCM_TAG_LENGTH_BITS = 128
  private const val PBKDF2_ALGORITHM = "PBKDF2WithHmacSHA256"
  private const val AES_GCM_TRANSFORMATION = "AES/GCM/NoPadding"

  private val secureRandom = SecureRandom()

  fun randomBytesBase64(length: Int): String {
    val bytes = ByteArray(length)
    secureRandom.nextBytes(bytes)
    return Base64.encodeToString(bytes, Base64.NO_WRAP)
  }

  fun deriveKeyPbkdf2Sha256(
    passphrase: String,
    saltBase64: String,
    iterations: Int,
    keyLengthBytes: Int
  ): ByteArray {
    val salt = Base64.decode(saltBase64, Base64.DEFAULT)
    val spec = PBEKeySpec(passphrase.toCharArray(), salt, iterations, keyLengthBytes * 8)
    val factory = SecretKeyFactory.getInstance(PBKDF2_ALGORITHM)
    return factory.generateSecret(spec).encoded
  }

  fun encryptAes256Gcm(
    key: ByteArray,
    iv: ByteArray,
    plaintext: ByteArray,
    aad: ByteArray
  ): ByteArray {
    val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION)
    val keySpec = SecretKeySpec(key, "AES")
    val gcmSpec = GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv)
    cipher.init(Cipher.ENCRYPT_MODE, keySpec, gcmSpec)
    cipher.updateAAD(aad)
    return cipher.doFinal(plaintext) // Java appends 16-byte GCM tag to ciphertext
  }

  fun decryptAes256Gcm(
    key: ByteArray,
    iv: ByteArray,
    ciphertextWithTag: ByteArray,
    aad: ByteArray
  ): ByteArray {
    val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION)
    val keySpec = SecretKeySpec(key, "AES")
    val gcmSpec = GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv)
    cipher.init(Cipher.DECRYPT_MODE, keySpec, gcmSpec)
    cipher.updateAAD(aad)
    return cipher.doFinal(ciphertextWithTag)
  }

  fun gzip(data: ByteArray): ByteArray {
    val output = ByteArrayOutputStream()
    GZIPOutputStream(output).use { it.write(data) }
    return output.toByteArray()
  }

  fun gunzip(compressed: ByteArray): ByteArray {
    GZIPInputStream(ByteArrayInputStream(compressed)).use { input ->
      return input.readBytes()
    }
  }
}
