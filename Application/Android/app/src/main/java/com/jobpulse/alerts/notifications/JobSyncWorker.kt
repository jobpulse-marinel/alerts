package com.jobpulse.alerts.notifications

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.jobpulse.alerts.data.JobPulseApi
import com.jobpulse.alerts.data.LocalStore
import com.jobpulse.alerts.data.buildNotifications
import java.util.concurrent.TimeUnit

class JobSyncWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val store = LocalStore(applicationContext)
        val prefs = store.loadPrefs()
        if (!prefs.backgroundSyncEnabled || !prefs.pushEnabled) return Result.success()
        if (store.getSessionCookie().isNullOrBlank()) return Result.success()

        return try {
            val api = JobPulseApi(store)
            val response = api.fetchJobs(force = true)
            val previousSeen = store.loadSeenJobIds()
            val newIds = if (previousSeen.isEmpty()) {
                emptySet()
            } else {
                response.jobs.filter { !previousSeen.contains(it.id) }.map { it.id }.toSet()
            }

            val alerts = store.loadAlerts()
            val notifs = buildNotifications(response.jobs, alerts, prefs, newIds)
            val alreadyNotified = store.loadLastNotifiedIds()
            val fresh = notifs.filter { !alreadyNotified.contains(it.id) && !prefs.readIds.contains(it.id) }

            if (fresh.isNotEmpty()) {
                NotificationHelper.notifyNewMatches(applicationContext, fresh, prefs)
                store.saveLastNotifiedIds(alreadyNotified + fresh.map { it.id })
            }

            store.saveSeenJobIds(response.jobs.map { it.id } + previousSeen)
            Result.success()
        } catch (_: Exception) {
            Result.retry()
        }
    }

    companion object {
        private const val WORK_NAME = "jobpulse_periodic_sync"

        fun schedule(context: Context, enabled: Boolean) {
            val manager = WorkManager.getInstance(context)
            if (!enabled) {
                manager.cancelUniqueWork(WORK_NAME)
                return
            }
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val request = PeriodicWorkRequestBuilder<JobSyncWorker>(15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build()
            manager.enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request,
            )
        }
    }
}
