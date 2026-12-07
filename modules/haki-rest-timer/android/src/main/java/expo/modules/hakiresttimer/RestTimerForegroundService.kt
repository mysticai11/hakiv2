package expo.modules.hakiresttimer

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat

/**
 * HAKIV2 Android 14-16 Compliant Rest Timer Foreground Service (`specialUse`).
 *
 * Renders an ongoing chronometer countdown notification (`setUsesChronometer(true)` +
 * `setChronometerCountDown(true)`) with `-15s`, `+15s`, and `Skip` action buttons.
 * Persists `rest_ends_at_ms` in SharedPreferences and broadcasts actions back to
 * `HakiRestTimerModule` so JS & SQLite stay in lockstep even across app backgrounding.
 */
class RestTimerForegroundService : Service() {

  companion object {
    const val CHANNEL_ID = "haki_rest_timer_channel"
    const val CHANNEL_NAME = "Workout Rest Timer"
    const val NOTIFICATION_ID = 4109

    const val PREFS_NAME = "haki_rest_timer_prefs"
    const val KEY_ENDS_AT_MS = "rest_ends_at_ms"
    const val KEY_TOTAL_SECONDS = "rest_total_seconds"
    const val KEY_EXERCISE_NAME = "rest_exercise_name"

    const val ACTION_START = "app.haki.strength.rest.START"
    const val ACTION_UPDATE = "app.haki.strength.rest.UPDATE"
    const val ACTION_STOP = "app.haki.strength.rest.STOP"
    const val ACTION_MINUS_15 = "app.haki.strength.rest.MINUS_15"
    const val ACTION_PLUS_15 = "app.haki.strength.rest.PLUS_15"
    const val ACTION_SKIP = "app.haki.strength.rest.SKIP"

    const val BROADCAST_ACTION = "app.haki.strength.rest.EVENT"
    const val EXTRA_EVENT_TYPE = "event_type"
    const val EXTRA_ENDS_AT_MS = "ends_at_ms"
    const val EXTRA_TOTAL_SECONDS = "total_seconds"
    const val EXTRA_EXERCISE_NAME = "exercise_name"

    fun getPersistedEndsAtMs(context: Context): Long {
      return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        .getLong(KEY_ENDS_AT_MS, 0L)
    }
  }

  private val handler = Handler(Looper.getMainLooper())
  private var expiryRunnable: Runnable? = null

  private var endsAtMs: Long = 0L
  private var totalSeconds: Int = 90
  private var exerciseName: String = "Rest timer"
  private var isForegroundPromoted: Boolean = false

