package com.jobpulse.alerts

import android.Manifest
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.ui.Modifier
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import com.jobpulse.alerts.ui.JobPulseViewModel
import com.jobpulse.alerts.ui.screens.JobPulseApp
import com.jobpulse.alerts.ui.theme.JobPulseTheme

class MainActivity : ComponentActivity() {
    companion object {
        const val EXTRA_NOTIFICATION_JOB_ID = "jobpulse.notification.job_id"
        const val EXTRA_NOTIFICATION_ID = "jobpulse.notification.id"
    }

    private val viewModel: JobPulseViewModel by viewModels()

    private val requestNotificationsLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) {
        viewModel.refreshPermissionStatus()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        handleNotificationIntent(intent)
        setContent {
            JobPulseTheme {
                // Keep every native screen inside the phone's safe drawing area.
                // This prevents the status/notification bar and gesture/navigation bar
                // from covering login, dashboard, sheets, and bottom navigation.
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .windowInsetsPadding(WindowInsets.safeDrawing),
                ) {
                    JobPulseApp(
                        viewModel = viewModel,
                        onRequestNotificationPermission = ::promptNotificationPermission,
                    )
                }
            }
        }
    }

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleNotificationIntent(intent)
    }

    // Notification taps carry both the target job and notification IDs for in-app routing.
    private fun handleNotificationIntent(intent: android.content.Intent?) {
        val jobId = intent?.getStringExtra(EXTRA_NOTIFICATION_JOB_ID) ?: return
        viewModel.openNotificationJob(jobId, intent.getStringExtra(EXTRA_NOTIFICATION_ID))
        intent.removeExtra(EXTRA_NOTIFICATION_JOB_ID)
        intent.removeExtra(EXTRA_NOTIFICATION_ID)
    }

    override fun onResume() {
        super.onResume()
        viewModel.refreshPermissionStatus()
        viewModel.refreshIfStale()
    }

    private fun promptNotificationPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            requestNotificationsLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        } else {
            viewModel.refreshPermissionStatus()
        }
    }
}
