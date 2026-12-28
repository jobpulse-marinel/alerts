package com.jobpulse.alerts.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.jobpulse.alerts.data.AlertItem
import com.jobpulse.alerts.data.ApiError
import com.jobpulse.alerts.data.EmailAlertContext
import com.jobpulse.alerts.data.EmailPreviewRequest
import com.jobpulse.alerts.data.EmailPreviewResponse
import com.jobpulse.alerts.data.Job
import com.jobpulse.alerts.data.JobPulseApi
import com.jobpulse.alerts.data.LocalStore
import com.jobpulse.alerts.data.NotifItem
import com.jobpulse.alerts.data.Prefs
import com.jobpulse.alerts.data.SavedEntry
import com.jobpulse.alerts.data.SendEmailRequest
import com.jobpulse.alerts.data.SoundTone
import com.jobpulse.alerts.data.SourceStatus
import com.jobpulse.alerts.data.buildNotifications
import com.jobpulse.alerts.data.jobMatchesAlert
import com.jobpulse.alerts.notifications.JobSyncWorker
import com.jobpulse.alerts.notifications.NotificationHelper
import com.jobpulse.alerts.notifications.SoundPlayer
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.Instant
import java.util.UUID

enum class AuthStatus { CHECKING, SIGNED_OUT, SIGNED_IN, ERROR }
enum class AuthErrorKind { NETWORK, SETUP, UNAVAILABLE }

data class UiState(
    val authStatus: AuthStatus = AuthStatus.CHECKING,
    val authErrorKind: AuthErrorKind = AuthErrorKind.NETWORK,
    val accountEmail: String = "",
    val sessionExpiresAt: Long? = null,
    val jobs: List<Job> = emptyList(),
    val sources: List<SourceStatus> = emptyList(),
    val feedLoading: Boolean = false,
    val feedError: String? = null,
    val updatedAt: String? = null,
    val saved: Map<String, SavedEntry> = emptyMap(),
    val alerts: List<AlertItem> = emptyList(),
    val notifications: List<NotifItem> = emptyList(),
    val pendingNotificationJobId: String? = null,
    val prefs: Prefs = Prefs(),
    val search: String = "",
    val selectedCategory: String = "All",
    val selectedPlatform: String = "All Platforms",
    val selectedType: String = "All types",
    val sortBySalary: Boolean = false,
    val notificationPermissionGranted: Boolean = false,
    val soundChannelAllowed: Boolean = true,
    val ringerAudible: Boolean = true,
    val emailPreview: EmailPreviewResponse? = null,
    val emailPreviewAlert: AlertItem? = null,
    val emailPreviewJobs: List<Job> = emptyList(),
    val emailBusy: Boolean = false,
    val toast: String? = null,
) {
    val unreadCount: Int
        get() = notifications.count { !prefs.readIds.contains(it.id) }

    val filteredJobs: List<Job>
        get() {
            val q = search.trim().lowercase()
            return jobs.filter { job ->
                if (prefs.platformsOff.contains(job.platform)) return@filter false
                if (selectedCategory != "All" && job.category != selectedCategory) return@filter false
                if (selectedPlatform != "All Platforms" && job.platform != selectedPlatform) return@filter false
                if (selectedType != "All types" && job.type != selectedType) return@filter false
                if (q.isEmpty()) return@filter true
                "${job.title} ${job.company} ${job.category} ${job.tags.joinToString(" ")} ${job.desc}"
                    .lowercase()
                    .contains(q)
            }.let { list ->
                if (sortBySalary) list.sortedByDescending { it.salarySort } else list.sortedBy { it.postedMins }
            }
        }
}

class JobPulseViewModel(app: Application) : AndroidViewModel(app) {
    val store = LocalStore(app)
    val api = JobPulseApi(store)

    private val _state = MutableStateFlow(
        UiState(
            saved = store.loadSaved(),
            alerts = store.loadAlerts(),
            prefs = store.loadPrefs(),
        ),
    )
    val state: StateFlow<UiState> = _state.asStateFlow()

    private var lastNewIds: Set<String> = emptySet()
    private var lastSuccessfulFeedRefreshAt: Long = 0L

    init {
        refreshPermissionStatus()
        checkSession()
    }

    fun refreshPermissionStatus() {
        val ctx = getApplication<Application>()
        _state.update {
            it.copy(
                notificationPermissionGranted = NotificationHelper.hasNotificationPermission(ctx),
                soundChannelAllowed = NotificationHelper.isChannelSoundAllowed(ctx),
                ringerAudible = SoundPlayer.isRingerAudible(ctx),
            )
        }
    }

