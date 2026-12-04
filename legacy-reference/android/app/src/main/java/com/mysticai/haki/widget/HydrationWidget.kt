package com.mysticai.haki.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import com.mysticai.haki.R

class HydrationWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        val prefs = context.getSharedPreferences("HakiWidgetPrefs", Context.MODE_PRIVATE)
        val water = prefs.getInt("today_water_ml", 0)
        val waterGoal = prefs.getInt("water_goal_ml", 2500)
        val steps = prefs.getInt("today_steps", 0)
        val stepsGoal = prefs.getInt("steps_goal", 10000)

        val waterProgress = if (waterGoal > 0) Math.min(100, (water * 100) / waterGoal) else 0
        val stepsProgress = if (stepsGoal > 0) Math.min(100, (steps * 100) / stepsGoal) else 0

        for (appWidgetId in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_hydration)
            views.setTextViewText(R.id.tv_hydration_value, "${String.format("%,d", water)} ml")
            views.setTextViewText(R.id.tv_hydration_goal, "of ${String.format("%,d", waterGoal)} ml")
            views.setProgressBar(R.id.view_water_progress, 100, waterProgress, false)

            views.setTextViewText(R.id.tv_steps_value, String.format("%,d", steps))
            val goalK = if (stepsGoal >= 1000) "${stepsGoal / 1000}k" else "$stepsGoal"
            views.setTextViewText(R.id.tv_steps_goal, "/ $goalK")
            views.setProgressBar(R.id.view_steps_progress, 100, stepsProgress, false)

            val addWaterIntent = Intent(Intent.ACTION_VIEW, Uri.parse("haki://log-water"))
            val addWaterPending = PendingIntent.getActivity(context, 401, addWaterIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            views.setOnClickPendingIntent(R.id.btn_add_water_250, addWaterPending)

            val openIntent = Intent(Intent.ACTION_VIEW, Uri.parse("haki://water"))
            val openPending = PendingIntent.getActivity(context, 402, openIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            views.setOnClickPendingIntent(R.id.widget_hydration_root, openPending)

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}
