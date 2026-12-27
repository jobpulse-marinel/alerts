package com.jobpulse.alerts.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.VolumeUp
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.jobpulse.alerts.data.Prefs
import com.jobpulse.alerts.data.SoundTone
import com.jobpulse.alerts.ui.theme.JpColors

@Composable
fun PermissionsCard(
    prefs: Prefs,
    notificationPermissionGranted: Boolean,
    soundChannelAllowed: Boolean,
    ringerAudible: Boolean,
    onRequestNotificationPermission: () -> Unit,
    onOpenNotificationSettings: () -> Unit,
    onOpenSoundSettings: () -> Unit,
    onTogglePush: (Boolean) -> Unit,
    onToggleSound: (Boolean) -> Unit,
    onToggleVibration: (Boolean) -> Unit,
    onToggleBackgroundSync: (Boolean) -> Unit,
    onSelectTone: (String) -> Unit,
    onChangeVolume: (Int) -> Unit,
    onTestSound: () -> Unit,
    onSendTestNotification: () -> Unit,
) {
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = JpColors.Surface,
        border = BorderStroke(1.dp, JpColors.Line),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column {
            // Notification permission row
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Notifications", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = JpColors.Ink)
                        Text(
                            if (notificationPermissionGranted) "Allowed on this device."
                            else "Allow JobPulse to alert you when matching remote roles arrive.",
                            fontSize = 12.sp,
                            color = JpColors.Muted,
                        )
                    }
                    Switch(
                        checked = prefs.pushEnabled && notificationPermissionGranted,
                        onCheckedChange = { enabled ->
                            if (enabled && !notificationPermissionGranted) {
                                onRequestNotificationPermission()
                            } else {
                                onTogglePush(enabled)
                            }
                        },
                        colors = SwitchDefaults.colors(checkedTrackColor = JpColors.Ink),
                    )
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (!notificationPermissionGranted) {
                        Button(
                            onClick = onRequestNotificationPermission,
                            shape = RoundedCornerShape(8.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = JpColors.Ink, contentColor = Color.White),
                        ) {
                            Icon(Icons.Outlined.NotificationsActive, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.size(6.dp))
                            Text("Allow notifications", fontSize = 12.5.sp)
                        }
                    } else {
                        OutlinedButton(
                            onClick = onSendTestNotification,
                            shape = RoundedCornerShape(8.dp),
                            border = BorderStroke(1.dp, JpColors.Line),
                        ) {
                            Text("Send test alert", fontSize = 12.5.sp, color = JpColors.Ink)
                        }
                    }
                    OutlinedButton(
                        onClick = onOpenNotificationSettings,
                        shape = RoundedCornerShape(8.dp),
                        border = BorderStroke(1.dp, JpColors.Line),
                    ) {
                        Icon(Icons.Outlined.Settings, contentDescription = null, modifier = Modifier.size(15.dp), tint = JpColors.Muted)
                        Spacer(Modifier.size(6.dp))
                        Text("System settings", fontSize = 12.5.sp, color = JpColors.Ink)
                    }
                }
            }

            HorizontalDivider(color = JpColors.Line)

            // Sound & tone controls
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Alert sound", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = JpColors.Ink)
                        val note = when {
                            !soundChannelAllowed -> "Alert channel sound is muted in system settings."
                            !ringerAudible -> "Device is currently on silent or vibrate."
                            else -> "Play a minimalist tone when new matches arrive."
                        }
                        Text(note, fontSize = 12.sp, color = if (!soundChannelAllowed) JpColors.Warn else JpColors.Muted)
                    }
                    Switch(
                        checked = prefs.soundEnabled,
                        onCheckedChange = onToggleSound,
                        colors = SwitchDefaults.colors(checkedTrackColor = JpColors.Ink),
                    )
                }

                if (prefs.soundEnabled) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        SoundTone.entries.forEach { tone ->
                            val active = prefs.soundTone == tone.id
                            Surface(
                                onClick = {
                                    onSelectTone(tone.id)
                                    onTestSound()
                                },
                                shape = RoundedCornerShape(8.dp),
                                color = if (active) JpColors.Ink else JpColors.SurfaceSubtle,
                                border = BorderStroke(1.dp, if (active) JpColors.Ink else JpColors.Line),
                                modifier = Modifier.weight(1f),
                            ) {
                                Text(
                                    tone.label,
                                    fontSize = 12.5.sp,
                                    fontWeight = FontWeight.Medium,
                                    color = if (active) Color.White else JpColors.Ink,
                                    modifier = Modifier.padding(vertical = 9.dp, horizontal = 12.dp),
                                )
                            }
                        }
                    }

                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Volume", fontSize = 12.sp, color = JpColors.Muted)
                        Slider(
                            value = prefs.soundVolume.toFloat(),
                            onValueChange = { onChangeVolume(it.toInt()) },
                            valueRange = 0f..100f,
                            modifier = Modifier.weight(1f),
                            colors = SliderDefaults.colors(thumbColor = JpColors.Ink, activeTrackColor = JpColors.Ink),
                        )
                        Text("${prefs.soundVolume}%", fontSize = 12.sp, color = JpColors.Ink)
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = onTestSound,
                            shape = RoundedCornerShape(8.dp),
                            border = BorderStroke(1.dp, JpColors.Line),
                        ) {
                            Icon(Icons.Outlined.VolumeUp, contentDescription = null, modifier = Modifier.size(16.dp), tint = JpColors.Ink)
                            Spacer(Modifier.size(6.dp))
                            Text("Preview tone", fontSize = 12.5.sp, color = JpColors.Ink)
                        }
                        if (!soundChannelAllowed) {
                            OutlinedButton(
                                onClick = onOpenSoundSettings,
                                shape = RoundedCornerShape(8.dp),
                                border = BorderStroke(1.dp, JpColors.Line),
                            ) {
                                Text("Sound settings", fontSize = 12.5.sp, color = JpColors.Ink)
                            }
                        }
                    }
                }
            }

            HorizontalDivider(color = JpColors.Line)

            // Vibration toggle
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Vibration", fontSize = 14.sp, fontWeight = FontWeight.Medium, color = JpColors.Ink)
                    Text("Subtle haptic pulse with alert notifications.", fontSize = 12.sp, color = JpColors.Muted)
                }
                Switch(
                    checked = prefs.vibrationEnabled,
                    onCheckedChange = onToggleVibration,
                    colors = SwitchDefaults.colors(checkedTrackColor = JpColors.Ink),
                )
            }

            HorizontalDivider(color = JpColors.Line)

            // Background sync toggle
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Background refresh", fontSize = 14.sp, fontWeight = FontWeight.Medium, color = JpColors.Ink)
                    Text("Check for matching remote postings automatically.", fontSize = 12.sp, color = JpColors.Muted)
                }
                Switch(
                    checked = prefs.backgroundSyncEnabled,
                    onCheckedChange = onToggleBackgroundSync,
                    colors = SwitchDefaults.colors(checkedTrackColor = JpColors.Ink),
                )
            }
        }
    }
    Spacer(Modifier.height(4.dp))
}
