package com.jobpulse.alerts.ui.screens

import android.annotation.SuppressLint
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.jobpulse.alerts.data.JobPulseApi
import com.jobpulse.alerts.ui.AuthErrorKind
import com.jobpulse.alerts.ui.AuthStatus
import com.jobpulse.alerts.ui.theme.JpColors
import java.net.URI

/**
 * Loads the exact same-origin JobPulse sign-in page inside a scoped WebView so
 * Cloudflare Turnstile verification and the __Host-jobpulse_session cookie work
 * identically to the web deployment with zero security bypass.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun LoginWebScreen(
    authStatus: AuthStatus,
    authErrorKind: AuthErrorKind,
    origin: String,
    onRetry: () -> Unit,
    onSessionCaptured: (String) -> Unit,
) {
    val allowedHost = runCatching { URI(origin).host?.lowercase() }.getOrNull()

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(JpColors.Bg),
        contentAlignment = Alignment.Center,
    ) {
        when (authStatus) {
            AuthStatus.CHECKING -> {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("JobPulse", fontSize = 22.sp, fontWeight = FontWeight.SemiBold, color = JpColors.Ink)
                    Spacer(Modifier.height(6.dp))
                    Text("Remote job feed & alerts", fontSize = 13.sp, color = JpColors.Faint)
                    Spacer(Modifier.height(24.dp))
                    CircularProgressIndicator(
                        modifier = Modifier.size(22.dp),
                        color = JpColors.Ink,
                        strokeWidth = 2.dp,
                    )
                    Spacer(Modifier.height(10.dp))
                    Text("Loading JobPulse...", fontSize = 13.sp, color = JpColors.Muted)
                }
            }

            AuthStatus.ERROR -> {
                val (title, body) = when (authErrorKind) {
                    AuthErrorKind.SETUP ->
                        "Sign-in isn't ready yet" to "Finish setting up access for this deployment, then try again."
                    AuthErrorKind.UNAVAILABLE ->
                        "Sign-in is temporarily unavailable" to "Please wait a moment and try again."
                    AuthErrorKind.NETWORK ->
                        "Couldn't open JobPulse" to "Please check your connection and try again."
                }
                Column(
                    modifier = Modifier.padding(horizontal = 24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text("JobPulse", fontSize = 20.sp, fontWeight = FontWeight.SemiBold, color = JpColors.Ink)
                    Spacer(Modifier.height(4.dp))
                    Text("Remote job feed & alerts", fontSize = 13.sp, color = JpColors.Faint)
                    Spacer(Modifier.height(24.dp))
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = JpColors.Surface,
                        border = BorderStroke(1.dp, JpColors.Line),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(24.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = JpColors.SurfaceSubtle,
                                border = BorderStroke(1.dp, JpColors.Line),
                                modifier = Modifier.size(40.dp),
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        Icons.Outlined.ErrorOutline,
                                        contentDescription = null,
                                        tint = JpColors.Muted,
                                        modifier = Modifier.size(20.dp),
                                    )
                                }
                            }
                            Text(title, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, color = JpColors.Ink, textAlign = TextAlign.Center)
                            Text(body, fontSize = 13.sp, color = JpColors.Muted, textAlign = TextAlign.Center)
                            Spacer(Modifier.height(4.dp))
                            Button(
                                onClick = onRetry,
                                modifier = Modifier.fillMaxWidth().height(42.dp),
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = JpColors.Ink, contentColor = Color.White),
                            ) {
                                Icon(Icons.Outlined.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.size(8.dp))
                                Text("Try again", fontSize = 14.sp, fontWeight = FontWeight.Medium)
                            }
                        }
                    }
                }
            }

            else -> {
                AndroidView(
                    modifier = Modifier.fillMaxSize(),
                    factory = { context ->
                        val cookieManager = CookieManager.getInstance()
                        cookieManager.setAcceptCookie(true)
                        WebView(context).apply {
                            settings.javaScriptEnabled = true
                            settings.domStorageEnabled = true
                            settings.allowFileAccess = false
                            settings.allowContentAccess = false
                            cookieManager.setAcceptThirdPartyCookies(this, true)
                            webViewClient = object : WebViewClient() {
                                override fun shouldOverrideUrlLoading(
                                    view: WebView?,
                                    request: WebResourceRequest?,
                                ): Boolean {
                                    val uri = request?.url ?: return true
                                    val scheme = uri.scheme?.lowercase().orEmpty()
                                    if (scheme == "about" || scheme == "data" || scheme == "blob") return false
                                    if (scheme != "https") return true
                                    val targetHost = uri.host?.lowercase() ?: return true
                                    // Allow the app origin and Cloudflare Turnstile verification challenge only
                                    return targetHost != allowedHost &&
                                        targetHost != "challenges.cloudflare.com" &&
                                        !targetHost.endsWith(".challenges.cloudflare.com")
                                }

                                override fun onPageFinished(view: WebView?, url: String?) {
                                    super.onPageFinished(view, url)
                                    val cookie = cookieManager.getCookie(origin).orEmpty()
                                    if (cookie.contains("${JobPulseApi.SESSION_COOKIE_NAME}=")) {
                                        onSessionCaptured(cookie)
                                    }
                                }
                            }
                            loadUrl(origin)
                        }
                    },
                )
            }
        }
    }
}
