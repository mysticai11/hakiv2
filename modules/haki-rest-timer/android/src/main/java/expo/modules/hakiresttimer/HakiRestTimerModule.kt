package expo.modules.hakiresttimer

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Expo Module #1 (`HakiRestTimer`):
 * Exposes `startRestTimer`, `updateRestTimer`, `stopRestTimer`, `getPersistedEndsAtMs`,
 * and forwards notification button clicks (`-15s`, `+15s`, `Skip`, `expired`) as
 * `"onRestTimerAction"` events to React Native.
 */
class HakiRestTimerModule : Module() {

  private var receiver: BroadcastReceiver? = null

  override fun definition() = ModuleDefinition {
    Name("HakiRestTimer")

    Events("onRestTimerAction")

    OnStartObserving {
      registerReceiverIfNeeded()
    }

    OnStopObserving {
      unregisterReceiverIfNeeded()
    }

    OnDestroy {
      unregisterReceiverIfNeeded()
    }

    AsyncFunction("startRestTimer") { endsAtMs: Double, totalSeconds: Int, exerciseName: String ->
      val context = appContext.reactContext ?: return@AsyncFunction Unit
      val intent = Intent(context, RestTimerForegroundService::class.java).apply {
        action = RestTimerForegroundService.ACTION_START
        putExtra(RestTimerForegroundService.EXTRA_ENDS_AT_MS, endsAtMs.toLong())
        putExtra(RestTimerForegroundService.EXTRA_TOTAL_SECONDS, totalSeconds)
        putExtra(RestTimerForegroundService.EXTRA_EXERCISE_NAME, exerciseName)
      }
      ContextCompat.startForegroundService(context, intent)
      Unit
    }

    AsyncFunction("updateRestTimer") { endsAtMs: Double, totalSeconds: Int ->
      val context = appContext.reactContext ?: return@AsyncFunction Unit
      val intent = Intent(context, RestTimerForegroundService::class.java).apply {
        action = RestTimerForegroundService.ACTION_UPDATE
        putExtra(RestTimerForegroundService.EXTRA_ENDS_AT_MS, endsAtMs.toLong())
        putExtra(RestTimerForegroundService.EXTRA_TOTAL_SECONDS, totalSeconds)
      }
      try {
        context.startService(intent)
      } catch (_: IllegalStateException) {
        // Android 12+ background start restriction: fall back to foreground promotion
        ContextCompat.startForegroundService(context, intent)
      }
      Unit
    }

    AsyncFunction("stopRestTimer") {
      val context = appContext.reactContext ?: return@AsyncFunction Unit
      val intent = Intent(context, RestTimerForegroundService::class.java).apply {
        action = RestTimerForegroundService.ACTION_STOP
      }
      try {
        context.startService(intent)
      } catch (_: IllegalStateException) {
        // Safe cleanup when app is backgrounded on Android 12+
        context.stopService(Intent(context, RestTimerForegroundService::class.java))
        context.getSharedPreferences(RestTimerForegroundService.PREFS_NAME, Context.MODE_PRIVATE)
          .edit()
          .putLong(RestTimerForegroundService.KEY_ENDS_AT_MS, 0L)
          .apply()
      }
      Unit
    }

    AsyncFunction("getPersistedEndsAtMs") {
      val context = appContext.reactContext ?: return@AsyncFunction 0.0
      RestTimerForegroundService.getPersistedEndsAtMs(context).toDouble()
    }
  }

  private fun registerReceiverIfNeeded() {
    if (receiver != null) return
    val context = appContext.reactContext ?: return
    val filter = IntentFilter(RestTimerForegroundService.BROADCAST_ACTION)
    val br = object : BroadcastReceiver() {
      override fun onReceive(ctx: Context?, intent: Intent?) {
        if (intent?.action != RestTimerForegroundService.BROADCAST_ACTION) return
        val actionType = intent.getStringExtra(RestTimerForegroundService.EXTRA_EVENT_TYPE) ?: return
        val endsAtMs = intent.getLongExtra(RestTimerForegroundService.EXTRA_ENDS_AT_MS, 0L)
        sendEvent(
          "onRestTimerAction",
          mapOf(
            "action" to actionType,
            "endsAtMs" to endsAtMs.toDouble()
          )
        )
      }
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      context.registerReceiver(br, filter, Context.RECEIVER_NOT_EXPORTED)
    } else {
      @Suppress("UnspecifiedRegisterReceiverFlag")
      context.registerReceiver(br, filter)
    }
    receiver = br
  }

  private fun unregisterReceiverIfNeeded() {
    val context = appContext.reactContext
    val br = receiver
    if (context != null && br != null) {
      try {
        context.unregisterReceiver(br)
      } catch (_: IllegalArgumentException) {
        // Already unregistered
      }
    }
    receiver = null
  }
}
