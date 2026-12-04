package com.mysticai.haki.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import com.mysticai.haki.R

class RestTimerWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        val prefs = context.getSharedPreferences("HakiWidgetPrefs", Context.MODE_PRIVATE)
        val remainingSecs = prefs.getInt("timer_remaining_sec", 0)
        val workoutTitle = prefs.getString("workout_title", "Today's Session") ?: "Today's Session"
        val setsLogged = prefs.getInt("workout_sets_logged", 0)
        val setsTotal = prefs.getInt("workout_sets_total", 0)

        val timerStr = if (remainingSecs > 0) {
            val m = remainingSecs / 60
            val s = remainingSecs % 60
            String.format("%02d:%02d", m, s)
        } else "—"

        val progress = if (setsTotal > 0) Math.min(100, (setsLogged * 100) / setsTotal) else 0

        for (appWidgetId in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_rest_timer)
            views.setTextViewText(R.id.tv_rest_timer_countdown, timerStr)
            views.setTextViewText(R.id.tv_workout_title, workoutTitle)
            views.setTextViewText(R.id.tv_workout_set_progress,
                if (setsTotal > 0) "$setsLogged of $setsTotal sets logged" else "Ready to train")
            views.setProgressBar(R.id.view_workout_progress, 100, progress, false)

            val openIntent = Intent(Intent.ACTION_VIEW, Uri.parse("haki://workout"))
            val openPending = PendingIntent.getActivity(context, 601, openIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            views.setOnClickPendingIntent(R.id.widget_rest_timer_root, openPending)
            views.setOnClickPendingIntent(R.id.btn_start_workout, openPending)

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}
