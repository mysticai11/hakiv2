package com.mysticai.haki

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.media.MediaScannerConnection
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import androidx.core.view.WindowInsetsControllerCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.mysticai.haki.widget.*
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

@CapacitorPlugin(name = "HakiWidgetBridge")
class HakiWidgetBridgePlugin : Plugin() {

    @PluginMethod
    fun updateWidgetData(call: PluginCall) {
        val data = call.data ?: JSObject()
        val prefs = context.getSharedPreferences("HakiWidgetPrefs", Context.MODE_PRIVATE)
        val editor = prefs.edit()

        if (data.has("todayCalories")) {
            editor.putInt("today_calories", data.optInt("todayCalories", 1850))
        }
        if (data.has("todayTarget")) {
            editor.putInt("today_target", data.optInt("todayTarget", 2400))
        }
        if (data.has("todayWaterMl")) {
            editor.putInt("today_water_ml", data.optInt("todayWaterMl", 2250))
        }
        if (data.has("waterGoalMl")) {
            editor.putInt("water_goal_ml", data.optInt("waterGoalMl", 3000))
        }
        if (data.has("macroP")) {
            editor.putInt("macro_p", data.optInt("macroP", 145))
        }
        if (data.has("macroC")) {
            editor.putInt("macro_c", data.optInt("macroC", 210))
        }
        if (data.has("macroF")) {
            editor.putInt("macro_f", data.optInt("macroF", 55))
        }
        if (data.has("todaySteps")) {
            editor.putInt("today_steps", data.optInt("todaySteps", 8420))
        }
        if (data.has("stepsGoal")) {
            editor.putInt("steps_goal", data.optInt("stepsGoal", 10000))
        }
        if (data.has("timerRemainingSec")) {
            editor.putInt("timer_remaining_sec", data.optInt("timerRemainingSec", 90))
        }
        if (data.has("streakWeeks")) {
            editor.putInt("streak_weeks", data.optInt("streakWeeks", 4))
        }
        if (data.has("sessionsThisWeek")) {
            editor.putInt("sessions_this_week", data.optInt("sessionsThisWeek", 3))
        }
        // Coach payload
        if (data.has("coachPhase")) {
            editor.putString("coach_phase", data.optString("coachPhase", "CUT").uppercase())
        }
        if (data.has("coachBand")) {
            editor.putString("coach_band", data.optString("coachBand", "SOLID").uppercase())
        }
        if (data.has("coachBpScore")) {
            editor.putInt("coach_bp_score", data.optInt("coachBpScore", 74))
        }
        if (data.has("coachBottleneck")) {
            editor.putString("coach_bottleneck", data.optString("coachBottleneck", ""))
        }
        // Body weight
        if (data.has("bodyWeight")) {
            editor.putString("body_weight", data.optString("bodyWeight", "—"))
        }
        if (data.has("bodyWeightDelta")) {
            editor.putString("body_weight_delta", data.optString("bodyWeightDelta", "—"))
        }
        if (data.has("bodyWeightStreakDays")) {
            editor.putInt("body_weight_streak_days", data.optInt("bodyWeightStreakDays", 0))
        }
        // Training consistency
        if (data.has("consistencyPct")) {
            editor.putInt("consistency_pct", data.optInt("consistencyPct", 0))
        }
        if (data.has("weekDaysTrained")) {
            editor.putString("week_days_trained", data.optString("weekDaysTrained", "0,0,0,0,0,0,0"))
        }
        // Workout session
        if (data.has("workoutTitle")) {
            editor.putString("workout_title", data.optString("workoutTitle", ""))
        }
        if (data.has("workoutSetsLogged")) {
            editor.putInt("workout_sets_logged", data.optInt("workoutSetsLogged", 0))
        }
        if (data.has("workoutSetsTotal")) {
            editor.putInt("workout_sets_total", data.optInt("workoutSetsTotal", 0))
        }
        editor.apply()

        // Trigger widget broadcasts
        val widgetClasses = arrayOf(
            QuickLogWidget::class.java,
            TodayCockpitWidget::class.java,
            CalorieMacroWidget::class.java,
            HydrationWidget::class.java,
            StepTrackerWidget::class.java,
            RestTimerWidget::class.java,
            StreakProgressWidget::class.java
        )

        val appWidgetManager = AppWidgetManager.getInstance(context)
        for (widgetClass in widgetClasses) {
            val ids = appWidgetManager.getAppWidgetIds(ComponentName(context, widgetClass))
            if (ids.isNotEmpty()) {
                val intent = Intent(context, widgetClass).apply {
                    action = AppWidgetManager.ACTION_APPWIDGET_UPDATE
                    putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
                }
                context.sendBroadcast(intent)
            }
        }

        call.resolve(JSObject().put("success", true))
    }

    @PluginMethod
    fun getPendingActions(call: PluginCall) {
        val prefs = context.getSharedPreferences("HakiWidgetPrefs", Context.MODE_PRIVATE)
        val actionsJson = prefs.getString("pending_actions", "[]") ?: "[]"
        try {
            val jsonArr = JSONArray(actionsJson)
            val resArr = JSArray()
            for (i in 0 until jsonArr.length()) {
                resArr.put(jsonArr.getJSONObject(i))
            }
            val ret = JSObject()
            ret.put("actions", resArr)
            call.resolve(ret)
        } catch (e: Exception) {
            val ret = JSObject()
            ret.put("actions", JSArray())
            call.resolve(ret)
        }
    }

