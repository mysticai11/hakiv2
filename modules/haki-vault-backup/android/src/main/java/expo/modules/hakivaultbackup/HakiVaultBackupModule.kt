package expo.modules.hakivaultbackup

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.documentfile.provider.DocumentFile
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import java.nio.charset.StandardCharsets

/**
 * Expo Module #2 (`HakiVaultBackup`):
 * - Opens Android Storage Access Framework folder picker (`ACTION_OPEN_DOCUMENT_TREE`)
 *   and persists URI permission (`takePersistableUriPermission`).
 * - Runs PBKDF2 (100k) + AES-256-GCM + GZIP + atomic SAF write strictly on `Dispatchers.IO`.
 * - Names auto-backups `haki-auto-<timestamp>.haki` and prunes ONLY files matching
 *   `^haki-auto-.*\.haki$` beyond the 7 newest (never touching manual exports or other files).
 */
class HakiVaultBackupModule : Module() {

  companion object {
    private const val REQUEST_CODE_OPEN_TREE = 4192
    private const val PREFS_NAME = "haki_vault_backup_prefs"
    private const val KEY_TREE_URI = "saf_tree_uri"
    private val AUTO_BACKUP_REGEX = Regex("^haki-auto-.+\\.haki$")
    private const val DEFAULT_MAX_RETAIN = 7
  }

  private val ioScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private var pendingFolderPromise: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("HakiVaultBackup")

    OnActivityResult { _, payload ->
      if (payload.requestCode != REQUEST_CODE_OPEN_TREE) return@OnActivityResult
      val promise = pendingFolderPromise ?: return@OnActivityResult
      pendingFolderPromise = null

      if (payload.resultCode != Activity.RESULT_OK) {
        promise.resolve(null)
        return@OnActivityResult
      }

      val uri: Uri? = payload.data?.data
      val context = appContext.reactContext
      if (uri == null || context == null) {
        promise.resolve(null)
        return@OnActivityResult
      }

      try {
        val flags = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
        context.contentResolver.takePersistableUriPermission(uri, flags)
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
          .edit()
          .putString(KEY_TREE_URI, uri.toString())
          .apply()
        promise.resolve(uri.toString())
      } catch (err: Exception) {
        promise.reject("SAF_PERMISSION_ERROR", err.message ?: "Failed to persist folder permission.", err)
      }
    }

    OnDestroy {
      ioScope.cancel()
    }

    AsyncFunction("pickBackupFolder") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("NO_ACTIVITY", "Current Android activity unavailable.", null)
        return@AsyncFunction
      }
      pendingFolderPromise?.resolve(null)
      pendingFolderPromise = promise
      val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
        addFlags(
          Intent.FLAG_GRANT_READ_URI_PERMISSION or
            Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
            Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
        )
      }
      activity.startActivityForResult(intent, REQUEST_CODE_OPEN_TREE)
    }

    AsyncFunction("getPersistedFolderUri") {
      val context = appContext.reactContext ?: return@AsyncFunction null
      context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        .getString(KEY_TREE_URI, null)
    }

    AsyncFunction("clearPersistedFolderUri") {
      val context = appContext.reactContext ?: return@AsyncFunction Unit
      context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        .edit()
        .remove(KEY_TREE_URI)
        .apply()
      Unit
    }

    /**
     * Encrypts vault JSON on `Dispatchers.IO`, atomically writes `haki-auto-<timestamp>.haki`
     * into the persisted SAF folder, and prunes ONLY `haki-auto-*.haki` files beyond `maxRetain`.
     */
    AsyncFunction("writeEncryptedAutoBackup") {
      folderUriString: String,
      vaultJson: String,
      passphrase: String,
      timestampSlug: String,
      createdAtIso: String,
      maxRetain: Int,
      promise: Promise ->

      val context = appContext.reactContext
      if (context == null) {
        promise.reject("NO_CONTEXT", "Android context unavailable.", null)
        return@AsyncFunction
      }

      ioScope.launch {
        try {
          val treeUri = Uri.parse(folderUriString)
          val rootDir = DocumentFile.fromTreeUri(context, treeUri)
          if (rootDir == null || !rootDir.canWrite()) {
            promise.reject("SAF_UNWRITABLE", "Selected backup folder is no longer writable.", null)
            return@launch
          }

          val encryptedContent = HakiVaultCrypto.encryptJsonToHakiString(
            plaintextJson = vaultJson,
            passphrase = passphrase,
            createdAtIso = createdAtIso,
            compress = true
          )
          val bytes = encryptedContent.toByteArray(StandardCharsets.UTF_8)

          val safeSlug = timestampSlug.replace(Regex("[^0-9A-Za-z_-]"), "")
          val fileName = "haki-auto-$safeSlug.haki"

          // Replace if same-second filename exists, then write atomically via OutputStream.
          // Custom MIME type prevents ExternalStorageProvider from appending `.bin` to `.haki`.
          rootDir.findFile(fileName)?.delete()
          val targetFile = rootDir.createFile("application/vnd.haki.vault", fileName)
            ?: throw IllegalStateException("Could not create backup file in SAF folder.")

          context.contentResolver.openOutputStream(targetFile.uri, "wt")?.use { out ->
            out.write(bytes)
            out.flush()
          } ?: throw IllegalStateException("Could not open SAF output stream.")

          // Prune ONLY files matching `haki-auto-*.haki` beyond the newest `keepCount`
          val keepCount = if (maxRetain > 0) maxRetain else DEFAULT_MAX_RETAIN
          val autoFiles = rootDir.listFiles()
            .filter { f -> f.isFile && AUTO_BACKUP_REGEX.matches(f.name ?: "") }
            .sortedByDescending { it.name ?: "" }

          var prunedCount = 0
          if (autoFiles.size > keepCount) {
            for (stale in autoFiles.drop(keepCount)) {
              if (stale.delete()) {
                prunedCount += 1
              }
            }
          }

          promise.resolve(
            mapOf(
              "fileName" to fileName,
              "bytesWritten" to bytes.size,
              "retainedCount" to minOf(autoFiles.size, keepCount),
              "prunedCount" to prunedCount
            )
          )
        } catch (err: Exception) {
          promise.reject("AUTO_BACKUP_FAILED", err.message ?: "Encrypted auto-backup failed.", err)
        }
      }
    }

    AsyncFunction("encryptHakiString") {
      vaultJson: String,
      passphrase: String,
      createdAtIso: String,
      promise: Promise ->
      ioScope.launch {
        try {
          val encrypted = HakiVaultCrypto.encryptJsonToHakiString(
            plaintextJson = vaultJson,
            passphrase = passphrase,
            createdAtIso = createdAtIso,
            compress = true
          )
          promise.resolve(encrypted)
        } catch (err: Exception) {
          promise.reject("ENCRYPT_FAILED", err.message ?: "Encryption failed.", err)
        }
      }
    }

    AsyncFunction("decryptHakiString") {
      hakiJson: String,
      passphrase: String,
      promise: Promise ->
      ioScope.launch {
        try {
          val decrypted = HakiVaultCrypto.decryptHakiStringToJson(hakiJson, passphrase)
          promise.resolve(decrypted)
        } catch (err: Exception) {
          promise.reject("DECRYPT_FAILED", err.message ?: "Wrong passphrase or corrupted backup.", err)
        }
      }
    }
  }
}
