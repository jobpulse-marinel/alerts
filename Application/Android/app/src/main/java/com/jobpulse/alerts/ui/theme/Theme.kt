package com.jobpulse.alerts.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

object JpColors {
    val Bg = Color(0xFFFAFAFA)
    val Surface = Color(0xFFFFFFFF)
    val SurfaceSubtle = Color(0xFFF4F4F5)
    val Line = Color(0xFFE4E4E7)
    val LineStrong = Color(0xFFD4D4D8)
    val Ink = Color(0xFF18181B)
    val Muted = Color(0xFF52525B)
    val Faint = Color(0xFF71717A)
    val Ok = Color(0xFF15803D)
    val Warn = Color(0xFFB45309)
    val Danger = Color(0xFFB91C1C)
}

private val LightColors = lightColorScheme(
    primary = JpColors.Ink,
    onPrimary = Color.White,
    secondary = JpColors.Muted,
    onSecondary = Color.White,
    background = JpColors.Bg,
    onBackground = JpColors.Ink,
    surface = JpColors.Surface,
    onSurface = JpColors.Ink,
    surfaceVariant = JpColors.SurfaceSubtle,
    onSurfaceVariant = JpColors.Muted,
    outline = JpColors.Line,
    outlineVariant = JpColors.LineStrong,
    error = JpColors.Danger,
    onError = Color.White,
)

private val JobPulseTypography = Typography(
    headlineSmall = TextStyle(
        fontSize = 22.sp,
        fontWeight = FontWeight.SemiBold,
        letterSpacing = (-0.4).sp,
        color = JpColors.Ink,
    ),
    titleMedium = TextStyle(
        fontSize = 15.sp,
        fontWeight = FontWeight.SemiBold,
        letterSpacing = (-0.1).sp,
        color = JpColors.Ink,
    ),
    bodyMedium = TextStyle(
        fontSize = 13.5.sp,
        lineHeight = 20.sp,
        color = JpColors.Muted,
    ),
    labelMedium = TextStyle(
        fontSize = 12.sp,
        fontWeight = FontWeight.Medium,
        color = JpColors.Muted,
    ),
    labelSmall = TextStyle(
        fontSize = 11.sp,
        fontWeight = FontWeight.Medium,
        color = JpColors.Faint,
    ),
)

@Composable
fun JobPulseTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = LightColors,
        typography = JobPulseTypography,
        content = content,
    )
}
