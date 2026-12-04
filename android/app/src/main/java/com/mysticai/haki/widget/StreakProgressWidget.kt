package com.mysticai.haki.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import com.mysticai.haki.R

class StreakProgressWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        val prefs = context.getSharedPreferences("HakiWidgetPrefs", Context.MODE_PRIVATE)
        val streakWeeks = prefs.getInt("streak_weeks", 0)
        val sessionsThisWeek = prefs.getInt("sessions_this_week", 0)
        val consistencyPct = prefs.getInt("consistency_pct", 0)
        // Comma-sep booleans: "1,1,0,1,0,0,0" for Mon-Sun
        val weekDaysTrained = prefs.getString("week_days_trained", "0,0,0,0,0,0,0") ?: "0,0,0,0,0,0,0"
        val ledIds = listOf(R.id.led_mon, R.id.led_tue, R.id.led_wed, R.id.led_thu, R.id.led_fri, R.id.led_sat, R.id.led_sun)
        val ledStates = weekDaysTrained.split(",").mapIndexed { i, v -> (v.trim() == "1") }

        for (appWidgetId in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_streak_progress)
            views.setTextViewText(R.id.tv_streak_weeks, "$streakWeeks WKS")
            views.setTextViewText(R.id.tv_streak_sub, "$sessionsThisWeek sessions this week")
            views.setTextViewText(R.id.tv_consistency_pct, "$consistencyPct%")

            ledIds.forEachIndexed { i, viewId ->
                val trained = ledStates.getOrElse(i) { false }
                views.setInt(viewId, "setBackgroundResource",
                    if (trained) R.drawable.widget_led_on else R.drawable.widget_led_off)
            }

            val intent = Intent(Intent.ACTION_VIEW, Uri.parse("haki://progress"))
            val pending = PendingIntent.getActivity(context, 701, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            views.setOnClickPendingIntent(R.id.widget_streak_progress_root, pending)

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}
