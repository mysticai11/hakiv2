package com.mysticai.haki.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import com.mysticai.haki.R

class CalorieMacroWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        val prefs = context.getSharedPreferences("HakiWidgetPrefs", Context.MODE_PRIVATE)
        val calories = prefs.getInt("today_calories", 0)
        val target = prefs.getInt("today_target", 0)
        val p = prefs.getInt("macro_p", 0)
        val c = prefs.getInt("macro_c", 0)
        val f = prefs.getInt("macro_f", 0)

        val progress = if (target > 0) Math.min(100, (calories * 100) / target) else 0

        for (appWidgetId in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_calorie_macro)
            views.setTextViewText(R.id.tv_calorie_total, String.format("%,d", calories))
            views.setTextViewText(R.id.tv_calorie_target, "of ${String.format("%,d", target)} kcal")
            views.setProgressBar(R.id.view_calorie_progress, 100, progress, false)
            views.setTextViewText(R.id.tv_macro_p, "${p}g")
            views.setTextViewText(R.id.tv_macro_c, "${c}g")
            views.setTextViewText(R.id.tv_macro_f, "${f}g")

            // Open food log
            val openIntent = Intent(Intent.ACTION_VIEW, Uri.parse("haki://nutrition"))
            val openPending = PendingIntent.getActivity(context, 301, openIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            views.setOnClickPendingIntent(R.id.widget_calorie_macro_root, openPending)

            // + LOG FOOD pill
            val logIntent = Intent(Intent.ACTION_VIEW, Uri.parse("haki://log-food"))
            val logPending = PendingIntent.getActivity(context, 302, logIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            views.setOnClickPendingIntent(R.id.btn_log_food, logPending)

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}
