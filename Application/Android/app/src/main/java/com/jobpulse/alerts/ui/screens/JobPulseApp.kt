package com.jobpulse.alerts.ui.screens

import android.content.Intent
import android.net.Uri
import android.webkit.WebView
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items as gridItems
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Bookmark
import androidx.compose.material.icons.outlined.BookmarkBorder
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Email
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Language
import androidx.compose.material.icons.outlined.Logout
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.OpenInNew
import androidx.compose.material.icons.outlined.Pause
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.SwapVert
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.NavigationRailItemDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.VerticalDivider
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.jobpulse.alerts.data.AlertItem
import com.jobpulse.alerts.data.Job
import com.jobpulse.alerts.data.JobPulseCatalog
import com.jobpulse.alerts.data.postedLabel
import com.jobpulse.alerts.data.safeExternalUrl
import com.jobpulse.alerts.notifications.NotificationHelper
import com.jobpulse.alerts.ui.AuthStatus
import com.jobpulse.alerts.ui.JobPulseViewModel
import com.jobpulse.alerts.ui.theme.JpColors
import java.text.DateFormat
import java.util.Date

private fun openInDefaultBrowser(context: android.content.Context, url: String) {
    val uri = Uri.parse(url)
    val intent = Intent(Intent.ACTION_VIEW, uri)
        .addCategory(Intent.CATEGORY_BROWSABLE)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    // ACTION_VIEW + BROWSABLE delegates to Android's selected default browser.
    // If no browser can handle the URL, offer the system app chooser.
    try {
        context.startActivity(intent)
    } catch (_: android.content.ActivityNotFoundException) {
        val browserIntent = Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE)
        context.startActivity(Intent.createChooser(browserIntent, "Open application in browser"))
    }
}

