package com.jobpulse.alerts.data

import kotlinx.serialization.Serializable
import java.net.URI
import kotlin.math.roundToInt

@Serializable
data class Job(
    val id: String,
    val title: String,
    val company: String,
    val platform: String,
    val location: String = "Remote",
    val remote: Boolean = true,
    val type: String = "Full-time",
    val salary: String = "Not listed",
    val salarySort: Int = 0,
    val postedMins: Int = 0,
    val match: Int = 0,
    val tags: List<String> = emptyList(),
    val desc: String = "",
    val category: String = "Other",
    val applyUrl: String = "",
    val sourceUrl: String = "",
    val postedAt: String? = null,
)

@Serializable
data class AlertItem(
    val id: String,
    val keyword: String = "",
    val category: String = "All",
    val platform: String = "All Platforms",
    val jobType: String = "All types",
    val minSalary: Int = 0,
    val frequency: String = "Instant",
    val deliveryMode: String = "per_posting",
    val inAppEnabled: Boolean = true,
    val emailEnabled: Boolean = true,
    val desktopEnabled: Boolean = true,
    val paused: Boolean = false,
    val createdAt: String? = null,
)

@Serializable
data class NotifItem(
    val id: String,
    val jobId: String,
    val alertId: String? = null,
    val matchedJobs: List<Job> = emptyList(),
    val title: String,
    val company: String,
    val platform: String,
    val whenLabel: String,
    val reason: String,
    val kind: String,
)

@Serializable
data class SourceStatus(
    val name: String,
    val status: String,
    val count: Int = 0,
    val error: String? = null,
)

@Serializable
data class Prefs(
    val platformsOff: List<String> = emptyList(),
    val bellIds: List<String> = emptyList(),
    val readIds: List<String> = emptyList(),
    val dismissedNotifIds: List<String> = emptyList(),
    val appliedIds: List<String> = emptyList(),
    val pushEnabled: Boolean = true,
    val soundEnabled: Boolean = true,
    val soundTone: String = "chime",
    val soundVolume: Int = 65,
    val vibrationEnabled: Boolean = true,
    val backgroundSyncEnabled: Boolean = true,
    val digest: Boolean = true,
    val defaultRemoteOnly: Boolean = true,
    val defaultSort: String = "newest",
    val minMatch: Int = 85,
    val profileName: String = "",
    val profileRole: String = "",
    val profileLocation: String = "",
)

@Serializable
data class SavedEntry(
    val recordId: String,
    val savedAt: String,
    val job: Job,
)

@Serializable
data class SessionResponse(
    val authenticated: Boolean = false,
    val authConfigured: Boolean = true,
    val email: String? = null,
    val sessionExpiresAt: Long? = null,
    val code: String? = null,
    val error: String? = null,
)

@Serializable
data class HealthResponse(
    val ok: Boolean = false,
    val remoteOnly: Boolean = true,
    val sourcesCount: Int = 0,
    val authConfigured: Boolean = false,
    val emailConfigured: Boolean = false,
    val timestamp: String? = null,
)

@Serializable
data class JobsResponse(
    val jobs: List<Job> = emptyList(),
    val sources: List<SourceStatus> = emptyList(),
    val updatedAt: String? = null,
    val cachedForSeconds: Int = 900,
    val remoteOnly: Boolean = true,
    val stale: Boolean = false,
    val error: String? = null,
)

@Serializable
data class EmailPreviewRequest(
    val jobs: List<Job>,
    val alert: EmailAlertContext? = null,
    val dashboardUrl: String? = null,
)

@Serializable
data class EmailAlertContext(
    val keyword: String? = null,
    val category: String? = null,
    val platform: String? = null,
    val frequency: String? = null,
    val deliveryMode: String? = null,
)

@Serializable
data class EmailPreviewResponse(
    val subject: String = "",
    val html: String = "",
    val text: String = "",
    val emailConfigured: Boolean = false,
    val defaultRecipientConfigured: Boolean = false,
    val error: String? = null,
)

@Serializable
data class SendEmailRequest(
    val jobs: List<Job>,
    val alert: EmailAlertContext? = null,
    val alertId: String? = null,
    val to: String? = null,
    val force: Boolean = false,
    val dashboardUrl: String? = null,
)

@Serializable
data class SendEmailResponse(
    val sent: Int = 0,
    val jobsIncluded: Int = 0,
    val skipped: Int = 0,
    val failed: Int = 0,
    val deliveryMode: String? = null,
    val message: String? = null,
    val error: String? = null,
)

enum class SoundTone(val id: String, val label: String, val description: String) {
    CHIME("chime", "Chime", "Gentle two-note bell"),
    PING("ping", "Ping", "Crisp single tone"),
    PULSE("pulse", "Pulse", "Soft double tap");

    companion object {
        fun fromId(id: String): SoundTone = entries.firstOrNull { it.id == id } ?: CHIME
    }
}

