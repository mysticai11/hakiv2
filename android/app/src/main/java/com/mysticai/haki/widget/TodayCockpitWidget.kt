package com.mysticai.haki.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import com.mysticai.haki.R

class TodayCockpitWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        val prefs = context.getSharedPreferences("HakiWidgetPrefs", Context.MODE_PRIVATE)
        val calories = prefs.getInt("today_calories", 0)
        val water = prefs.getInt("today_water_ml", 0)
        val coachPhase = prefs.getString("coach_phase", "—") ?: "—"
        val coachBand = prefs.getString("coach_band", "—") ?: "—"
        val coachBpScore = prefs.getInt("coach_bp_score", 0)
        val coachBottleneck = prefs.getString("coach_bottleneck", "Open HAKI to load your data") ?: "Open HAKI to load your data"

        val waterL = String.format("%.2fL", water / 1000.0)

        for (appWidgetId in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_today_cockpit)
            views.setTextViewText(R.id.tv_cockpit_phase_pill, coachPhase)
            views.setTextViewText(R.id.tv_cockpit_bp_score, coachBpScore.toString())
            views.setTextViewText(R.id.tv_cockpit_band, coachBand)
            views.setTextViewText(R.id.tv_cockpit_bottleneck, coachBottleneck)
            views.setTextViewText(R.id.tv_cockpit_calories, String.format("%,d", calories))
            views.setTextViewText(R.id.tv_cockpit_water, waterL)

            val openIntent = Intent(Intent.ACTION_VIEW, Uri.parse("haki://coach"))
            val openPending = PendingIntent.getActivity(context, 201, openIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            views.setOnClickPendingIntent(R.id.widget_today_cockpit_root, openPending)
            views.setOnClickPendingIntent(R.id.btn_open_coach, openPending)

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}