    fun checkSession() {
        _state.update { it.copy(authStatus = AuthStatus.CHECKING, authErrorKind = AuthErrorKind.NETWORK) }
        viewModelScope.launch {
            try {
                val res = api.checkSession()
                if (res.authenticated) {
                    _state.update {
                        it.copy(
                            authStatus = AuthStatus.SIGNED_IN,
                            accountEmail = res.email.orEmpty(),
                            sessionExpiresAt = res.sessionExpiresAt,
                        )
                    }
                    refreshJobs(silent = false)
                } else {
                    _state.update {
                        it.copy(
                            authStatus = AuthStatus.SIGNED_OUT,
                            accountEmail = "",
                            sessionExpiresAt = null,
                        )
                    }
                }
            } catch (_: ApiError.AuthNotConfigured) {
                _state.update { it.copy(authStatus = AuthStatus.ERROR, authErrorKind = AuthErrorKind.SETUP) }
            } catch (_: ApiError.AuthUnavailable) {
                _state.update { it.copy(authStatus = AuthStatus.ERROR, authErrorKind = AuthErrorKind.UNAVAILABLE) }
            } catch (_: Exception) {
                _state.update { it.copy(authStatus = AuthStatus.ERROR, authErrorKind = AuthErrorKind.NETWORK) }
            }
        }
    }

    fun onSignedInCookieCaptured(cookieHeader: String) {
        store.saveSessionCookie(cookieHeader)
        checkSession()
    }

    fun signOut() {
        viewModelScope.launch {
            api.logout()
            _state.update {
                it.copy(
                    authStatus = AuthStatus.SIGNED_OUT,
                    accountEmail = "",
                    sessionExpiresAt = null,
                    jobs = emptyList(),
                    notifications = emptyList(),
                    toast = "Signed out.",
                )
            }
        }
    }

    fun refreshIfStale() {
        if (_state.value.authStatus != AuthStatus.SIGNED_IN) return
        if (System.currentTimeMillis() - lastSuccessfulFeedRefreshAt >= 5 * 60 * 1000L) {
            refreshJobs(silent = true)
        }
    }

    fun refreshJobs(silent: Boolean = false) {
        if (!silent) {
            _state.update { it.copy(feedLoading = true, feedError = null) }
        }
        viewModelScope.launch {
            try {
                val res = api.fetchJobs(force = true)
                val prevSeen = store.loadSeenJobIds()
                val newIds = if (prevSeen.isEmpty()) emptySet() else res.jobs.filter { !prevSeen.contains(it.id) }.map { it.id }.toSet()
                lastNewIds = newIds
                store.saveSeenJobIds(res.jobs.map { it.id } + prevSeen)

                lastSuccessfulFeedRefreshAt = System.currentTimeMillis()
                val current = _state.value
                val notifs = buildNotifications(res.jobs, current.alerts, current.prefs, newIds)
                if (newIds.isNotEmpty()) {
                    val already = store.loadLastNotifiedIds()
                    val fresh = notifs.filter { !already.contains(it.id) && !current.prefs.readIds.contains(it.id) }
                    if (fresh.isNotEmpty()) {
                        NotificationHelper.notifyNewMatches(getApplication(), fresh, current.prefs)
                        store.saveLastNotifiedIds(already + fresh.map { it.id })
                    }
                }

                _state.update {
                    it.copy(
                        jobs = res.jobs,
                        sources = res.sources,
                        updatedAt = res.updatedAt,
                        feedLoading = false,
                        feedError = null,
                        notifications = notifs,
                    )
                }
            } catch (_: ApiError.Unauthorized) {
                store.saveSessionCookie(null)
                _state.update {
                    it.copy(
                        authStatus = AuthStatus.SIGNED_OUT,
                        feedLoading = false,
                        toast = "Session expired. Please sign in again.",
                    )
                }
            } catch (e: Exception) {
                _state.update {
                    it.copy(
                        feedLoading = false,
                        feedError = e.message ?: "Couldn't refresh remote jobs right now.",
                    )
                }
            }
        }
    }

    fun updateSearch(value: String) = _state.update { it.copy(search = value) }
    fun selectCategory(value: String) = _state.update { it.copy(selectedCategory = value) }
    fun selectPlatform(value: String) = _state.update { it.copy(selectedPlatform = value) }
    fun selectType(value: String) = _state.update { it.copy(selectedType = value) }
    fun toggleSort() = _state.update { it.copy(sortBySalary = !it.sortBySalary) }

    fun toggleSaved(job: Job) {
        val next = _state.value.saved.toMutableMap()
        val msg = if (next.containsKey(job.id)) {
            next.remove(job.id)
            "Removed from saved."
        } else {
            next[job.id] = SavedEntry(recordId = UUID.randomUUID().toString(), savedAt = Instant.now().toString(), job = job)
            "Saved ${job.title}."
        }
        store.saveSaved(next)
        _state.update { it.copy(saved = next, toast = msg) }
    }

