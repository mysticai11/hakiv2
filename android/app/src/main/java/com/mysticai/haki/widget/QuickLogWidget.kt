package com.mysticai.haki.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import com.mysticai.haki.R

class QuickLogWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        for (appWidgetId in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_quick_log)

            val actions = listOf(
                Triple(R.id.btn_quick_workout, 101, "haki://start-workout"),
                Triple(R.id.btn_quick_food,    102, "haki://log-food"),
                Triple(R.id.btn_quick_water,   103, "haki://log-water"),
                Triple(R.id.btn_quick_weight,  104, "haki://log-weight"),
                Triple(R.id.btn_quick_coach,   105, "haki://coach")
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
