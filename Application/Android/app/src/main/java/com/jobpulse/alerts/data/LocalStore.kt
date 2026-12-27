package com.jobpulse.alerts.data

import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

class LocalStore(context: Context) {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private val appPrefs = context.getSharedPreferences("jobpulse_data_v1", Context.MODE_PRIVATE)

    private val securePrefs by lazy {
        val masterKey = MasterKey.Builder(context)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        EncryptedSharedPreferences.create(
            context,
            "jobpulse_secure_v1",
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
        )
    }

    fun getSessionCookie(): String? = securePrefs.getString(KEY_SESSION_COOKIE, null)

    fun saveSessionCookie(cookieHeader: String?) {
        if (cookieHeader.isNullOrBlank()) {
            securePrefs.edit().remove(KEY_SESSION_COOKIE).apply()
        } else {
            securePrefs.edit().putString(KEY_SESSION_COOKIE, cookieHeader).apply()
        }
    }

    fun loadSaved(): Map<String, SavedEntry> = read(KEY_SAVED, emptyMap())
    fun saveSaved(map: Map<String, SavedEntry>) = write(KEY_SAVED, map)

    fun loadAlerts(): List<AlertItem> = read(KEY_ALERTS, emptyList())
    fun saveAlerts(items: List<AlertItem>) = write(KEY_ALERTS, items)

    fun loadPrefs(): Prefs = read(KEY_PREFS, Prefs())
    fun savePrefs(prefs: Prefs) = write(KEY_PREFS, prefs)

    fun loadSeenJobIds(): Set<String> = read<List<String>>(KEY_SEEN_JOBS, emptyList()).toSet()
    fun saveSeenJobIds(ids: Collection<String>) = write(KEY_SEEN_JOBS, ids.take(1200))

    fun loadLastNotifiedIds(): Set<String> = read<List<String>>(KEY_NOTIFIED_IDS, emptyList()).toSet()
    fun saveLastNotifiedIds(ids: Collection<String>) = write(KEY_NOTIFIED_IDS, ids.take(800))

    fun clearWorkspaceData() {
        appPrefs.edit()
            .remove(KEY_SAVED)
            .remove(KEY_ALERTS)
            .remove(KEY_PREFS)
            .remove(KEY_SEEN_JOBS)
            .remove(KEY_NOTIFIED_IDS)
            .apply()
    }

    private inline fun <reified T> read(key: String, fallback: T): T {
        val raw = appPrefs.getString(key, null) ?: return fallback
        return try {
            json.decodeFromString<T>(raw)
        } catch (_: Exception) {
            fallback
        }
    }

    private inline fun <reified T> write(key: String, value: T) {
        try {
            appPrefs.edit().putString(key, json.encodeToString(value)).apply()
        } catch (_: Exception) {
            // Non-fatal persistence failure
        }
    }

    companion object {
        private const val KEY_SESSION_COOKIE = "session_cookie"
        private const val KEY_SAVED = "jobpulse:saved:v1"
        private const val KEY_ALERTS = "jobpulse:alerts:v1"
        private const val KEY_PREFS = "jobpulse:prefs:v1"
        private const val KEY_SEEN_JOBS = "jobpulse:seen-jobs:v1"
        private const val KEY_NOTIFIED_IDS = "jobpulse:notified-ids:v1"
    }
}
