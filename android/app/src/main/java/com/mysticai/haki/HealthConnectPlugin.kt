package com.mysticai.haki

import androidx.activity.result.ActivityResultLauncher
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.ZoneId

@CapacitorPlugin(name = "HealthConnect")
class HealthConnectPlugin : Plugin() {
    private val ioScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val providerPackage = "com.google.android.apps.healthdata"
    private val stepsPermission by lazy {
        HealthPermission.getReadPermission(StepsRecord::class)
    }

    private var permissionLauncher: ActivityResultLauncher<Set<String>>? = null
    private var permissionCall: PluginCall? = null

    override fun load() {
        permissionLauncher = bridge.activity.registerForActivityResult(
            PermissionController.createRequestPermissionResultContract(providerPackage)
        ) { granted ->
            val call = permissionCall ?: return@registerForActivityResult
            permissionCall = null
            call.resolve(JSObject().put("granted", granted.contains(stepsPermission)))
        }
    }

    @PluginMethod
    fun getStatus(call: PluginCall) {
        val status = availabilityStatus()
        if (status != HealthConnectClient.SDK_AVAILABLE) {
            call.resolve(JSObject()
                .put("available", false)
                .put("status", statusName(status)))
            return
        }
        ioScope.launch {
            try {
                val granted = getClient().permissionController
                    .getGrantedPermissions()
                    .contains(stepsPermission)
                call.resolve(JSObject()
                    .put("available", true)
                    .put("status", "available")
                    .put("stepsPermissionGranted", granted))
            } catch (error: SecurityException) {
                call.reject("Health Connect permission denied or revoked: ${error.message}", error)
            } catch (error: Exception) {
                call.reject("Could not check Health Connect permissions: ${error.message}", error)
            }
        }
    }

    @PluginMethod
    fun requestStepsPermission(call: PluginCall) {
        val status = availabilityStatus()
        if (status != HealthConnectClient.SDK_AVAILABLE) {
            call.reject("Health Connect is not available: ${statusName(status)}.")
            return
        }
        if (permissionCall != null) {
            call.reject("A Health Connect permission request is already in progress.")
            return
        }

        ioScope.launch {
            try {
                if (getClient().permissionController.getGrantedPermissions().contains(stepsPermission)) {
                    call.resolve(JSObject().put("granted", true))
                    return@launch
                }
                permissionCall = call
                saveCall(call)
                activity.runOnUiThread {
                    val launcher = permissionLauncher
                    if (launcher == null) {
                        permissionCall = null
                        bridge.releaseCall(call)
                        call.reject("Health Connect permission launcher is unavailable.")
                    } else {
                        launcher.launch(setOf(stepsPermission))
                    }
                }
            } catch (error: Exception) {
                call.reject("Could not request Health Connect permission.", error)
            }
        }
    }

    @PluginMethod
    fun readSteps(call: PluginCall) {
        val dateKey = call.getString("dateKey")
        if (dateKey == null || !Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(dateKey)) {
            call.reject("A local dateKey in YYYY-MM-DD format is required.")
            return
        }
        if (availabilityStatus() != HealthConnectClient.SDK_AVAILABLE) {
            call.reject("Health Connect is not available on this device.")
            return
        }

        ioScope.launch {
            try {
                val client = getClient()
                if (!client.permissionController.getGrantedPermissions().contains(stepsPermission)) {
                    call.reject("Health Connect step permission has not been granted.")
                    return@launch
                }
                val date = LocalDate.parse(dateKey)
                val zone = ZoneId.systemDefault()
                val start = date.atStartOfDay(zone).toInstant()
                val end = date.plusDays(1).atStartOfDay(zone).toInstant()
                val aggregate = client.aggregate(
                    AggregateRequest(
                        metrics = setOf(StepsRecord.COUNT_TOTAL),
                        timeRangeFilter = TimeRangeFilter.between(start, end)
                    )
                )
                call.resolve(JSObject()
                    .put("dateKey", dateKey)
                    .put("steps", aggregate[StepsRecord.COUNT_TOTAL] ?: 0L))
            } catch (error: SecurityException) {
                call.reject("Health Connect permission denied or revoked: ${error.message}", error)
            } catch (error: Exception) {
                call.reject("Could not read steps from Health Connect: ${error.message}", error)
            }
        }
    }

    @PluginMethod
    fun openSettings(call: PluginCall) {
        if (availabilityStatus() != HealthConnectClient.SDK_AVAILABLE) {
            call.reject("Health Connect is not available on this device.")
            return
        }
        try {
            val intent = HealthConnectClient.getHealthConnectManageDataIntent(
                activity,
                providerPackage
            )
            activity.startActivity(intent)
            call.resolve()
        } catch (error: Exception) {
            call.reject("Could not open Health Connect settings.", error)
        }
    }

    @PluginMethod
    fun scheduleBackgroundSync(call: PluginCall) {
        try {
            val constraints = androidx.work.Constraints.Builder()
                .setRequiresBatteryNotLow(true)
                .build()

            val workRequest = androidx.work.PeriodicWorkRequestBuilder<HakiHealthSyncWorker>(
                12, java.util.concurrent.TimeUnit.HOURS
            ).setConstraints(constraints).build()

            androidx.work.WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                "HakiHealthSyncWorker",
                androidx.work.ExistingPeriodicWorkPolicy.KEEP,
                workRequest
            )

            call.resolve(JSObject().put("scheduled", true))
        } catch (e: Exception) {
            call.reject("Failed to schedule Health Connect background sync.", e)
        }
    }

    private fun availabilityStatus(): Int {
        if (android.os.Build.VERSION.SDK_INT < 26) return -1
        return HealthConnectClient.getSdkStatus(activity, providerPackage)
    }

    private fun statusName(status: Int): String = when (status) {
        HealthConnectClient.SDK_AVAILABLE -> "available"
        HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "provider_update_required"
        HealthConnectClient.SDK_UNAVAILABLE -> "unavailable"
        else -> "unsupported_android_version"
    }

    private fun getClient(): HealthConnectClient =
        HealthConnectClient.getOrCreate(activity, providerPackage)
}
