package com.jobpulse.alerts.notifications

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.jobpulse.alerts.MainActivity
import com.jobpulse.alerts.R
import com.jobpulse.alerts.data.NotifItem
import com.jobpulse.alerts.data.Prefs
import com.jobpulse.alerts.data.SoundTone

object NotificationHelper {
    const val CHANNEL_ALERTS = "jobpulse_alerts_sound"
    const val CHANNEL_QUIET = "jobpulse_alerts_quiet"

    fun createChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(NotificationManager::class.java) ?: return

        val alertsChannel = NotificationChannel(
            CHANNEL_ALERTS,
            context.getString(R.string.channel_alerts_name),
            NotificationManager.IMPORTANCE_HIGH,
        ).apply {
            description = context.getString(R.string.channel_alerts_desc)
            enableVibration(true)
            setShowBadge(true)
        }

        val quietChannel = NotificationChannel(
            CHANNEL_QUIET,
            context.getString(R.string.channel_quiet_name),
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = context.getString(R.string.channel_quiet_desc)
            setSound(null, null)
            enableVibration(false)
            setShowBadge(true)
        }

        manager.createNotificationChannel(alertsChannel)
        manager.createNotificationChannel(quietChannel)
    }

    fun hasNotificationPermission(context: Context): Boolean {
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return false
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED
        }
        return true
    }

    fun isChannelSoundAllowed(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true
        val manager = context.getSystemService(NotificationManager::class.java) ?: return true
        val channel = manager.getNotificationChannel(CHANNEL_ALERTS) ?: return true
        return channel.importance >= NotificationManager.IMPORTANCE_DEFAULT
    }

    fun openNotificationSettings(context: Context) {
        val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
            }
        } else {
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.fromParts("package", context.packageName, null)
            }
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
    }

    fun openSoundChannelSettings(context: Context) {
        val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS).apply {
                putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                putExtra(Settings.EXTRA_CHANNEL_ID, CHANNEL_ALERTS)
            }
        } else {
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.fromParts("package", context.packageName, null)
            }
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
    }

    fun sendNotification(
        context: Context,
        id: Int,
        title: String,
        body: String,
        prefs: Prefs,
        jobId: String? = null,
        notificationId: String? = null,
    ) {
        if (!hasNotificationPermission(context)) return

        val openIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            jobId?.let { putExtra(MainActivity.EXTRA_NOTIFICATION_JOB_ID, it) }
            notificationId?.let { putExtra(MainActivity.EXTRA_NOTIFICATION_ID, it) }
        }
        val pendingIntent = PendingIntent.getActivity(
            context,
            id,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val channelId = if (prefs.soundEnabled) CHANNEL_ALERTS else CHANNEL_QUIET
        val builder = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setContentIntent(pendingIntent)
            .setAutoCancel(true)
            .setCategory(NotificationCompat.CATEGORY_RECOMMENDATION)
            .setPriority(if (prefs.soundEnabled) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_LOW)

        if (!prefs.vibrationEnabled) {
            builder.setVibrate(longArrayOf(0L))
        }

        try {
            NotificationManagerCompat.from(context).notify(id, builder.build())
            if (prefs.soundEnabled) {
                SoundPlayer.play(context, SoundTone.fromId(prefs.soundTone), prefs.soundVolume)
            }
        } catch (_: SecurityException) {
            // Permission revoked mid-flight
        }
    }

    fun notifyNewMatches(context: Context, items: List<NotifItem>, prefs: Prefs) {
        if (!prefs.pushEnabled || items.isEmpty() || !hasNotificationPermission(context)) return
        items.take(5).forEachIndexed { index, item ->
            sendNotification(
                context = context,
                id = (item.id.hashCode() and 0x7FFFFFFF) + index,
                title = item.title,
                body = "${item.company} · ${item.platform} — ${item.reason}",
                prefs = prefs,
                jobId = item.jobId,
                notificationId = item.id,
            )
        }
    }

    fun sendTestNotification(context: Context, prefs: Prefs) {
        sendNotification(
            context = context,
            id = 9001,
            title = "JobPulse alert preview",
            body = "Notifications and alert sounds are active on this device.",
            prefs = prefs,
        )
    }
}