object JobPulseCatalog {
    val CATEGORIES = listOf(
        "All",
        "Technology",
        "Data & Analytics",
        "Customer Support",
        "Digital Marketing",
        "Affiliate Marketing",
        "Email Marketing",
        "SEO",
        "Social Media",
        "Paid Ads / PPC",
        "Content Marketing",
        "CRM / Automation",
        "Influencer Marketing",
        "Sales",
        "Administration & Operations",
        "Human Resources",
        "Finance",
        "Design",
        "Writing",
        "Legal",
        "Education",
        "Healthcare",
        "Other",
    )

    val PLATFORMS = listOf(
        "Remote OK",
        "Jobicy",
        "We Work Remotely",
        "Remotive",
        "Arbeitnow",
        "Working Nomads",
        "Himalayas",
        "NoDesk",
    )

    val TYPES = listOf("All types", "Full-time", "Part-time", "Contract", "Freelance", "Internship")

    val SOURCE_HOSTS: Map<String, Set<String>> = mapOf(
        "Remote OK" to setOf("remoteok.com", "www.remoteok.com"),
        "Jobicy" to setOf("jobicy.com", "www.jobicy.com"),
        "We Work Remotely" to setOf("weworkremotely.com", "www.weworkremotely.com"),
        "Remotive" to setOf("remotive.com", "www.remotive.com", "remotive.io"),
        "Arbeitnow" to setOf("arbeitnow.com", "www.arbeitnow.com"),
        "Working Nomads" to setOf("workingnomads.com", "www.workingnomads.com"),
        "Himalayas" to setOf("himalayas.app", "www.himalayas.app"),
        "NoDesk" to setOf("nodesk.co", "www.nodesk.co"),
    )

    val SUGGESTED_ALERTS = listOf(
        "React" to "Technology",
        "Customer Support" to "Customer Support",
        "Marketing" to "Digital Marketing",
        "Data" to "Data & Analytics",
        "Design" to "Design",
        "SEO" to "SEO",
    )

    val PLATFORM_DESCRIPTIONS: Map<String, String> = mapOf(
        "Remote OK" to "Global remote tech, product, design, and marketing roles.",
        "Jobicy" to "Curated remote roles with salary and region tags.",
        "We Work Remotely" to "Largest remote-first community job board.",
        "Remotive" to "Vetted remote startup positions across engineering and ops.",
        "Arbeitnow" to "European and global listings filtered strictly to remote.",
        "Working Nomads" to "Remote listings curated for distributed digital professionals.",
        "Himalayas" to "Remote companies with timezone and salary transparency.",
        "NoDesk" to "Editorial selection of remote-only roles from distributed teams.",
    )

    val EXTERNAL_JOB_BOARDS: List<Triple<String, String, (String) -> String>> = listOf(
        Triple("LinkedIn", "Global · Remote") { q -> "https://www.linkedin.com/jobs/search/?f_WT=2&keywords=${java.net.URLEncoder.encode(q, "UTF-8")}" },
        Triple("Indeed", "Philippines · Remote") { q -> "https://ph.indeed.com/jobs?q=${java.net.URLEncoder.encode("$q remote", "UTF-8")}" },
        Triple("JobStreet", "Philippines · Remote") { q -> "https://ph.jobstreet.com/jobs?keywords=${java.net.URLEncoder.encode("$q remote", "UTF-8")}" },
        Triple("Wellfound", "Startups · Remote") { q -> "https://wellfound.com/jobs${if (q.isNotBlank()) "?query=${java.net.URLEncoder.encode(q, "UTF-8")}" else ""}" },
        Triple("Upwork", "Freelance · Remote") { q -> "https://www.upwork.com/nx/search/jobs/?q=${java.net.URLEncoder.encode(q, "UTF-8")}" },
        Triple("OnlineJobs.ph", "Philippines · Remote") { q -> "https://www.onlinejobs.ph/jobseekers/jobsearch?jobkeyword=${java.net.URLEncoder.encode(q, "UTF-8")}" },
        Triple("Glassdoor", "Global · Remote") { q -> "https://www.glassdoor.com/Job/jobs.htm?sc.keyword=${java.net.URLEncoder.encode("$q remote", "UTF-8")}" },
        Triple("Google Jobs", "Global · Remote") { q -> "https://www.google.com/search?q=${java.net.URLEncoder.encode("$q remote jobs", "UTF-8")}" },
    )
}

fun postedLabel(mins: Int): String = when {
    mins < 2 -> "Just now"
    mins < 60 -> "${mins}m ago"
    mins < 1440 -> "${(mins / 60.0).roundToInt()}h ago"
    else -> "${(mins / 1440.0).roundToInt()}d ago"
}

fun safeExternalUrl(url: String, platform: String): String? {
    return try {
        val uri = URI(url)
        if (!uri.scheme.equals("https", ignoreCase = true)) return null
        val host = uri.host?.lowercase() ?: return null
        val allowed = JobPulseCatalog.SOURCE_HOSTS[platform]
        if (allowed != null && !allowed.contains(host)) return null
        uri.toString()
    } catch (_: Exception) {
        null
    }
}

