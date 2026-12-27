package com.jobpulse.alerts

import android.app.Application
import com.jobpulse.alerts.data.LocalStore
import com.jobpulse.alerts.notifications.JobSyncWorker
import com.jobpulse.alerts.notifications.NotificationHelper

class JobPulseApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        NotificationHelper.createChannels(this)
        val prefs = LocalStore(this).loadPrefs()
        JobSyncWorker.schedule(this, prefs.backgroundSyncEnabled)
    }
}
