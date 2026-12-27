package com.jobpulse.alerts

import android.Manifest
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import com.jobpulse.alerts.ui.JobPulseViewModel
import com.jobpulse.alerts.ui.screens.JobPulseApp
import com.jobpulse.alerts.ui.theme.JobPulseTheme

class MainActivity : ComponentActivity() {
    private val viewModel: JobPulseViewModel by viewModels()

    private val requestNotificationsLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) {
        viewModel.refreshPermissionStatus()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            JobPulseTheme {
                JobPulseApp(
                    viewModel = viewModel,
                    onRequestNotificationPermission = ::promptNotificationPermission,
                )
            }
        }
    }

    override fun onResume() {
        super.onResume()
        viewModel.refreshPermissionStatus()
    }

    private fun promptNotificationPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            requestNotificationsLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        } else {
            viewModel.refreshPermissionStatus()
        }
    }
}