private enum class AppTab(val label: String) {
    FEED("Feed"),
    SAVED("Saved"),
    ALERTS("Alerts"),
    SOURCES("Sources"),
    SETTINGS("Settings"),
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun JobPulseApp(
    viewModel: JobPulseViewModel,
    onRequestNotificationPermission: () -> Unit,
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val snackbar = remember { SnackbarHostState() }
    var currentTab by remember { mutableStateOf(AppTab.FEED) }
    var selectedJob by remember { mutableStateOf<Job?>(null) }
    var showNotifsSheet by remember { mutableStateOf(false) }
    var showFirstRunNotificationPrompt by remember { mutableStateOf(false) }
    var notificationPromptResolved by remember { mutableStateOf(false) }

    LaunchedEffect(state.authStatus, state.notificationPermissionGranted) {
        if (state.authStatus == AuthStatus.SIGNED_IN && !state.notificationPermissionGranted && !notificationPromptResolved) {
            val promptPrefs = context.getSharedPreferences("jobpulse_permissions", android.content.Context.MODE_PRIVATE)
            if (!promptPrefs.getBoolean("notification_prompt_seen", false)) {
                showFirstRunNotificationPrompt = true
            }
            notificationPromptResolved = true
        }
    }

    LaunchedEffect(state.pendingNotificationJobId, state.jobs) {
        val targetId = state.pendingNotificationJobId ?: return@LaunchedEffect
        val target = state.jobs.firstOrNull { it.id == targetId }
        if (target != null) {
            currentTab = AppTab.FEED
            selectedJob = target
            showNotifsSheet = false
            viewModel.consumeNotificationJob()
        } else if (state.jobs.isNotEmpty()) {
            currentTab = AppTab.FEED
            showNotifsSheet = true
            viewModel.consumeNotificationJob()
        }
    }

    LaunchedEffect(state.toast) {
        val message = state.toast ?: return@LaunchedEffect
        snackbar.showSnackbar(message)
        viewModel.clearToast()
    }

    if (state.authStatus != AuthStatus.SIGNED_IN) {
        LoginWebScreen(
            authStatus = state.authStatus,
            authErrorKind = state.authErrorKind,
            origin = viewModel.api.origin,
            onRetry = { viewModel.checkSession() },
            onSessionCaptured = { viewModel.onSignedInCookieCaptured(it) },
        )
        return
    }

    var showSignOutDialog by remember { mutableStateOf(false) }
    var showClearDataDialog by remember { mutableStateOf(false) }
    var alertDialogTarget by remember { mutableStateOf<AlertItem?>(null) }
    var showAlertDialog by remember { mutableStateOf(false) }
    var savedFilter by remember { mutableStateOf("all") }
    var externalQuery by remember { mutableStateOf("remote") }

    if (showFirstRunNotificationPrompt) {
        AlertDialog(
            onDismissRequest = {
                showFirstRunNotificationPrompt = false
                context.getSharedPreferences("jobpulse_permissions", android.content.Context.MODE_PRIVATE)
                    .edit().putBoolean("notification_prompt_seen", true).apply()
            },
            title = { Text("Enable JobPulse alerts?") },
            text = { Text("Allow notifications to see matching jobs as they arrive. You can control alert sounds, vibration, and quiet delivery later in Settings.") },
            confirmButton = {
                TextButton(onClick = {
                    showFirstRunNotificationPrompt = false
                    context.getSharedPreferences("jobpulse_permissions", android.content.Context.MODE_PRIVATE)
                        .edit().putBoolean("notification_prompt_seen", true).apply()
                    onRequestNotificationPermission()
                }) { Text("Enable alerts") }
            },
            dismissButton = {
                TextButton(onClick = {
                    showFirstRunNotificationPrompt = false
                    context.getSharedPreferences("jobpulse_permissions", android.content.Context.MODE_PRIVATE)
                        .edit().putBoolean("notification_prompt_seen", true).apply()
                }) { Text("Not now") }
            },
        )
    }

    fun shareText(subject: String, text: String) {
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, subject)
            putExtra(Intent.EXTRA_TEXT, text)
        }
        context.startActivity(Intent.createChooser(intent, subject))
    }

    BoxWithConstraints(modifier = Modifier.fillMaxSize().background(JpColors.Bg)) {
        val isTablet = maxWidth >= 600.dp
        val isWide = maxWidth >= 840.dp
        val gridColumns = when {
            isWide -> 3
            isTablet -> 2
            else -> 1
        }

        Row(modifier = Modifier.fillMaxSize()) {
            // Adaptive NavigationRail for tablets, foldables, and landscape phones
            if (isTablet) {
                NavigationRail(
                    containerColor = JpColors.Surface,
                    modifier = Modifier.fillMaxHeight(),
                ) {
                    Spacer(Modifier.height(14.dp))
                    Text("JP", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = JpColors.Ink)
                    Spacer(Modifier.height(20.dp))
                    AppTab.entries.forEach { tab ->
                        val icon = when (tab) {
                            AppTab.FEED -> Icons.Outlined.Home
                            AppTab.SAVED -> Icons.Outlined.BookmarkBorder
                            AppTab.ALERTS -> Icons.Outlined.Notifications
                            AppTab.SOURCES -> Icons.Outlined.Language
                            AppTab.SETTINGS -> Icons.Outlined.Settings
                        }
                        NavigationRailItem(
                            selected = currentTab == tab,
                            onClick = { currentTab = tab },
                            icon = { Icon(icon, contentDescription = tab.label, modifier = Modifier.size(21.dp)) },
                            label = { Text(tab.label, fontSize = 11.sp) },
                            colors = NavigationRailItemDefaults.colors(
                                selectedIconColor = JpColors.Ink,
                                selectedTextColor = JpColors.Ink,
                                unselectedIconColor = JpColors.Faint,
                                unselectedTextColor = JpColors.Faint,
                                indicatorColor = JpColors.SurfaceSubtle,
                            ),
                        )
                    }
                }
                VerticalDivider(color = JpColors.Line)
            }

            Scaffold(
                modifier = Modifier.weight(1f),
                containerColor = JpColors.Bg,
                // MainActivity already applies WindowInsets.safeDrawing globally.
                // Avoid applying the status/navigation bar insets a second time.
                contentWindowInsets = WindowInsets(0, 0, 0, 0),
                snackbarHost = { SnackbarHost(snackbar) },
                topBar = {
                    TopAppBar(
                        colors = TopAppBarDefaults.topAppBarColors(containerColor = JpColors.Surface),
                        windowInsets = WindowInsets(0, 0, 0, 0),
                        title = {
                            Text(
                                if (currentTab == AppTab.FEED) "JobPulse" else currentTab.label,
                                fontSize = 18.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = JpColors.Ink,
                            )
                        },
                        actions = {
                            IconButton(onClick = { viewModel.refreshJobs() }) {
                                Icon(Icons.Outlined.Refresh, contentDescription = "Refresh", tint = JpColors.Ink)
                            }
                            IconButton(onClick = { showNotifsSheet = true }) {
                                BadgedBox(
                                    badge = {
                                        if (state.unreadCount > 0) {
                                            Badge(containerColor = JpColors.Ink, contentColor = Color.White) {
                                                Text("${state.unreadCount.coerceAtMost(99)}", fontSize = 10.sp)
                                            }
                                        }
                                    },
                                ) {
                                    Icon(Icons.Outlined.Notifications, contentDescription = "Notifications", tint = JpColors.Ink)
                                }
                            }
                        },
                    )
                },
                bottomBar = {
                    if (!isTablet) {
                        Surface(color = JpColors.Surface) {
                            Column {
                                HorizontalDivider(color = JpColors.Line)
                                NavigationBar(containerColor = JpColors.Surface, tonalElevation = 0.dp) {
                                    AppTab.entries.forEach { tab ->
                                        val icon = when (tab) {
                                            AppTab.FEED -> Icons.Outlined.Home
                                            AppTab.SAVED -> Icons.Outlined.BookmarkBorder
                                            AppTab.ALERTS -> Icons.Outlined.Notifications
                                            AppTab.SOURCES -> Icons.Outlined.Language
                                            AppTab.SETTINGS -> Icons.Outlined.Settings
                                        }
                                        NavigationBarItem(
                                            selected = currentTab == tab,
                                            onClick = { currentTab = tab },
                                            icon = { Icon(icon, contentDescription = tab.label, modifier = Modifier.size(21.dp)) },
                                            label = { Text(tab.label, fontSize = 11.sp) },
                                            colors = NavigationBarItemDefaults.colors(
                                                selectedIconColor = JpColors.Ink,
                                                selectedTextColor = JpColors.Ink,
                                                unselectedIconColor = JpColors.Faint,
                                                unselectedTextColor = JpColors.Faint,
                                                indicatorColor = JpColors.SurfaceSubtle,
                                            ),
                                        )
                                    }
                                }
                            }
                        }
                    }
                },
            ) { padding ->
                Box(modifier = Modifier.fillMaxSize().padding(padding)) {
                    when (currentTab) {
                        AppTab.FEED -> {
                            PullToRefreshBox(
                                isRefreshing = state.feedLoading,
                                onRefresh = { viewModel.refreshJobs() },
                                modifier = Modifier.fillMaxSize(),
                            ) {
                                LazyVerticalGrid(
                                    columns = GridCells.Fixed(gridColumns),
                                    contentPadding = PaddingValues(16.dp),
                                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                                    verticalArrangement = Arrangement.spacedBy(12.dp),
                                ) {
                                    item(span = { GridItemSpan(gridColumns) }) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        ) {
                                            OutlinedTextField(
                                                value = state.search,
                                                onValueChange = { viewModel.updateSearch(it) },
                                                placeholder = { Text("Search roles, companies, or skills", fontSize = 13.5.sp) },
                                                leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null, modifier = Modifier.size(18.dp)) },
                                                trailingIcon = {
                                                    if (state.search.isNotEmpty()) {
                                                        IconButton(onClick = { viewModel.updateSearch("") }) {
                                                            Icon(Icons.Outlined.Close, contentDescription = "Clear", modifier = Modifier.size(16.dp))
                                                        }
                                                    }
                                                },
                                                singleLine = true,
                                                shape = RoundedCornerShape(10.dp),
                                                modifier = Modifier.weight(1f).background(JpColors.Surface, RoundedCornerShape(10.dp)),
                                            )
                                            Surface(
                                                onClick = { viewModel.toggleSort() },
                                                shape = RoundedCornerShape(10.dp),
                                                color = if (state.sortBySalary) JpColors.Ink else JpColors.Surface,
                                                border = BorderStroke(1.dp, if (state.sortBySalary) JpColors.Ink else JpColors.Line),
                                                modifier = Modifier.height(52.dp),
                                            ) {
                                                Row(
                                                    modifier = Modifier.padding(horizontal = 12.dp),
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                                ) {
                                                    Icon(
                                                        Icons.Outlined.SwapVert,
                                                        contentDescription = "Sort",
                                                        tint = if (state.sortBySalary) Color.White else JpColors.Ink,
                                                        modifier = Modifier.size(16.dp),
                                                    )
                                                    Text(
                                                        if (state.sortBySalary) "Salary" else "Newest",
                                                        fontSize = 12.sp,
                                                        fontWeight = FontWeight.Medium,
                                                        color = if (state.sortBySalary) Color.White else JpColors.Ink,
                                                    )
                                                }
                                            }
                                        }
                                    }

                                    item(span = { GridItemSpan(gridColumns) }) {
                                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            items(JobPulseCatalog.CATEGORIES) { cat ->
                                                FilterChip(
                                                    selected = state.selectedCategory == cat,
                                                    onClick = { viewModel.selectCategory(cat) },
                                                    label = { Text(cat, fontSize = 12.sp) },
                                                    colors = FilterChipDefaults.filterChipColors(
                                                        selectedContainerColor = JpColors.Ink,
                                                        selectedLabelColor = Color.White,
                                                    ),
                                                )
                                            }
                                        }
                                    }

                                    item(span = { GridItemSpan(gridColumns) }) {
                                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            items(JobPulseCatalog.TYPES) { type ->
                                                FilterChip(
                                                    selected = state.selectedType == type,
                                                    onClick = { viewModel.selectType(type) },
                                                    label = { Text(type, fontSize = 12.sp) },
                                                    colors = FilterChipDefaults.filterChipColors(
                                                        selectedContainerColor = JpColors.SurfaceSubtle,
                                                        selectedLabelColor = JpColors.Ink,
                                                    ),
                                                )
                                            }
                                        }
                                    }

                                    if (!state.notificationPermissionGranted && state.prefs.pushEnabled) {
                                        item(span = { GridItemSpan(gridColumns) }) {
                                            Surface(
                                                shape = RoundedCornerShape(12.dp),
                                                color = JpColors.Surface,
                                                border = BorderStroke(1.dp, JpColors.Line),
                                                modifier = Modifier.fillMaxWidth(),
                                            ) {
                                                Row(
                                                    modifier = Modifier.padding(14.dp),
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                ) {
                                                    Column(modifier = Modifier.weight(1f)) {
                                                        Text("Enable job alerts", fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold, color = JpColors.Ink)
                                                        Text("Get notified with sound when matches arrive.", fontSize = 12.sp, color = JpColors.Muted)
                                                    }
                                                    Button(
                                                        onClick = onRequestNotificationPermission,
                                                        shape = RoundedCornerShape(8.dp),
                                                        colors = ButtonDefaults.buttonColors(containerColor = JpColors.Ink, contentColor = Color.White),
                                                    ) { Text("Allow", fontSize = 12.5.sp) }
                                                }
                                            }
                                        }
                                    }

                                    if (state.feedLoading && state.jobs.isEmpty()) {
                                        item(span = { GridItemSpan(gridColumns) }) {
                                            Box(modifier = Modifier.fillMaxWidth().padding(vertical = 48.dp), contentAlignment = Alignment.Center) {
                                                CircularProgressIndicator(color = JpColors.Ink, strokeWidth = 2.dp, modifier = Modifier.size(24.dp))
                                            }
                                        }
                                    } else if (state.feedError != null && state.jobs.isEmpty()) {
                                        item(span = { GridItemSpan(gridColumns) }) {
                                            Surface(
                                                shape = RoundedCornerShape(12.dp),
                                                color = JpColors.Surface,
                                                border = BorderStroke(1.dp, JpColors.Line),
                                                modifier = Modifier.fillMaxWidth(),
                                            ) {
                                                Column(
                                                    modifier = Modifier.padding(20.dp),
                                                    horizontalAlignment = Alignment.CenterHorizontally,
                                                    verticalArrangement = Arrangement.spacedBy(8.dp),
                                                ) {
                                                    Text("Couldn't load remote jobs", fontWeight = FontWeight.SemiBold, color = JpColors.Ink)
                                                    Text(state.feedError.orEmpty(), fontSize = 12.5.sp, color = JpColors.Muted)
                                                    OutlinedButton(onClick = { viewModel.refreshJobs() }) { Text("Try again", color = JpColors.Ink) }
                                                }
                                            }
                                        }
                                    } else if (state.filteredJobs.isEmpty()) {
                                        item(span = { GridItemSpan(gridColumns) }) {
                                            Box(modifier = Modifier.fillMaxWidth().padding(vertical = 48.dp), contentAlignment = Alignment.Center) {
                                                Text("No remote roles match your filters.", fontSize = 13.5.sp, color = JpColors.Muted)
                                            }
                                        }
                                    } else {
                                        gridItems(state.filteredJobs, key = { it.id }) { job ->
                                            JobRowCard(
                                                job = job,
                                                isSaved = state.saved.containsKey(job.id),
                                                isApplied = state.prefs.appliedIds.contains(job.id),
                                                onClick = { selectedJob = job },
                                                onToggleSave = { viewModel.toggleSaved(job) },
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        AppTab.SAVED -> {
                            val allSaved = state.saved.values.sortedByDescending { it.savedAt }
                            val appliedSet = state.prefs.appliedIds.toSet()
                            val visibleSaved = when (savedFilter) {
                                "applied" -> allSaved.filter { appliedSet.contains(it.job.id) }
                                "pending" -> allSaved.filter { !appliedSet.contains(it.job.id) }
                                else -> allSaved
                            }
                            LazyVerticalGrid(
                                columns = GridCells.Fixed(gridColumns),
                                contentPadding = PaddingValues(16.dp),
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                item(span = { GridItemSpan(gridColumns) }) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            listOf("all" to "All (${allSaved.size})", "pending" to "To apply", "applied" to "Applied").forEach { (id, label) ->
                                                FilterChip(
                                                    selected = savedFilter == id,
                                                    onClick = { savedFilter = id },
                                                    label = { Text(label, fontSize = 12.sp) },
                                                    colors = FilterChipDefaults.filterChipColors(
                                                        selectedContainerColor = JpColors.Ink,
                                                        selectedLabelColor = Color.White,
                                                    ),
                                                )
                                            }
                                        }
                                        if (allSaved.isNotEmpty()) {
                                            IconButton(onClick = { shareText("JobPulse Saved Roles", viewModel.exportSavedText()) }) {
                                                Icon(Icons.Outlined.Share, contentDescription = "Export saved", tint = JpColors.Ink)
                                            }
                                        }
                                    }
                                }
                                if (visibleSaved.isEmpty()) {
                                    item(span = { GridItemSpan(gridColumns) }) {
                                        Box(modifier = Modifier.fillMaxWidth().padding(vertical = 48.dp), contentAlignment = Alignment.Center) {
                                            Text("Save remote roles to track them here.", fontSize = 13.5.sp, color = JpColors.Muted)
                                        }
                                    }
                                } else {
                                    gridItems(visibleSaved, key = { it.job.id }) { entry ->
                                        JobRowCard(
                                            job = entry.job,
                                            isSaved = true,
                                            isApplied = appliedSet.contains(entry.job.id),
                                            onClick = { selectedJob = entry.job },
                                            onToggleSave = { viewModel.toggleSaved(entry.job) },
                                        )
                                    }
                                }
                            }
                        }

                        AppTab.ALERTS -> {
                            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
                                LazyColumn(
                                    modifier = Modifier.widthIn(max = 760.dp).fillMaxWidth(),
                                    contentPadding = PaddingValues(16.dp),
                                    verticalArrangement = Arrangement.spacedBy(12.dp),
                                ) {
                                    item {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically,
                                        ) {
                                            Column {
                                                Text("Job alerts", fontSize = 20.sp, fontWeight = FontWeight.SemiBold, color = JpColors.Ink)
                                                Text("Per-posting or digest notifications with email previews.", fontSize = 12.5.sp, color = JpColors.Muted)
                                            }
                                            Button(
                                                onClick = {
                                                    alertDialogTarget = null
                                                    showAlertDialog = true
                                                },
                                                shape = RoundedCornerShape(8.dp),
                                                colors = ButtonDefaults.buttonColors(containerColor = JpColors.Ink, contentColor = Color.White),
                                            ) { Text("New alert", fontSize = 12.5.sp) }
                                        }
                                    }
                                    item {
                                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            items(JobPulseCatalog.SUGGESTED_ALERTS) { (kw, cat) ->
                                                OutlinedButton(
                                                    onClick = {
                                                        viewModel.createAlert(
                                                            keyword = kw,
                                                            category = cat,
                                                            platform = "All Platforms",
                                                            jobType = "All types",
                                                            minSalary = 0,
                                                            frequency = "Instant",
                                                            deliveryMode = "per_posting",
                                                            emailEnabled = true,
                                                        )
                                                    },
                                                    shape = RoundedCornerShape(8.dp),
                                                    border = BorderStroke(1.dp, JpColors.Line),
                                                ) { Text("+ $kw", fontSize = 12.sp, color = JpColors.Ink) }
                                            }
                                        }
                                    }
                                    if (state.alerts.isEmpty()) {
                                        item {
                                            Surface(
                                                shape = RoundedCornerShape(12.dp),
                                                color = JpColors.Surface,
                                                border = BorderStroke(1.dp, JpColors.Line),
                                                modifier = Modifier.fillMaxWidth(),
                                            ) {
                                                Text(
                                                    "Tap a suggested preset above or create your own alert rule.",
                                                    fontSize = 13.sp,
                                                    color = JpColors.Muted,
                                                    modifier = Modifier.padding(18.dp),
                                                )
                                            }
                                        }
                                    } else {
                                        items(state.alerts, key = { it.id }) { alert ->
                                            Surface(
                                                shape = RoundedCornerShape(12.dp),
                                                color = JpColors.Surface,
                                                border = BorderStroke(1.dp, JpColors.Line),
                                                modifier = Modifier.fillMaxWidth(),
                                            ) {
                                                Row(
                                                    modifier = Modifier.padding(14.dp),
                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                    verticalAlignment = Alignment.CenterVertically,
                                                ) {
                                                    Column(modifier = Modifier.weight(1f)) {
                                                        Text(
                                                            alert.keyword.ifBlank { alert.category },
                                                            fontSize = 14.5.sp,
                                                            fontWeight = FontWeight.SemiBold,
                                                            color = if (alert.paused) JpColors.Faint else JpColors.Ink,
                                                        )
                                                        Text(
                                                            "${alert.category} · ${alert.platform} · ${if (alert.deliveryMode == "digest") "Digest" else "Each posting"}${if (alert.paused) " · Paused" else ""}",
                                                            fontSize = 12.sp,
                                                            color = JpColors.Muted,
                                                        )
                                                    }
                                                    Row {
                                                        IconButton(onClick = { viewModel.previewAlertEmail(alert) }) {
                                                            Icon(Icons.Outlined.Email, contentDescription = "Preview email", tint = JpColors.Ink, modifier = Modifier.size(19.dp))
                                                        }
                                                        IconButton(onClick = {
                                                            alertDialogTarget = alert
                                                            showAlertDialog = true
                                                        }) {
                                                            Icon(Icons.Outlined.Edit, contentDescription = "Edit alert", tint = JpColors.Ink, modifier = Modifier.size(19.dp))
                                                        }
                                                        IconButton(onClick = { viewModel.toggleAlertPaused(alert.id) }) {
                                                            Icon(
                                                                if (alert.paused) Icons.Outlined.PlayArrow else Icons.Outlined.Pause,
                                                                contentDescription = if (alert.paused) "Resume" else "Pause",
                                                                tint = JpColors.Ink,
                                                                modifier = Modifier.size(19.dp),
                                                            )
                                                        }
                                                        IconButton(onClick = { viewModel.deleteAlert(alert.id) }) {
                                                            Icon(Icons.Outlined.Delete, contentDescription = "Delete", tint = JpColors.Danger, modifier = Modifier.size(19.dp))
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        AppTab.SOURCES -> {
                            LazyVerticalGrid(
                                columns = GridCells.Fixed(if (isTablet) 2 else 1),
                                contentPadding = PaddingValues(16.dp),
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                item(span = { GridItemSpan(if (isTablet) 2 else 1) }) {
                                    Column {
                                        Text("Remote sources", fontSize = 20.sp, fontWeight = FontWeight.SemiBold, color = JpColors.Ink)
                                        Text("Toggle which feeds appear in your stream.", fontSize = 12.5.sp, color = JpColors.Muted)
                                    }
                                }
                                gridItems(JobPulseCatalog.PLATFORMS) { name ->
                                    val enabled = !state.prefs.platformsOff.contains(name)
                                    val status = state.sources.firstOrNull { it.name == name }
                                    Surface(
                                        shape = RoundedCornerShape(12.dp),
                                        color = JpColors.Surface,
                                        border = BorderStroke(1.dp, JpColors.Line),
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(14.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(name, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = JpColors.Ink)
                                                Text(JobPulseCatalog.PLATFORM_DESCRIPTIONS[name].orEmpty(), fontSize = 12.sp, color = JpColors.Muted)
                                                if (status != null) {
                                                    Text(
                                                        "${status.count} roles",
                                                        fontSize = 11.5.sp,
                                                        color = if (status.status == "online") JpColors.Ok else JpColors.Faint,
                                                    )
                                                }
                                            }
                                            Switch(
                                                checked = enabled,
                                                onCheckedChange = { viewModel.togglePlatformSource(name) },
                                                colors = SwitchDefaults.colors(checkedTrackColor = JpColors.Ink),
                                            )
                                        }
                                    }
                                }

                                item(span = { GridItemSpan(if (isTablet) 2 else 1) }) {
                                    Column(modifier = Modifier.padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Text("More remote boards", fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = JpColors.Ink)
                                        OutlinedTextField(
                                            value = externalQuery,
                                            onValueChange = { externalQuery = it },
                                            label = { Text("Search term") },
                                            singleLine = true,
                                            modifier = Modifier.fillMaxWidth().background(JpColors.Surface, RoundedCornerShape(10.dp)),
                                        )
                                    }
                                }

                                gridItems(JobPulseCatalog.EXTERNAL_JOB_BOARDS) { (board, region, buildUrl) ->
                                    Surface(
                                        onClick = {
                                            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(buildUrl(externalQuery.trim().ifEmpty { "remote" }))))
                                        },
                                        shape = RoundedCornerShape(12.dp),
                                        color = JpColors.Surface,
                                        border = BorderStroke(1.dp, JpColors.Line),
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(14.dp),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically,
                                        ) {
                                            Column {
                                                Text(board, fontSize = 14.sp, fontWeight = FontWeight.Medium, color = JpColors.Ink)
                                                Text(region, fontSize = 12.sp, color = JpColors.Faint)
                                            }
                                            Icon(Icons.Outlined.OpenInNew, contentDescription = null, tint = JpColors.Muted, modifier = Modifier.size(16.dp))
                                        }
                                    }
                                }
                            }
                        }

                        AppTab.SETTINGS -> {
                            var profileName by remember(state.prefs.profileName) { mutableStateOf(state.prefs.profileName) }
                            var profileRole by remember(state.prefs.profileRole) { mutableStateOf(state.prefs.profileRole) }
                            var profileLocation by remember(state.prefs.profileLocation) { mutableStateOf(state.prefs.profileLocation) }
                            val expiryLabel = remember(state.sessionExpiresAt) {
                                state.sessionExpiresAt?.let {
                                    DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(it * 1000L))
                                }
                            }

                            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
                                LazyColumn(
                                    modifier = Modifier.widthIn(max = 760.dp).fillMaxWidth(),
                                    contentPadding = PaddingValues(16.dp),
                                    verticalArrangement = Arrangement.spacedBy(14.dp),
                                ) {
                                    item {
                                        Surface(
                                            shape = RoundedCornerShape(14.dp),
                                            color = JpColors.Surface,
                                            border = BorderStroke(1.dp, JpColors.Line),
                                            modifier = Modifier.fillMaxWidth(),
                                        ) {
                                            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                                Row(
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                                                ) {
                                                    Surface(shape = CircleShape, color = JpColors.Ink, modifier = Modifier.size(42.dp)) {
                                                        Box(contentAlignment = Alignment.Center) {
                                                            val initials = (profileName.ifBlank { state.accountEmail }).take(2).uppercase()
                                                            Text(initials, color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                                                        }
                                                    }
                                                    Column {
                                                        Text(profileName.ifBlank { "Your profile" }, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = JpColors.Ink)
                                                        Text(
                                                            buildString {
                                                                append(state.accountEmail.ifBlank { "Signed in" })
                                                                if (expiryLabel != null) append(" · Ends $expiryLabel")
                                                            },
                                                            fontSize = 12.sp,
                                                            color = JpColors.Muted,
                                                        )
                                                    }
                                                }
                                                OutlinedTextField(value = profileName, onValueChange = { profileName = it }, label = { Text("Display name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                                OutlinedTextField(value = profileRole, onValueChange = { profileRole = it }, label = { Text("Role or focus") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                                OutlinedTextField(value = profileLocation, onValueChange = { profileLocation = it }, label = { Text("Location or timezone") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                    Button(
                                                        onClick = { viewModel.updateProfile(profileName, profileRole, profileLocation) },
                                                        shape = RoundedCornerShape(8.dp),
                                                        colors = ButtonDefaults.buttonColors(containerColor = JpColors.Ink, contentColor = Color.White),
                                                    ) { Text("Save profile", fontSize = 13.sp) }
                                                    OutlinedButton(
                                                        onClick = { showSignOutDialog = true },
                                                        shape = RoundedCornerShape(8.dp),
                                                        border = BorderStroke(1.dp, JpColors.Line),
                                                    ) {
                                                        Icon(Icons.Outlined.Logout, contentDescription = null, modifier = Modifier.size(16.dp), tint = JpColors.Danger)
                                                        Spacer(Modifier.size(6.dp))
                                                        Text("Sign out", fontSize = 13.sp, color = JpColors.Danger)
                                                    }
                                                }
                                            }
                                        }
                                    }
                                    item {
                                        PermissionsCard(
                                            prefs = state.prefs,
                                            notificationPermissionGranted = state.notificationPermissionGranted,
                                            soundChannelAllowed = state.soundChannelAllowed,
                                            ringerAudible = state.ringerAudible,
                                            onRequestNotificationPermission = onRequestNotificationPermission,
                                            onOpenNotificationSettings = { NotificationHelper.openNotificationSettings(context) },
                                            onOpenSoundSettings = { NotificationHelper.openSoundChannelSettings(context) },
                                            onTogglePush = { viewModel.updateNotificationPrefs(pushEnabled = it) },
                                            onToggleSound = { viewModel.updateNotificationPrefs(soundEnabled = it) },
                                            onToggleVibration = { viewModel.updateNotificationPrefs(vibrationEnabled = it) },
                                            onToggleBackgroundSync = { viewModel.updateNotificationPrefs(backgroundSyncEnabled = it) },
                                            onSelectTone = { viewModel.updateNotificationPrefs(soundTone = it) },
                                            onChangeVolume = { viewModel.updateNotificationPrefs(soundVolume = it) },
                                            onTestSound = { viewModel.playTestSound() },
                                            onSendTestNotification = { viewModel.sendTestNotification() },
                                        )
                                    }
                                    item {
                                        Surface(
                                            shape = RoundedCornerShape(14.dp),
                                            color = JpColors.Surface,
                                            border = BorderStroke(1.dp, JpColors.Line),
                                            modifier = Modifier.fillMaxWidth(),
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(16.dp),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically,
                                            ) {
                                                Column(modifier = Modifier.weight(1f)) {
                                                    Text("Local workspace", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = JpColors.Ink)
                                                    Text("Clear saved roles, alerts, and preferences on this device.", fontSize = 12.sp, color = JpColors.Muted)
                                                }
                                                OutlinedButton(
                                                    onClick = { showClearDataDialog = true },
                                                    shape = RoundedCornerShape(8.dp),
                                                    border = BorderStroke(1.dp, JpColors.Line),
                                                ) { Text("Clear", fontSize = 12.5.sp, color = JpColors.Danger) }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // Job Detail Bottom Sheet
    selectedJob?.let { job ->
        val isSaved = state.saved.containsKey(job.id)
        val isApplied = state.prefs.appliedIds.contains(job.id)
        ModalBottomSheet(
            onDismissRequest = { selectedJob = null },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = JpColors.Surface,
        ) {
            Column(
                modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(job.title, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = JpColors.Ink)
                Text("${job.company} · ${job.platform} · ${job.location}", fontSize = 13.sp, color = JpColors.Muted)
                Text("${job.salary} · ${job.type} · ${postedLabel(job.postedMins)}", fontSize = 12.5.sp, color = JpColors.Faint)
                HorizontalDivider(color = JpColors.Line)
                Text(job.desc.take(1200), fontSize = 13.5.sp, lineHeight = 20.sp, color = JpColors.Muted)
                Row(modifier = Modifier.fillMaxWidth().padding(vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = {
                            safeExternalUrl(job.applyUrl, job.platform)?.let { url ->
                                openInDefaultBrowser(context, url)
                            }
                        },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(9.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = JpColors.Ink, contentColor = Color.White),
                    ) {
                        Icon(Icons.Outlined.OpenInNew, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.size(6.dp))
                        Text("Apply")
                    }
                    IconButton(onClick = { shareText(job.title, "${job.title} at ${job.company}\n${job.applyUrl}") }) {
                        Icon(Icons.Outlined.Share, contentDescription = "Share", tint = JpColors.Ink)
                    }
                    OutlinedButton(onClick = { viewModel.toggleSaved(job) }, shape = RoundedCornerShape(9.dp)) {
                        Text(if (isSaved) "Saved" else "Save", color = JpColors.Ink)
                    }
                }
                OutlinedButton(
                    onClick = { viewModel.toggleApplied(job.id) },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(9.dp),
                ) {
                    Text(if (isApplied) "Marked as applied" else "Mark as applied", color = if (isApplied) JpColors.Ok else JpColors.Ink)
                }
                Spacer(Modifier.height(16.dp))
            }
        }
    }

    // Notifications Drawer Sheet
    if (showNotifsSheet) {
        ModalBottomSheet(onDismissRequest = { showNotifsSheet = false }, containerColor = JpColors.Surface) {
            Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("Notifications", fontSize = 17.sp, fontWeight = FontWeight.SemiBold, color = JpColors.Ink)
                    if (state.notifications.isNotEmpty()) {
                        TextButton(onClick = { viewModel.markAllNotifsRead() }) {
                            Text("Mark all read", color = JpColors.Ink, fontSize = 12.5.sp)
                        }
                    }
                }
                if (state.notifications.isEmpty()) {
                    Text("You're all caught up.", fontSize = 13.sp, color = JpColors.Muted, modifier = Modifier.padding(vertical = 30.dp))
                } else {
                    LazyColumn(contentPadding = PaddingValues(bottom = 28.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(state.notifications, key = { it.id }) { notif ->
                            val read = state.prefs.readIds.contains(notif.id)
                            Surface(
                                onClick = {
                                    viewModel.markNotifRead(notif.id)
                                    notif.matchedJobs.firstOrNull()?.let { selectedJob = it }
                                    showNotifsSheet = false
                                },
                                shape = RoundedCornerShape(10.dp),
                                color = if (read) JpColors.Bg else JpColors.Surface,
                                border = BorderStroke(1.dp, JpColors.Line),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Row(
                                    modifier = Modifier.padding(12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                        Text(notif.title, fontSize = 13.5.sp, fontWeight = if (read) FontWeight.Normal else FontWeight.SemiBold, color = JpColors.Ink)
                                        Text("${notif.company} · ${notif.platform} · ${notif.whenLabel}", fontSize = 12.sp, color = JpColors.Muted)
                                        Text(notif.reason, fontSize = 11.5.sp, color = JpColors.Faint)
                                        if (notif.matchedJobs.size > 1) {
                                            Spacer(Modifier.height(6.dp))
                                            notif.matchedJobs.forEach { matchedJob ->
                                                TextButton(
                                                    onClick = {
                                                        viewModel.markNotifRead(notif.id)
                                                        selectedJob = matchedJob
                                                        showNotifsSheet = false
                                                    },
                                                    contentPadding = PaddingValues(horizontal = 4.dp, vertical = 2.dp),
                                                ) {
                                                    Text("${matchedJob.title} · ${matchedJob.company}", fontSize = 12.sp, color = JpColors.Ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                                }
                                            }
                                        }
                                    }
                                    IconButton(onClick = { viewModel.dismissNotif(notif.id) }, modifier = Modifier.size(28.dp)) {
                                        Icon(Icons.Outlined.Close, contentDescription = "Dismiss", tint = JpColors.Faint, modifier = Modifier.size(15.dp))
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // Create / Edit Alert Dialog
    if (showAlertDialog) {
        val editing = alertDialogTarget
        var keyword by remember(editing) { mutableStateOf(editing?.keyword.orEmpty()) }
        var category by remember(editing) { mutableStateOf(editing?.category ?: "All") }
        var platform by remember(editing) { mutableStateOf(editing?.platform ?: "All Platforms") }
        var jobType by remember(editing) { mutableStateOf(editing?.jobType ?: "All types") }
        var minSalaryText by remember(editing) { mutableStateOf(if ((editing?.minSalary ?: 0) > 0) "${editing?.minSalary}" else "") }
        var frequency by remember(editing) { mutableStateOf(editing?.frequency ?: "Instant") }
        var deliveryMode by remember(editing) { mutableStateOf(editing?.deliveryMode ?: "per_posting") }
        var emailEnabled by remember(editing) { mutableStateOf(editing?.emailEnabled ?: true) }

        AlertDialog(
            onDismissRequest = { showAlertDialog = false },
            containerColor = JpColors.Surface,
            title = { Text(if (editing == null) "Create job alert" else "Edit job alert", fontWeight = FontWeight.SemiBold, color = JpColors.Ink) },
            text = {
                Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(value = keyword, onValueChange = { keyword = it }, label = { Text("Keyword") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(
                        value = minSalaryText,
                        onValueChange = { minSalaryText = it.filter(Char::isDigit) },
                        label = { Text("Min salary (USD/yr, optional)") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Text("Category", fontSize = 12.sp, color = JpColors.Muted)
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(JobPulseCatalog.CATEGORIES.take(8)) { cat ->
                            FilterChip(selected = category == cat, onClick = { category = cat }, label = { Text(cat, fontSize = 11.5.sp) })
                        }
                    }
                    Text("Source", fontSize = 12.sp, color = JpColors.Muted)
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(listOf("All Platforms") + JobPulseCatalog.PLATFORMS) { p ->
                            FilterChip(selected = platform == p, onClick = { platform = p }, label = { Text(p, fontSize = 11.5.sp) })
                        }
                    }
                    Text("Type", fontSize = 12.sp, color = JpColors.Muted)
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(JobPulseCatalog.TYPES) { t ->
                            FilterChip(selected = jobType == t, onClick = { jobType = t }, label = { Text(t, fontSize = 11.5.sp) })
                        }
                    }
                    Text("Delivery", fontSize = 12.sp, color = JpColors.Muted)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(selected = deliveryMode == "per_posting", onClick = { deliveryMode = "per_posting" }, label = { Text("Each posting") })
                        FilterChip(selected = deliveryMode == "digest", onClick = { deliveryMode = "digest" }, label = { Text("Digest") })
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("Instant", "Daily", "Weekly").forEach { freq ->
                            FilterChip(selected = frequency == freq, onClick = { frequency = freq }, label = { Text(freq, fontSize = 11.5.sp) })
                        }
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("Include in email alerts", fontSize = 13.sp, color = JpColors.Ink)
                        Switch(checked = emailEnabled, onCheckedChange = { emailEnabled = it }, colors = SwitchDefaults.colors(checkedTrackColor = JpColors.Ink))
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val salary = minSalaryText.toIntOrNull() ?: 0
                        if (editing == null) {
                            viewModel.createAlert(keyword, category, platform, jobType, salary, frequency, deliveryMode, emailEnabled)
                        } else {
                            viewModel.updateAlert(editing.id, keyword, category, platform, jobType, salary, frequency, deliveryMode, emailEnabled)
                        }
                        showAlertDialog = false
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = JpColors.Ink, contentColor = Color.White),
                ) { Text(if (editing == null) "Save alert" else "Update") }
            },
            dismissButton = {
                TextButton(onClick = { showAlertDialog = false }) { Text("Cancel", color = JpColors.Muted) }
            },
        )
    }

    // Email Preview Dialog
    state.emailPreview?.let { preview ->
        var recipient by remember(state.accountEmail) { mutableStateOf(state.accountEmail) }
        AlertDialog(
            onDismissRequest = { viewModel.closeEmailPreview() },
            containerColor = JpColors.Surface,
            title = { Text(preview.subject.ifBlank { "Email preview" }, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = JpColors.Ink) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    AndroidView(
                        modifier = Modifier.fillMaxWidth().height(260.dp),
                        factory = { ctx ->
                            WebView(ctx).apply {
                                settings.javaScriptEnabled = false
                                loadDataWithBaseURL(null, preview.html, "text/html", "utf-8", null)
                            }
                        },
                    )
                    OutlinedTextField(value = recipient, onValueChange = { recipient = it }, label = { Text("Recipient email") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(
                    enabled = preview.emailConfigured && !state.emailBusy,
                    onClick = { viewModel.sendPreviewEmail(recipient) },
                    colors = ButtonDefaults.buttonColors(containerColor = JpColors.Ink, contentColor = Color.White),
                ) { Text(if (state.emailBusy) "Sending..." else "Send email") }
            },
            dismissButton = {
                TextButton(onClick = { viewModel.closeEmailPreview() }) { Text("Close", color = JpColors.Muted) }
            },
        )
    }

    if (showSignOutDialog) {
        AlertDialog(
            onDismissRequest = { showSignOutDialog = false },
            containerColor = JpColors.Surface,
            title = { Text("Sign out?", color = JpColors.Ink) },
            text = { Text("You will need to sign in again to access JobPulse on this device.", color = JpColors.Muted) },
            confirmButton = {
                Button(
                    onClick = { showSignOutDialog = false; viewModel.signOut() },
                    colors = ButtonDefaults.buttonColors(containerColor = JpColors.Danger, contentColor = Color.White),
                ) { Text("Sign out") }
            },
            dismissButton = { TextButton(onClick = { showSignOutDialog = false }) { Text("Cancel", color = JpColors.Muted) } },
        )
    }

    if (showClearDataDialog) {
        AlertDialog(
            onDismissRequest = { showClearDataDialog = false },
            containerColor = JpColors.Surface,
            title = { Text("Clear local data?", color = JpColors.Ink) },
            text = { Text("This removes your saved jobs, alerts, and preferences stored on this device.", color = JpColors.Muted) },
            confirmButton = {
                Button(
                    onClick = { showClearDataDialog = false; viewModel.resetLocalData() },
                    colors = ButtonDefaults.buttonColors(containerColor = JpColors.Danger, contentColor = Color.White),
                ) { Text("Clear") }
            },
            dismissButton = { TextButton(onClick = { showClearDataDialog = false }) { Text("Cancel", color = JpColors.Muted) } },
        )
    }
}

@Composable
private fun JobRowCard(
    job: Job,
    isSaved: Boolean,
    isApplied: Boolean,
    onClick: () -> Unit,
    onToggleSave: () -> Unit,
) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = JpColors.Surface,
        border = BorderStroke(1.dp, JpColors.Line),
        modifier = Modifier.fillMaxWidth().clickable { onClick() },
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(job.title, fontSize = 14.5.sp, fontWeight = FontWeight.SemiBold, color = JpColors.Ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    Text("${job.company} · ${job.platform}", fontSize = 12.5.sp, color = JpColors.Muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                IconButton(onClick = onToggleSave, modifier = Modifier.size(32.dp)) {
                    Icon(
                        if (isSaved) Icons.Outlined.Bookmark else Icons.Outlined.BookmarkBorder,
                        contentDescription = if (isSaved) "Remove saved" else "Save",
                        tint = if (isSaved) JpColors.Ink else JpColors.Faint,
                        modifier = Modifier.size(19.dp),
                    )
                }
            }
            Text(
                "${job.salary} · ${job.type} · ${postedLabel(job.postedMins)}${if (isApplied) " · Applied" else ""}",
                fontSize = 12.sp,
                color = if (isApplied) JpColors.Ok else JpColors.Faint,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}
