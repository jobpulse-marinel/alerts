package com.jobpulse.alerts.data

import com.jobpulse.alerts.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.concurrent.TimeUnit

sealed class ApiError(message: String) : IOException(message) {
    class AuthNotConfigured : ApiError("Sign-in isn't ready yet for this deployment.")
    class AuthUnavailable : ApiError("Sign-in is temporarily unavailable.")
    class Unauthorized : ApiError("Please sign in again to continue.")
    class EmailNotConfigured : ApiError("Email delivery is not configured yet.")
    class Network(message: String = "Please check your connection and try again.") : ApiError(message)
}

class JobPulseApi(
    private val store: LocalStore,
    baseUrl: String = BuildConfig.JOBPULSE_BASE_URL,
) {
    val origin: String = baseUrl.trimEnd('/')

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    private val client = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .writeTimeout(12, TimeUnit.SECONDS)
        .build()

    private fun Request.Builder.withSessionHeaders(includeOrigin: Boolean = false): Request.Builder {
        store.getSessionCookie()?.takeIf { it.isNotBlank() }?.let {
            header("Cookie", it)
        }
        if (includeOrigin) {
            header("Origin", origin)
        }
        header("Cache-Control", "no-store")
        return this
    }

    suspend fun checkHealth(): HealthResponse = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("$origin/api/health")
            .get()
            .build()
        executeJson(request)
    }

    suspend fun checkSession(): SessionResponse = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("$origin/api/auth/session")
            .withSessionHeaders()
            .get()
            .build()
        client.newCall(request).execute().use { res ->
            val body = res.body?.string().orEmpty()
            val contentType = res.header("Content-Type").orEmpty()
            if (!contentType.contains("application/json")) {
                throw ApiError.Network()
            }
            val parsed = try {
                json.decodeFromString<SessionResponse>(body)
            } catch (_: Exception) {
                throw ApiError.Network()
            }
            if (!res.isSuccessful) {
                when {
                    parsed.code == "auth_not_configured" || !parsed.authConfigured ->
                        throw ApiError.AuthNotConfigured()
                    parsed.code == "auth_unavailable" || res.code >= 500 ->
                        throw ApiError.AuthUnavailable()
                    else -> throw ApiError.Network()
                }
            }
            parsed
        }
    }

    suspend fun logout() = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("$origin/api/auth/logout")
            .withSessionHeaders(includeOrigin = true)
            .post("{}".toRequestBody(jsonMediaType))
            .build()
        try {
            client.newCall(request).execute().use { /* ignore status; clear local cookie */ }
        } finally {
            store.saveSessionCookie(null)
        }
    }

    // force=true is used for explicit refreshes so clients do not mistake a cache hit for a live sync.
    suspend fun fetchJobs(force: Boolean = false): JobsResponse = withContext(Dispatchers.IO) {
        val endpoint = if (force) "$origin/api/jobs?refresh=1" else "$origin/api/jobs"
        val request = Request.Builder()
            .url(endpoint)
            .withSessionHeaders()
            .get()
            .build()
        client.newCall(request).execute().use { res ->
            if (res.code == 401) throw ApiError.Unauthorized()
            val body = res.body?.string().orEmpty()
            val contentType = res.header("Content-Type").orEmpty()
            if (!contentType.contains("application/json")) throw ApiError.Network()
            val parsed = try {
                json.decodeFromString<JobsResponse>(body)
            } catch (_: Exception) {
                throw ApiError.Network()
            }
            if (!res.isSuccessful) {
                throw ApiError.Network(parsed.error ?: "Couldn't refresh remote jobs right now.")
            }
            parsed
        }
    }

    suspend fun previewEmail(payload: EmailPreviewRequest): EmailPreviewResponse = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("$origin/api/notifications/preview")
            .withSessionHeaders(includeOrigin = true)
            .post(json.encodeToString(payload).toRequestBody(jsonMediaType))
            .build()
        client.newCall(request).execute().use { res ->
            if (res.code == 401) throw ApiError.Unauthorized()
            val body = res.body?.string().orEmpty()
            if (!res.isSuccessful) throw ApiError.Network("Couldn't prepare email preview right now.")
            json.decodeFromString<EmailPreviewResponse>(body)
        }
    }

    suspend fun sendEmail(payload: SendEmailRequest): SendEmailResponse = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("$origin/api/notifications/send")
            .withSessionHeaders(includeOrigin = true)
            .post(json.encodeToString(payload).toRequestBody(jsonMediaType))
            .build()
        client.newCall(request).execute().use { res ->
            if (res.code == 401) throw ApiError.Unauthorized()
            val body = res.body?.string().orEmpty()
            val parsed = try {
                json.decodeFromString<SendEmailResponse>(body)
            } catch (_: Exception) {
                null
            }
            if (res.code == 503) throw ApiError.EmailNotConfigured()
            if (!res.isSuccessful) {
                throw ApiError.Network(parsed?.error ?: "Couldn't send the email right now.")
            }
            parsed ?: SendEmailResponse()
        }
    }

    private inline fun <reified T> executeJson(request: Request): T {
        client.newCall(request).execute().use { res ->
            val body = res.body?.string().orEmpty()
            if (!res.isSuccessful) throw ApiError.Network()
            return json.decodeFromString<T>(body)
        }
    }

    companion object {
        const val SESSION_COOKIE_NAME = "__Host-jobpulse_session"
    }
}