    @PluginMethod
    fun acknowledgeActions(call: PluginCall) {
        val prefs = context.getSharedPreferences("HakiWidgetPrefs", Context.MODE_PRIVATE)
        val uuidsToAck = call.getArray("uuids")
        if (uuidsToAck != null && uuidsToAck.length() > 0) {
            try {
                val currentJson = prefs.getString("pending_actions", "[]") ?: "[]"
                val currentArr = JSONArray(currentJson)
                val remainingArr = JSONArray()
                val ackSet = HashSet<String>()
                for (i in 0 until uuidsToAck.length()) {
                    ackSet.add(uuidsToAck.getString(i))
                }
                for (i in 0 until currentArr.length()) {
                    val obj = currentArr.getJSONObject(i)
                    val uuid = if (obj.has("uuid")) obj.getString("uuid") else obj.optString("id", "")
                    if (!ackSet.contains(uuid)) {
                        remainingArr.put(obj)
                    }
                }
                prefs.edit().putString("pending_actions", remainingArr.toString()).apply()
            } catch (e: Exception) {
                prefs.edit().remove("pending_actions").apply()
            }
        }
        call.resolve(JSObject().put("success", true))
    }

    @PluginMethod
    fun syncSystemBars(call: PluginCall) {
        val isLight = call.getBoolean("isLight", false) ?: false
        val bgHex = call.getString("bgHex") ?: if (isLight) "#F2EFE9" else "#050507"
        val act = activity ?: run {
            call.resolve(JSObject().put("ok", false))
            return
        }
        act.runOnUiThread {
            try {
                val color = Color.parseColor(bgHex)
                val win = act.window
                win.decorView.setBackgroundColor(color)
                win.statusBarColor = color
                win.navigationBarColor = color
                val controller = WindowInsetsControllerCompat(win, win.decorView)
                controller.isAppearanceLightStatusBars = isLight
                controller.isAppearanceLightNavigationBars = isLight
                bridge?.webView?.setBackgroundColor(color)
            } catch (_: Exception) {}
            call.resolve(JSObject().put("ok", true))
        }
    }

    @PluginMethod
    fun saveImageToGallery(call: PluginCall) {
        val rawBase64 = call.getString("base64")?.trim()
        if (rawBase64.isNullOrEmpty()) {
            call.resolve(JSObject().put("ok", false).put("error", "Missing image data"))
            return
        }
        val cleanBase64 = if (rawBase64.contains(",")) rawBase64.substringAfter(",") else rawBase64
        val filename = call.getString("filename")?.takeIf { it.isNotBlank() }
            ?: "haki-poster-${System.currentTimeMillis()}.png"
        val mimeType = call.getString("mimeType")?.takeIf { it.isNotBlank() } ?: "image/png"
        val album = call.getString("album")?.takeIf { it.isNotBlank() } ?: "HAKI"

        val bytes = try {
            Base64.decode(cleanBase64, Base64.DEFAULT)
        } catch (e: Exception) {
            call.resolve(JSObject().put("ok", false).put("error", e.message ?: "Invalid base64 image"))
            return
        }

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val resolver = context.contentResolver
                val relativePath = Environment.DIRECTORY_PICTURES + File.separator + album
                val values = ContentValues().apply {
                    put(MediaStore.Images.Media.DISPLAY_NAME, filename)
                    put(MediaStore.Images.Media.MIME_TYPE, mimeType)
                    put(MediaStore.Images.Media.RELATIVE_PATH, relativePath)
                    put(MediaStore.Images.Media.IS_PENDING, 1)
                }
                val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                if (uri == null) {
                    call.resolve(JSObject().put("ok", false).put("error", "Could not allocate gallery entry"))
                    return
                }
                try {
                    val os = resolver.openOutputStream(uri)
                        ?: throw IllegalStateException("Could not open gallery output stream")
                    os.use { stream ->
                        stream.write(bytes)
                        stream.flush()
                    }
                    val doneValues = ContentValues().apply {
                        put(MediaStore.Images.Media.IS_PENDING, 0)
                    }
                    resolver.update(uri, doneValues, null, null)
                    call.resolve(
                        JSObject()
                            .put("ok", true)
                            .put("uri", uri.toString())
                            .put("album", "Pictures/$album")
                    )
                } catch (writeErr: Exception) {
                    try {
                        resolver.delete(uri, null, null)
                    } catch (_: Exception) {}
                    call.resolve(JSObject().put("ok", false).put("error", writeErr.message ?: "Could not write gallery image"))
                }
            } else {
                @Suppress("DEPRECATION")
                val picturesDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES)
                val targetDir = File(picturesDir, album)
                if (!targetDir.exists()) targetDir.mkdirs()
                val outFile = File(targetDir, filename)
                FileOutputStream(outFile).use { stream ->
                    stream.write(bytes)
                    stream.flush()
                }
                MediaScannerConnection.scanFile(
                    context,
                    arrayOf(outFile.absolutePath),
                    arrayOf(mimeType),
                    null
                )
                call.resolve(
                    JSObject()
                        .put("ok", true)
                        .put("uri", outFile.absolutePath)
                        .put("album", "Pictures/$album")
                )
            }
        } catch (e: Exception) {
            call.resolve(JSObject().put("ok", false).put("error", e.message ?: "Failed to save to gallery"))
        }
    }
}