    fun toggleApplied(jobId: String) {
        updatePrefs { prefs ->
            val next = if (prefs.appliedIds.contains(jobId)) prefs.appliedIds - jobId else prefs.appliedIds + jobId
            prefs.copy(appliedIds = next)
        }
    }

    fun createAlert(
        keyword: String,
        category: String,
        platform: String,
        jobType: String,
        minSalary: Int,
        frequency: String,
        deliveryMode: String,
        emailEnabled: Boolean,
    ) {
        val item = AlertItem(
            id = UUID.randomUUID().toString(),
            keyword = keyword.trim(),
            category = category,
            platform = platform,
            jobType = jobType,
            minSalary = minSalary,
            frequency = frequency,
            deliveryMode = deliveryMode,
            emailEnabled = emailEnabled,
            createdAt = Instant.now().toString(),
        )
        val next = listOf(item) + _state.value.alerts
        store.saveAlerts(next)
        rebuildNotifications(alerts = next, toast = "Alert saved.")
    }

    fun updateAlert(
        alertId: String,
        keyword: String,
        category: String,
        platform: String,
        jobType: String,
        minSalary: Int,
        frequency: String,
        deliveryMode: String,
        emailEnabled: Boolean,
    ) {
        val next = _state.value.alerts.map {
            if (it.id == alertId) {
                it.copy(
                    keyword = keyword.trim(),
                    category = category,
                    platform = platform,
                    jobType = jobType,
                    minSalary = minSalary,
                    frequency = frequency,
                    deliveryMode = deliveryMode,
                    emailEnabled = emailEnabled,
                )
            } else it
        }
        store.saveAlerts(next)
        rebuildNotifications(alerts = next, toast = "Alert updated.")
    }

    fun exportSavedText(): String {
        val entries = _state.value.saved.values.sortedByDescending { it.savedAt }
        if (entries.isEmpty()) return ""
        val applied = _state.value.prefs.appliedIds.toSet()
        return buildString {
            appendLine("JobPulse Saved Remote Jobs")
            appendLine()
            entries.forEach { entry ->
                val j = entry.job
                val status = if (applied.contains(j.id)) " [Applied]" else ""
                appendLine("${j.title} — ${j.company} (${j.platform})$status")
                appendLine("${j.salary} · ${j.type} · ${j.location}")
                appendLine(j.applyUrl)
                appendLine()
            }
        }.trim()
    }

    fun toggleAlertPaused(alertId: String) {
        val next = _state.value.alerts.map { if (it.id == alertId) it.copy(paused = !it.paused) else it }
        store.saveAlerts(next)
        rebuildNotifications(alerts = next)
    }

    fun deleteAlert(alertId: String) {
        val next = _state.value.alerts.filterNot { it.id == alertId }
        store.saveAlerts(next)
        rebuildNotifications(alerts = next, toast = "Alert deleted.")
    }

    fun togglePlatformSource(name: String) {
        updatePrefs { prefs ->
            val off = if (prefs.platformsOff.contains(name)) prefs.platformsOff - name else prefs.platformsOff + name
            prefs.copy(platformsOff = off)
        }
    }

    fun openNotificationJob(jobId: String, notificationId: String?) {
        if (!notificationId.isNullOrBlank()) markNotifRead(notificationId)
        _state.update { it.copy(pendingNotificationJobId = jobId) }
    }

    fun consumeNotificationJob() {
        _state.update { it.copy(pendingNotificationJobId = null) }
    }

    fun markNotifRead(id: String) {
        updatePrefs { prefs ->
            if (prefs.readIds.contains(id)) prefs else prefs.copy(readIds = (prefs.readIds + id).takeLast(500))
        }
    }

    fun markAllNotifsRead() {
        val ids = _state.value.notifications.map { it.id }
        updatePrefs { prefs -> prefs.copy(readIds = (prefs.readIds + ids).distinct().takeLast(500)) }
    }

    fun dismissNotif(id: String) {
        updatePrefs { prefs ->
            prefs.copy(dismissedNotifIds = (prefs.dismissedNotifIds + id).distinct().takeLast(500))
        }
    }

    fun updateProfile(name: String, role: String, location: String) {
        updatePrefs { prefs ->
            prefs.copy(
                profileName = name.trim().take(80),
                profileRole = role.trim().take(80),
                profileLocation = location.trim().take(80),
            )
        }
        _state.update { it.copy(toast = "Profile updated.") }
    }

