package com.mysticai.haki.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import com.mysticai.haki.R

class StepTrackerWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        val prefs = context.getSharedPreferences("HakiWidgetPrefs", Context.MODE_PRIVATE)
        val weight = prefs.getString("body_weight", "—") ?: "—"
        val delta = prefs.getString("body_weight_delta", "—") ?: "—"
        val streakDays = prefs.getInt("body_weight_streak_days", 0)

        for (appWidgetId in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_step_tracker)
            views.setTextViewText(R.id.tv_step_count, weight)
            views.setTextViewText(R.id.tv_weight_delta, delta)
            views.setTextViewText(R.id.tv_step_goal, if (streakDays > 0) "Logged $streakDays days in a row" else "Track daily weigh-ins")

            val actions = listOf(
                Triple(R.id.btn_weight_log,     501, "haki://log-weight"),
                Triple(R.id.btn_weight_trend,   502, "haki://weight"),
                Triple(R.id.btn_weight_history, 503, "haki://history"),
                Triple(R.id.widget_step_tracker_root, 500, "haki://weight")
            )
            actions.forEach { (viewId, reqCode, url) ->
                val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                val pending = PendingIntent.getActivity(context, reqCode, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
                views.setOnClickPendingIntent(viewId, pending)
            }

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}