  override fun onCreate() {
    super.onCreate()
    ensureNotificationChannel()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_START -> {
        endsAtMs = intent.getLongExtra(EXTRA_ENDS_AT_MS, 0L)
        totalSeconds = intent.getIntExtra(EXTRA_TOTAL_SECONDS, 90)
        exerciseName = intent.getStringExtra(EXTRA_EXERCISE_NAME) ?: "Rest timer"
        persistState(endsAtMs, totalSeconds, exerciseName)
        promoteAndSchedule()
      }
      ACTION_UPDATE -> {
        endsAtMs = intent.getLongExtra(EXTRA_ENDS_AT_MS, endsAtMs)
        totalSeconds = intent.getIntExtra(EXTRA_TOTAL_SECONDS, totalSeconds)
        persistState(endsAtMs, totalSeconds, exerciseName)
        if (endsAtMs <= System.currentTimeMillis()) {
          stopAndClear()
        } else {
          promoteAndSchedule()
        }
      }
      ACTION_MINUS_15 -> {
        val now = System.currentTimeMillis()
        endsAtMs = (endsAtMs - 15_000L).coerceAtLeast(now)
        persistState(endsAtMs, totalSeconds, exerciseName)
        emitBroadcast("adjust_minus_15", endsAtMs)
        if (endsAtMs <= now) {
          stopAndClear()
        } else {
          promoteAndSchedule()
        }
      }
      ACTION_PLUS_15 -> {
        val now = System.currentTimeMillis()
        endsAtMs = (endsAtMs.coerceAtLeast(now)) + 15_000L
        totalSeconds += 15
        persistState(endsAtMs, totalSeconds, exerciseName)
        emitBroadcast("adjust_plus_15", endsAtMs)
        promoteAndSchedule()
      }
      ACTION_SKIP -> {
        emitBroadcast("skip", 0L)
        stopAndClear()
      }
      ACTION_STOP -> {
        stopAndClear()
      }
      else -> {
        val persisted = getPersistedEndsAtMs(this)
        if (persisted > System.currentTimeMillis()) {
          endsAtMs = persisted
          promoteAndSchedule()
        } else {
          stopAndClear()
        }
      }
    }
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    cancelExpiryCallback()
    isForegroundPromoted = false
    super.onDestroy()
  }

  private fun promoteForegroundNow() {
    val notification = buildCountdownNotification()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(
        NOTIFICATION_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
      )
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
    isForegroundPromoted = true
  }

  private fun promoteAndSchedule() {
    promoteForegroundNow()
    scheduleExpiryCallback()
  }

  private fun ensureForegroundBeforeStop() {
    if (!isForegroundPromoted && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      promoteForegroundNow()
    }
  }

  private fun scheduleExpiryCallback() {
    cancelExpiryCallback()
    val delayMs = (endsAtMs - System.currentTimeMillis()).coerceAtLeast(0L)
    val runnable = Runnable {
      emitBroadcast("expired", endsAtMs)
      stopAndClear()
    }
    expiryRunnable = runnable
    handler.postDelayed(runnable, delayMs)
  }

  private fun cancelExpiryCallback() {
    expiryRunnable?.let { handler.removeCallbacks(it) }
    expiryRunnable = null
  }

  private fun stopAndClear() {
    cancelExpiryCallback()
    ensureForegroundBeforeStop()
    persistState(0L, 0, "")
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      stopForeground(STOP_FOREGROUND_REMOVE)
    } else {
      @Suppress("DEPRECATION")
      stopForeground(true)
    }
    isForegroundPromoted = false
    stopSelf()
  }

  private fun persistState(endsAt: Long, totalSec: Int, label: String) {
    getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putLong(KEY_ENDS_AT_MS, endsAt)
      .putInt(KEY_TOTAL_SECONDS, totalSec)
      .putString(KEY_EXERCISE_NAME, label)
      .apply()
  }

  private fun emitBroadcast(eventType: String, currentEndsAtMs: Long) {
    val broadcast = Intent(BROADCAST_ACTION).apply {
      setPackage(packageName)
      putExtra(EXTRA_EVENT_TYPE, eventType)
      putExtra(EXTRA_ENDS_AT_MS, currentEndsAtMs)
    }
    sendBroadcast(broadcast)
  }

  private fun ensureNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val manager = getSystemService(NotificationManager::class.java)
      val channel = NotificationChannel(
        CHANNEL_ID,
        CHANNEL_NAME,
        NotificationManager.IMPORTANCE_LOW
      ).apply {
        description = "Live countdown notification between working sets"
        setShowBadge(false)
      }
      manager.createNotificationChannel(channel)
    }
  }

  private fun buildActionIntent(action: String, requestCode: Int): PendingIntent {
    val intent = Intent(this, RestTimerForegroundService::class.java).apply {
      this.action = action
    }
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    return PendingIntent.getService(this, requestCode, intent, flags)
  }

  private fun buildCountdownNotification(): Notification {
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
    val contentIntent = launchIntent?.let {
      PendingIntent.getActivity(
        this,
        0,
        it,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
    }

    val builder = NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle(if (exerciseName.isBlank()) "Rest timer" else "Rest: $exerciseName")
      .setContentText("Next set coming up")
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setWhen(endsAtMs)
      .setShowWhen(true)
      .setUsesChronometer(true)
      .addAction(0, "-15s", buildActionIntent(ACTION_MINUS_15, 101))
      .addAction(0, "+15s", buildActionIntent(ACTION_PLUS_15, 102))
      .addAction(0, "Skip", buildActionIntent(ACTION_SKIP, 103))

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      builder.setChronometerCountDown(true)
    }
    if (contentIntent != null) {
      builder.setContentIntent(contentIntent)
    }

    return builder.build()
  }
}
