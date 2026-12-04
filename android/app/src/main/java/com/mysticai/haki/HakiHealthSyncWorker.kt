package com.mysticai.haki

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.time.TimeRangeFilter
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.time.LocalDate
import java.time.ZoneId

/**
 * HAKI Background Health Connect Sync Worker
 * Periodically pulls steps and persists to local SharedPreferences
 * with source-based deduplication to prevent double-counting.
 */
class HakiHealthSyncWorker(
    appContext: Context,
    workerParams: WorkerParameters
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        try {
            val context = applicationContext
            val client = HealthConnectClient.getOrCreate(context)
            val stepsPermission = HealthPermission.getReadPermission(StepsRecord::class)

            val granted = client.permissionController.getGrantedPermissions().contains(stepsPermission)
            if (!granted) {
                return@withContext Result.success()
            }

            val zone = ZoneId.systemDefault()
            val today = LocalDate.now(zone)
            val startOfDay = today.atStartOfDay(zone).toInstant()
            val now = java.time.Instant.now()

            val response = client.aggregate(
                AggregateRequest(
                    metrics = setOf(StepsRecord.COUNT_TOTAL),
                    timeRangeFilter = TimeRangeFilter.between(startOfDay, now)
                )
            )

            val steps = response[StepsRecord.COUNT_TOTAL] ?: 0L
            val dateKey = today.toString()

            // Persist to Capacitor Preferences
            val prefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE)
            val currentStepsJson = prefs.getString("haki_steps_by_date", "{}") ?: "{}"
            val currentSourcesJson = prefs.getString("haki_steps_source_by_date", "{}") ?: "{}"

            val stepsObj = JSONObject(currentStepsJson)
            val sourcesObj = JSONObject(currentSourcesJson)

            stepsObj.put(dateKey, steps)
            sourcesObj.put(dateKey, "health_connect")

            prefs.edit()
                .putString("haki_steps_by_date", stepsObj.toString())
                .putString("haki_steps_source_by_date", sourcesObj.toString())
                .apply()

            Result.success()
        } catch (e: Exception) {
            Result.retry()
        }
    }
}