    fun updateNotificationPrefs(
        pushEnabled: Boolean? = null,
        soundEnabled: Boolean? = null,
        soundTone: String? = null,
        soundVolume: Int? = null,
        vibrationEnabled: Boolean? = null,
        backgroundSyncEnabled: Boolean? = null,
    ) {
        updatePrefs { prefs ->
            prefs.copy(
                pushEnabled = pushEnabled ?: prefs.pushEnabled,
                soundEnabled = soundEnabled ?: prefs.soundEnabled,
                soundTone = soundTone ?: prefs.soundTone,
                soundVolume = soundVolume?.coerceIn(0, 100) ?: prefs.soundVolume,
                vibrationEnabled = vibrationEnabled ?: prefs.vibrationEnabled,
                backgroundSyncEnabled = backgroundSyncEnabled ?: prefs.backgroundSyncEnabled,
            )
        }
        if (backgroundSyncEnabled != null) {
            JobSyncWorker.schedule(getApplication(), backgroundSyncEnabled)
        }
    }

    fun playTestSound() {
        val prefs = _state.value.prefs
        SoundPlayer.play(
            context = getApplication(),
            tone = SoundTone.fromId(prefs.soundTone),
            volumePercent = prefs.soundVolume,
            respectRingerMode = false,
        )
    }

    fun sendTestNotification() {
        NotificationHelper.sendTestNotification(getApplication(), _state.value.prefs)
        _state.update { it.copy(toast = "Test alert sent.") }
    }

    fun previewAlertEmail(alert: AlertItem) {
        val matched = _state.value.jobs.filter { !_state.value.prefs.platformsOff.contains(it.platform) && jobMatchesAlert(it, alert) }.take(20)
        if (matched.isEmpty()) {
            _state.update { it.copy(toast = "No matching jobs yet for this alert.") }
            return
        }
        _state.update { it.copy(emailBusy = true, emailPreviewAlert = alert, emailPreviewJobs = matched) }
        viewModelScope.launch {
            try {
                val preview = api.previewEmail(
                    EmailPreviewRequest(
                        jobs = matched,
                        alert = EmailAlertContext(
                            keyword = alert.keyword,
                            category = alert.category,
                            platform = alert.platform,
                            frequency = alert.frequency,
                            deliveryMode = alert.deliveryMode,
                        ),
                        dashboardUrl = api.origin,
                    ),
                )
                _state.update { it.copy(emailPreview = preview, emailBusy = false) }
            } catch (e: Exception) {
                _state.update { it.copy(emailBusy = false, toast = e.message ?: "Couldn't load email preview.") }
            }
        }
    }

    fun sendPreviewEmail(recipient: String) {
        val alert = _state.value.emailPreviewAlert ?: return
        val jobs = _state.value.emailPreviewJobs
        if (jobs.isEmpty()) return
        _state.update { it.copy(emailBusy = true) }
        viewModelScope.launch {
            try {
                val res = api.sendEmail(
                    SendEmailRequest(
                        jobs = jobs,
                        alert = EmailAlertContext(
                            keyword = alert.keyword,
                            category = alert.category,
                            platform = alert.platform,
                            frequency = alert.frequency,
                            deliveryMode = alert.deliveryMode,
                        ),
                        alertId = alert.id,
                        to = recipient.trim().ifEmpty { null },
                        dashboardUrl = api.origin,
                    ),
                )
                _state.update {
                    it.copy(
                        emailBusy = false,
                        toast = res.message ?: "Sent ${res.jobsIncluded} matching ${if (res.jobsIncluded == 1) "posting" else "postings"}.",
                    )
                }
            } catch (e: Exception) {
                _state.update { it.copy(emailBusy = false, toast = e.message ?: "Couldn't send alert email.") }
            }
        }
    }

    fun closeEmailPreview() {
        _state.update { it.copy(emailPreview = null, emailPreviewAlert = null, emailPreviewJobs = emptyList()) }
    }

    fun clearToast() = _state.update { it.copy(toast = null) }

    fun resetLocalData() {
        store.clearWorkspaceData()
        _state.update {
            it.copy(
                saved = emptyMap(),
                alerts = emptyList(),
                prefs = Prefs(),
                notifications = emptyList(),
                toast = "Local data cleared.",
            )
        }
    }

    private fun updatePrefs(transform: (Prefs) -> Prefs) {
        val next = transform(_state.value.prefs)
        store.savePrefs(next)
        rebuildNotifications(prefs = next)
    }

    private fun rebuildNotifications(
        alerts: List<AlertItem> = _state.value.alerts,
        prefs: Prefs = _state.value.prefs,
        toast: String? = null,
    ) {
        val notifs = buildNotifications(_state.value.jobs, alerts, prefs, lastNewIds)
        _state.update { it.copy(alerts = alerts, prefs = prefs, notifications = notifs, toast = toast ?: it.toast) }
    }
}