fun jobMatchesAlert(job: Job, alert: AlertItem): Boolean {
    if (alert.platform != "All Platforms" && job.platform != alert.platform) return false
    if (alert.category != "All" && job.category != alert.category) return false
    if (alert.jobType != "All types" && alert.jobType.isNotBlank() && job.type != alert.jobType) return false
    if (alert.minSalary > 0 && job.salarySort < alert.minSalary) return false
    val kw = alert.keyword.trim().lowercase()
    if (kw.isEmpty()) return true
    val haystack = "${job.title} ${job.company} ${job.category} ${job.tags.joinToString(" ")} ${job.desc}".lowercase()
    return haystack.contains(kw)
}

fun buildNotifications(
    jobs: List<Job>,
    alerts: List<AlertItem>,
    prefs: Prefs,
    newJobIds: Set<String>,
): List<NotifItem> {
    val activeAlerts = alerts.filter { !it.paused && it.inAppEnabled }
    val bellCategories = jobs.filter { prefs.bellIds.contains(it.id) }.map { it.category }.toSet()
    val dismissed = prefs.dismissedNotifIds.toSet()
    val results = mutableListOf<NotifItem>()
    val seen = mutableSetOf<String>()
    val matchedByAlert = mutableSetOf<String>()

    // 1. Grouped digest notifications
    for (alert in activeAlerts.filter { it.deliveryMode == "digest" }) {
        val matches = jobs.filter { !prefs.platformsOff.contains(it.platform) && jobMatchesAlert(it, alert) }
        if (matches.isEmpty()) continue
        val id = "digest:${alert.id}:${matches.size}:${matches.first().id}"
        matches.forEach { matchedByAlert.add(it.id) }
        if (seen.add(id) && !dismissed.contains(id)) {
            val label = alert.keyword.trim().ifEmpty { if (alert.category != "All") alert.category else "Remote jobs" }
            val sourcesCount = matches.map { it.platform }.toSet().size
            results.add(
                NotifItem(
                    id = id,
                    jobId = matches.first().id,
                    alertId = alert.id,
                    matchedJobs = matches.take(20),
                    title = "${matches.size} remote ${if (matches.size == 1) "match" else "matches"} for $label",
                    company = "$sourcesCount sources",
                    platform = matches.first().platform,
                    whenLabel = postedLabel(matches.first().postedMins),
                    reason = "Digest alert · ${alert.frequency}",
                    kind = "alert",
                ),
            )
        }
    }

    // 2. Per-posting alert notifications
    for (alert in activeAlerts.filter { it.deliveryMode != "digest" }) {
        val matches = jobs.filter { !prefs.platformsOff.contains(it.platform) && jobMatchesAlert(it, alert) }
        for (job in matches.take(12)) {
            val id = "alert:${alert.id}:${job.id}"
            matchedByAlert.add(job.id)
            if (seen.add(id) && !dismissed.contains(id)) {
                val label = alert.keyword.trim().ifEmpty { alert.category }
                results.add(
                    NotifItem(
                        id = id,
                        jobId = job.id,
                        alertId = alert.id,
                        matchedJobs = listOf(job),
                        title = job.title,
                        company = job.company,
                        platform = job.platform,
                        whenLabel = postedLabel(job.postedMins),
                        reason = "Alert: $label",
                        kind = "alert",
                    ),
                )
            }
            if (results.size >= 60) break
        }
        if (results.size >= 60) break
    }

    // 3. Similar watched categories & newly arrived roles
    for (job in jobs) {
        if (results.size >= 60) break
        if (prefs.platformsOff.contains(job.platform) || matchedByAlert.contains(job.id)) continue
        if (bellCategories.contains(job.category) && !prefs.bellIds.contains(job.id) && job.postedMins <= 1440) {
            val id = "similar:${job.id}"
            if (seen.add(id) && !dismissed.contains(id)) {
                results.add(
                    NotifItem(
                        id = id,
                        jobId = job.id,
                        matchedJobs = listOf(job),
                        title = job.title,
                        company = job.company,
                        platform = job.platform,
                        whenLabel = postedLabel(job.postedMins),
                        reason = "Similar to watched ${job.category} role",
                        kind = "watched",
                    ),
                )
            }
            continue
        }
        if (newJobIds.contains(job.id) && job.postedMins <= 1440) {
            val id = "new:${job.id}"
            if (seen.add(id) && !dismissed.contains(id)) {
                results.add(
                    NotifItem(
                        id = id,
                        jobId = job.id,
                        matchedJobs = listOf(job),
                        title = job.title,
                        company = job.company,
                        platform = job.platform,
                        whenLabel = postedLabel(job.postedMins),
                        reason = "New remote listing on ${job.platform}",
                        kind = "new",
                    ),
                )
            }
        }
    }

    return results
}
