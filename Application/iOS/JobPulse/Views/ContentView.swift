import SwiftUI
import WebKit

private enum AppSection: String, CaseIterable, Identifiable {
    case feed, saved, alerts, sources, settings
    var id: String { rawValue }
    var title: String {
        switch self {
        case .feed: return "Feed"
        case .saved: return "Saved"
        case .alerts: return "Alerts"
        case .sources: return "Sources"
        case .settings: return "Settings"
        }
    }
    var icon: String {
        switch self {
        case .feed: return "house"
        case .saved: return "bookmark"
        case .alerts: return "bell"
        case .sources: return "globe"
        case .settings: return "gearshape"
        }
    }
}

struct ContentView: View {
    @StateObject private var viewModel = JobPulseViewModel()
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.scenePhase) private var scenePhase
    @State private var selectedSection: AppSection = .feed
    @State private var selectedJob: Job?
    @State private var pendingNotificationJobId: String?
    @State private var showNotifications = false
    @State private var showAlertSheet = false
    @State private var editingAlert: AlertItem?
    @State private var showSignOutConfirm = false
    @State private var showClearDataConfirm = false
    @State private var showFirstRunNotificationPrompt = false
    @State private var savedFilter: String = "all"
    @State private var externalQuery: String = "remote"

    private var gridColumns: [GridItem] {
        [GridItem(.adaptive(minimum: sizeClass == .regular ? 320 : 340, maximum: 640), spacing: 12)]
    }

    var body: some View {
        Group {
            if viewModel.authStatus != .signedIn {
                LoginContainerView(
                    authStatus: viewModel.authStatus,
                    authErrorKind: viewModel.authErrorKind,
                    origin: viewModel.api.origin,
                    onRetry: { Task { await viewModel.checkSession() } },
                    onSessionCaptured: { viewModel.onSessionCaptured($0) }
                )
            } else if sizeClass == .regular {
                // iPad / landscape split sidebar
                NavigationSplitView {
                    List(AppSection.allCases, selection: Binding(
                        get: { Optional(selectedSection) },
                        set: { if let next = $0 { selectedSection = next } }
                    )) { section in
                        Label(section.title, systemImage: section.icon)
                            .tag(section)
                    }
                    .navigationTitle("JobPulse")
                    .listStyle(.sidebar)
                } detail: {
                    sectionView(selectedSection)
                }
                .tint(JpTheme.ink)
                .modifier(SharedSheetsModifier(
                    viewModel: viewModel,
                    selectedJob: $selectedJob,
                    showNotifications: $showNotifications,
                    showAlertSheet: $showAlertSheet,
                    editingAlert: $editingAlert,
                    showSignOutConfirm: $showSignOutConfirm,
                    showClearDataConfirm: $showClearDataConfirm
                ))
            } else {
                // iPhone compact TabView
                TabView(selection: $selectedSection) {
                    ForEach(AppSection.allCases) { section in
                        sectionView(section)
                            .tabItem { Label(section.title, systemImage: section.icon) }
                            .tag(section)
                    }
                }
                .tint(JpTheme.ink)
                .modifier(SharedSheetsModifier(
                    viewModel: viewModel,
                    selectedJob: $selectedJob,
                    showNotifications: $showNotifications,
                    showAlertSheet: $showAlertSheet,
                    editingAlert: $editingAlert,
                    showSignOutConfirm: $showSignOutConfirm,
                    showClearDataConfirm: $showClearDataConfirm
                ))
            }
        }
        .overlay(alignment: .bottom) {
            if let message = viewModel.toastMessage {
                Text(message)
                    .font(.system(size: 13, weight: .medium))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 10)
                    .background(JpTheme.ink)
                    .clipShape(Capsule())
                    .padding(.bottom, sizeClass == .regular ? 24 : 72)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .animation(.easeInOut(duration: 0.2), value: viewModel.toastMessage)
        .onReceive(NotificationCenter.default.publisher(for: .jobPulseOpenJob)) { event in
            guard let jobId = event.userInfo?["jobId"] as? String else { return }
            let notificationId = event.userInfo?["notificationId"] as? String
            if let notificationId { viewModel.markRead(notificationId) }
            pendingNotificationJobId = jobId
            openPendingNotificationJobIfAvailable()
        }
        .onChange(of: viewModel.jobs) { _ in openPendingNotificationJobIfAvailable() }
        .onAppear { checkFirstRunNotificationPermission() }
        .onChange(of: scenePhase) { phase in
            if phase == .active { viewModel.refreshIfStale() }
        }
        .onChange(of: viewModel.authStatus) { _ in checkFirstRunNotificationPermission() }
        .alert("Enable JobPulse notifications?", isPresented: $showFirstRunNotificationPrompt) {
            Button("Enable alerts") {
                Task {
                    let granted = await NotificationManager.shared.requestPermission()
                    if granted {
                        viewModel.prefs.pushEnabled = true
                        viewModel.persistPrefs()
                    } else {
                        viewModel.showToast("Notifications were not enabled. You can change this in iOS Settings.")
                    }
                }
            }
            Button("Not now", role: .cancel) { }
        } message: {
            Text("Allow notifications to see matching jobs as they arrive. Alert sounds and badges follow your iPhone notification settings, and you can change your preferences anytime.")
        }
    }

    private func checkFirstRunNotificationPermission() {
        guard viewModel.authStatus == .signedIn else { return }
        guard !UserDefaults.standard.bool(forKey: "jobpulse.notificationPromptSeen") else { return }
        Task {
            await NotificationManager.shared.refreshStatus()
            guard NotificationManager.shared.authorizationStatus == .notDetermined else { return }
            UserDefaults.standard.set(true, forKey: "jobpulse.notificationPromptSeen")
            showFirstRunNotificationPrompt = true
        }
    }

    private func openPendingNotificationJobIfAvailable() {
        guard let jobId = pendingNotificationJobId else { return }
        guard let job = viewModel.jobs.first(where: { $0.id == jobId }) else { return }
        selectedSection = .feed
        selectedJob = job
        pendingNotificationJobId = nil
    }

    @ViewBuilder
    private func sectionView(_ section: AppSection) -> some View {
        switch section {
        case .feed: feedTab
        case .saved: savedTab
        case .alerts: alertsTab
        case .sources: sourcesTab
        case .settings: settingsTab
        }
    }

    private var feedTab: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 12) {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(JobPulseCatalog.categories, id: \.self) { cat in
                                let active = viewModel.selectedCategory == cat
                                Button {
                                    viewModel.selectedCategory = cat
                                } label: {
                                    Text(cat)
                                        .font(.system(size: 12.5, weight: .medium))
                                        .padding(.horizontal, 12)
                                        .padding(.vertical, 7)
                                        .background(active ? JpTheme.ink : JpTheme.surface)
                                        .foregroundStyle(active ? .white : JpTheme.ink)
                                        .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                                        .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).stroke(active ? JpTheme.ink : JpTheme.line, lineWidth: 1))
                                }
                            }
                        }
                    }

                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(JobPulseCatalog.types, id: \.self) { type in
                                let active = viewModel.selectedType == type
                                Button {
                                    viewModel.selectedType = type
                                } label: {
                                    Text(type)
                                        .font(.system(size: 12, weight: .medium))
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 6)
                                        .background(active ? JpTheme.surfaceSubtle : JpTheme.surface)
                                        .foregroundStyle(active ? JpTheme.ink : JpTheme.muted)
                                        .clipShape(RoundedRectangle(cornerRadius: 7, style: .continuous))
                                        .overlay(RoundedRectangle(cornerRadius: 7, style: .continuous).stroke(active ? JpTheme.ink.opacity(0.35) : JpTheme.line, lineWidth: 1))
                                }
                            }
                        }
                    }

                    if viewModel.feedLoading && viewModel.jobs.isEmpty {
                        ProgressView().tint(JpTheme.ink).padding(.vertical, 48)
                    } else if let error = viewModel.feedError, viewModel.jobs.isEmpty {
                        VStack(spacing: 10) {
                            Text("Couldn't load remote jobs")
                                .font(.system(size: 15, weight: .semibold))
                                .foregroundStyle(JpTheme.ink)
                            Text(error)
                                .font(.system(size: 12.5))
                                .foregroundStyle(JpTheme.muted)
                                .multilineTextAlignment(.center)
                            Button("Try again") { Task { await viewModel.refreshJobs() } }
                                .font(.system(size: 13, weight: .medium))
                                .foregroundStyle(JpTheme.ink)
                                .padding(.horizontal, 14)
                                .padding(.vertical, 8)
                                .overlay(RoundedRectangle(cornerRadius: 8).stroke(JpTheme.line, lineWidth: 1))
                        }
                        .padding(20)
                        .frame(maxWidth: .infinity)
                        .jpCard()
                    } else if viewModel.filteredJobs.isEmpty {
                        Text("No remote roles match your filters.")
                            .font(.system(size: 13.5))
                            .foregroundStyle(JpTheme.muted)
                            .padding(.vertical, 48)
                    } else {
                        LazyVGrid(columns: gridColumns, spacing: 12) {
                            ForEach(viewModel.filteredJobs) { job in
                                JobCardRow(
                                    job: job,
                                    isSaved: viewModel.saved[job.id] != nil,
                                    isApplied: viewModel.prefs.appliedIds.contains(job.id),
                                    onTap: { selectedJob = job },
                                    onToggleSave: { viewModel.toggleSaved(job) }
                                )
                            }
                        }
                    }
                }
                .padding(16)
            }
            .background(JpTheme.bg)
            .searchable(text: $viewModel.search, prompt: "Search roles, companies, or skills")
            .refreshable { await viewModel.refreshJobs(silent: true) }
            .navigationTitle("JobPulse")
            .toolbar {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    Button {
                        viewModel.sortBySalary.toggle()
                    } label: {
                        Image(systemName: viewModel.sortBySalary ? "dollarsign.circle.fill" : "arrow.up.arrow.down")
                    }
                    .accessibilityLabel(viewModel.sortBySalary ? "Sorted by salary" : "Sort by salary")
                    Button {
                        Task { await viewModel.refreshJobs() }
                    } label: {
                        Image(systemName: "arrow.clockwise")
                    }
                    Button {
                        showNotifications = true
                    } label: {
                        ZStack(alignment: .topTrailing) {
                            Image(systemName: "bell")
                            if viewModel.unreadCount > 0 {
                                Circle().fill(JpTheme.ink).frame(width: 8, height: 8).offset(x: 3, y: -3)
                            }
                        }
                    }
                }
            }
        }
    }

    private var savedTab: some View {
        NavigationStack {
            ScrollView {
                let allSaved = viewModel.saved.values.sorted { $0.savedAt > $1.savedAt }
                let applied = Set(viewModel.prefs.appliedIds)
                let visible = allSaved.filter { entry in
                    if savedFilter == "applied" { return applied.contains(entry.job.id) }
                    if savedFilter == "pending" { return !applied.contains(entry.job.id) }
                    return true
                }
                VStack(spacing: 12) {
                    Picker("Filter", selection: $savedFilter) {
                        Text("All (\(allSaved.count))").tag("all")
                        Text("To apply").tag("pending")
                        Text("Applied").tag("applied")
                    }
                    .pickerStyle(.segmented)

                    if visible.isEmpty {
                        Text("Save remote roles to track them here.")
                            .font(.system(size: 13.5))
                            .foregroundStyle(JpTheme.muted)
                            .padding(.top, 60)
                    } else {
                        LazyVGrid(columns: gridColumns, spacing: 12) {
                            ForEach(visible) { entry in
                                JobCardRow(
                                    job: entry.job,
                                    isSaved: true,
                                    isApplied: applied.contains(entry.job.id),
                                    onTap: { selectedJob = entry.job },
                                    onToggleSave: { viewModel.toggleSaved(entry.job) }
                                )
                            }
                        }
                    }
                }
                .padding(16)
            }
            .background(JpTheme.bg)
            .navigationTitle("Saved")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    if !viewModel.saved.isEmpty {
                        ShareLink(item: viewModel.exportSavedText()) {
                            Image(systemName: "square.and.arrow.up")
                        }
                    }
                }
            }
        }
    }

    private var alertsTab: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 12) {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(JobPulseCatalog.suggestedAlerts, id: \.keyword) { preset in
                                Button("+ \(preset.keyword)") {
                                    viewModel.createAlert(keyword: preset.keyword, category: preset.category)
                                }
                                .font(.system(size: 12, weight: .medium))
                                .padding(.horizontal, 11)
                                .padding(.vertical, 7)
                                .background(JpTheme.surface)
                                .foregroundStyle(JpTheme.ink)
                                .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                                .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).stroke(JpTheme.line, lineWidth: 1))
                            }
                        }
                    }

                    if viewModel.alerts.isEmpty {
                        Text("Tap a suggested preset above or create a custom alert rule for per-posting or digest notifications.")
                            .font(.system(size: 13))
                            .foregroundStyle(JpTheme.muted)
                            .padding(18)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .jpCard()
                    } else {
                        ForEach(viewModel.alerts) { alert in
                            HStack(spacing: 12) {
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(alert.keyword.isEmpty ? alert.category : alert.keyword)
                                        .font(.system(size: 14.5, weight: .semibold))
                                        .foregroundStyle(alert.paused ? JpTheme.faint : JpTheme.ink)
                                    Text("\(alert.category) · \(alert.platform) · \(alert.deliveryMode == "digest" ? "Digest" : "Each posting")\(alert.paused ? " · Paused" : "")")
                                        .font(.system(size: 12))
                                        .foregroundStyle(JpTheme.muted)
                                }
                                Spacer()
                                Button { Task { await viewModel.previewEmail(for: alert) } } label: {
                                    Image(systemName: "envelope").foregroundStyle(JpTheme.ink)
                                }
                                Button {
                                    editingAlert = alert
                                    showAlertSheet = true
                                } label: { Image(systemName: "pencil").foregroundStyle(JpTheme.ink) }
                                Button { viewModel.toggleAlertPaused(alert.id) } label: {
                                    Image(systemName: alert.paused ? "play.fill" : "pause.fill").foregroundStyle(JpTheme.ink)
                                }
                                Button { viewModel.deleteAlert(alert.id) } label: {
                                    Image(systemName: "trash").foregroundStyle(JpTheme.danger)
                                }
                            }
                            .padding(14)
                            .jpCard()
                        }
                    }
                }
                .padding(16)
                .frame(maxWidth: 760)
                .frame(maxWidth: .infinity)
            }
            .background(JpTheme.bg)
            .navigationTitle("Alerts")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        editingAlert = nil
                        showAlertSheet = true
                    } label: { Image(systemName: "plus") }
                }
            }
        }
    }

    private var sourcesTab: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    LazyVGrid(columns: gridColumns, spacing: 10) {
                        ForEach(JobPulseCatalog.platforms, id: \.self) { name in
                            let status = viewModel.sources.first { $0.name == name }
                            Toggle(isOn: Binding(
                                get: { !viewModel.prefs.platformsOff.contains(name) },
                                set: { _ in viewModel.togglePlatform(name) }
                            )) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(name).font(.system(size: 14, weight: .semibold)).foregroundStyle(JpTheme.ink)
                                    Text(JobPulseCatalog.platformDescriptions[name] ?? "").font(.system(size: 12)).foregroundStyle(JpTheme.muted)
                                    if let status {
                                        Text("\(status.count) roles")
                                            .font(.system(size: 11.5))
                                            .foregroundStyle(status.status == "online" ? JpTheme.ok : JpTheme.faint)
                                    }
                                }
                            }
                            .tint(JpTheme.ink)
                            .padding(14)
                            .jpCard()
                        }
                    }

                    Text("More remote boards")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(JpTheme.ink)
                        .padding(.top, 6)

                    TextField("Search term", text: $externalQuery)
                        .textFieldStyle(.roundedBorder)

                    LazyVGrid(columns: gridColumns, spacing: 10) {
                        ForEach(JobPulseCatalog.externalJobBoards) { board in
                            if let url = board.buildURL(externalQuery.trimmingCharacters(in: .whitespaces).isEmpty ? "remote" : externalQuery.trimmingCharacters(in: .whitespaces)) {
                                Link(destination: url) {
                                    HStack {
                                        VStack(alignment: .leading, spacing: 2) {
                                            Text(board.name).font(.system(size: 14, weight: .medium)).foregroundStyle(JpTheme.ink)
                                            Text(board.region).font(.system(size: 12)).foregroundStyle(JpTheme.faint)
                                        }
                                        Spacer()
                                        Image(systemName: "arrow.up.right").font(.system(size: 12)).foregroundStyle(JpTheme.muted)
                                    }
                                    .padding(14)
                                    .jpCard()
                                }
                            }
                        }
                    }
                }
                .padding(16)
            }
            .background(JpTheme.bg)
            .navigationTitle("Sources")
        }
    }

    private var settingsTab: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    ProfileCard(viewModel: viewModel, onSignOut: { showSignOutConfirm = true })
                    PermissionsSectionView(viewModel: viewModel)
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Local workspace").font(.system(size: 14, weight: .semibold)).foregroundStyle(JpTheme.ink)
                            Text("Clear saved roles, alerts, and preferences on this device.").font(.system(size: 12)).foregroundStyle(JpTheme.muted)
                        }
                        Spacer()
                        Button("Clear") { showClearDataConfirm = true }
                            .font(.system(size: 12.5, weight: .medium))
                            .padding(.horizontal, 12)
                            .padding(.vertical, 7)
                            .overlay(RoundedRectangle(cornerRadius: 8).stroke(JpTheme.line, lineWidth: 1))
                            .foregroundStyle(JpTheme.danger)
                    }
                    .padding(16)
                    .jpCard()
                }
                .padding(16)
                .frame(maxWidth: 760)
                .frame(maxWidth: .infinity)
            }
            .background(JpTheme.bg)
            .navigationTitle("Settings")
        }
    }
}

private struct SharedSheetsModifier: ViewModifier {
    @ObservedObject var viewModel: JobPulseViewModel
    @Binding var selectedJob: Job?
    @Binding var showNotifications: Bool
    @Binding var showAlertSheet: Bool
    @Binding var editingAlert: AlertItem?
    @Binding var showSignOutConfirm: Bool
    @Binding var showClearDataConfirm: Bool

    func body(content: Content) -> some View {
        content
            .sheet(item: $selectedJob) { job in
                JobDetailSheet(viewModel: viewModel, job: job)
            }
            .sheet(isPresented: $showNotifications) {
                NotificationsSheet(viewModel: viewModel) { job in
                    showNotifications = false
                    selectedJob = job
                }
            }
            .sheet(isPresented: $showAlertSheet) {
                AlertEditorSheet(editing: editingAlert) { kw, cat, plat, type, minSal, freq, mode, email in
                    if let target = editingAlert {
                        viewModel.updateAlert(id: target.id, keyword: kw, category: cat, platform: plat, jobType: type, minSalary: minSal, frequency: freq, deliveryMode: mode, emailEnabled: email)
                    } else {
                        viewModel.createAlert(keyword: kw, category: cat, platform: plat, jobType: type, minSalary: minSal, frequency: freq, deliveryMode: mode, emailEnabled: email)
                    }
                }
            }
            .sheet(isPresented: Binding(
                get: { viewModel.emailPreview != nil },
                set: { if !$0 { viewModel.closeEmailPreview() } }
            )) {
                if let preview = viewModel.emailPreview {
                    EmailPreviewSheet(viewModel: viewModel, preview: preview)
                }
            }
            .confirmationDialog("Sign out?", isPresented: $showSignOutConfirm, titleVisibility: .visible) {
                Button("Sign out", role: .destructive) { Task { await viewModel.signOut() } }
                Button("Cancel", role: .cancel) {}
            } message: {
                Text("You will need to sign in again to access JobPulse on this device.")
            }
            .confirmationDialog("Clear local data?", isPresented: $showClearDataConfirm, titleVisibility: .visible) {
                Button("Clear", role: .destructive) { viewModel.resetLocalData() }
                Button("Cancel", role: .cancel) {}
            } message: {
                Text("This removes your saved jobs, alerts, and preferences stored on this device.")
            }
    }
}

private struct JobCardRow: View {
    let job: Job
    let isSaved: Bool
    let isApplied: Bool
    let onTap: () -> Void
    let onToggleSave: () -> Void

    var body: some View {
        HStack(alignment: .top, spacing: 8) {
            VStack(alignment: .leading, spacing: 5) {
                Text(job.title)
                    .font(.system(size: 14.5, weight: .semibold))
                    .foregroundStyle(JpTheme.ink)
                    .lineLimit(2)
                    .multilineTextAlignment(.leading)
                Text("\(job.company) · \(job.platform)")
                    .font(.system(size: 12.5))
                    .foregroundStyle(JpTheme.muted)
                    .lineLimit(1)
                Text("\(job.salary) · \(job.type) · \(JobPulseCatalog.postedLabel(job.postedMins))\(isApplied ? " · Applied" : "")")
                    .font(.system(size: 12))
                    .foregroundStyle(isApplied ? JpTheme.ok : JpTheme.faint)
                    .lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .contentShape(Rectangle())
            .onTapGesture(perform: onTap)

            Button(action: onToggleSave) {
                Image(systemName: isSaved ? "bookmark.fill" : "bookmark")
                    .foregroundStyle(isSaved ? JpTheme.ink : JpTheme.faint)
                    .frame(width: 32, height: 32)
            }
            .accessibilityLabel(isSaved ? "Remove saved" : "Save job")
        }
        .padding(14)
        .jpCard()
    }
}

private struct ProfileCard: View {
    @ObservedObject var viewModel: JobPulseViewModel
    let onSignOut: () -> Void

    @State private var name = ""
    @State private var role = ""
    @State private var location = ""

    private var expiryText: String? {
        guard let exp = viewModel.sessionExpiresAt else { return nil }
        return Date(timeIntervalSince1970: exp).formatted(date: .omitted, time: .shortened)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                Text(String((name.isEmpty ? viewModel.accountEmail : name).prefix(2)).uppercased())
                    .font(.system(size: 13, weight: .medium, design: .monospaced))
                    .foregroundStyle(.white)
                    .frame(width: 40, height: 40)
                    .background(JpTheme.ink)
                    .clipShape(Circle())
                VStack(alignment: .leading, spacing: 1) {
                    Text(name.isEmpty ? "Your profile" : name)
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(JpTheme.ink)
                    Text("\(viewModel.accountEmail.isEmpty ? "Signed in" : viewModel.accountEmail)\(expiryText.map { " · Ends \($0)" } ?? "")")
                        .font(.system(size: 12))
                        .foregroundStyle(JpTheme.muted)
                }
            }
            TextField("Display name", text: $name).textFieldStyle(.roundedBorder)
            TextField("Role or focus", text: $role).textFieldStyle(.roundedBorder)
            TextField("Location or timezone", text: $location).textFieldStyle(.roundedBorder)
            HStack(spacing: 10) {
                Button("Save profile") { viewModel.saveProfile(name: name, role: role, location: location) }
                    .font(.system(size: 13, weight: .medium))
                    .padding(.horizontal, 14)
                    .padding(.vertical, 9)
                    .background(JpTheme.ink)
                    .foregroundStyle(.white)
                    .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                Button("Sign out", action: onSignOut)
                    .font(.system(size: 13, weight: .medium))
                    .padding(.horizontal, 14)
                    .padding(.vertical, 9)
                    .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).stroke(JpTheme.line, lineWidth: 1))
                    .foregroundStyle(JpTheme.danger)
            }
        }
        .padding(16)
        .jpCard()
        .onAppear {
            name = viewModel.prefs.profileName
            role = viewModel.prefs.profileRole
            location = viewModel.prefs.profileLocation
        }
    }
}

private struct JobDetailSheet: View {
    @ObservedObject var viewModel: JobPulseViewModel
    let job: Job
    @Environment(\.openURL) private var openURL
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    Text(job.title).font(.system(size: 20, weight: .semibold)).foregroundStyle(JpTheme.ink)
                    Text("\(job.company) · \(job.platform) · \(job.location)").font(.system(size: 13.5)).foregroundStyle(JpTheme.muted)
                    Text("\(job.salary) · \(job.type) · \(JobPulseCatalog.postedLabel(job.postedMins))").font(.system(size: 12.5)).foregroundStyle(JpTheme.faint)
                    Divider()
                    Text(job.desc).font(.system(size: 14)).foregroundStyle(JpTheme.muted)
                }
                .padding(20)
            }
            .background(JpTheme.bg)
            .safeAreaInset(edge: .bottom) {
                VStack(spacing: 8) {
                    HStack(spacing: 10) {
                        Button {
                            if let url = JobPulseCatalog.safeExternalURL(job.applyUrl, platform: job.platform) {
                                openURL(url)
                            }
                        } label: {
                            Text("Apply")
                                .font(.system(size: 14, weight: .medium))
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 12)
                                .background(JpTheme.ink)
                                .foregroundStyle(.white)
                                .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                        }
                        if let url = JobPulseCatalog.safeExternalURL(job.applyUrl, platform: job.platform) {
                            ShareLink(item: url) {
                                Image(systemName: "square.and.arrow.up")
                                    .frame(width: 44, height: 44)
                                    .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(JpTheme.line, lineWidth: 1))
                                    .foregroundStyle(JpTheme.ink)
                            }
                        }
                        Button { viewModel.toggleSaved(job) } label: {
                            Text(viewModel.saved[job.id] != nil ? "Saved" : "Save")
                                .font(.system(size: 14, weight: .medium))
                                .padding(.horizontal, 16)
                                .padding(.vertical, 12)
                                .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(JpTheme.line, lineWidth: 1))
                                .foregroundStyle(JpTheme.ink)
                        }
                    }
                    Button { viewModel.toggleApplied(job.id) } label: {
                        Text(viewModel.prefs.appliedIds.contains(job.id) ? "Marked as applied" : "Mark as applied")
                            .font(.system(size: 13, weight: .medium))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 10)
                            .foregroundStyle(viewModel.prefs.appliedIds.contains(job.id) ? JpTheme.ok : JpTheme.ink)
                            .overlay(RoundedRectangle(cornerRadius: 9, style: .continuous).stroke(JpTheme.line, lineWidth: 1))
                    }
                }
                .padding(16)
                .background(JpTheme.surface)
            }
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) { Button("Done") { dismiss() } }
            }
        }
    }
}

private struct NotificationsSheet: View {
    @ObservedObject var viewModel: JobPulseViewModel
    let onSelectJob: (Job) -> Void
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                if viewModel.notifications.isEmpty {
                    Text("You're all caught up.").foregroundStyle(JpTheme.muted)
                } else {
                    ForEach(viewModel.notifications) { item in
                        Button {
                            viewModel.markRead(item.id)
                            if let job = item.matchedJobs.first { onSelectJob(job) }
                        } label: {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(item.title).font(.system(size: 14, weight: .semibold)).foregroundStyle(JpTheme.ink)
                                Text("\(item.company) · \(item.platform) · \(item.whenLabel)").font(.system(size: 12)).foregroundStyle(JpTheme.muted)
                                Text(item.reason).font(.system(size: 11.5)).foregroundStyle(JpTheme.faint)
                            }
                        }
                        if item.matchedJobs.count > 1 {
                            ForEach(item.matchedJobs) { job in
                                Button {
                                    viewModel.markRead(item.id)
                                    onSelectJob(job)
                                } label: {
                                    Text("↳ \(job.title) · \(job.company)")
                                        .font(.system(size: 12))
                                        .foregroundStyle(JpTheme.ink)
                                        .lineLimit(2)
                                        .frame(maxWidth: .infinity, alignment: .leading)
                                }
                            }
                        }
                        .swipeActions(edge: .trailing) {
                            Button(role: .destructive) { viewModel.dismissNotif(item.id) } label: {
                                Label("Dismiss", systemImage: "xmark")
                            }
                        }
                    }
                }
            }
            .navigationTitle("Notifications")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    if !viewModel.notifications.isEmpty {
                        Button("Mark all read") { viewModel.markAllRead() }
                    }
                }
                ToolbarItem(placement: .topBarTrailing) { Button("Done") { dismiss() } }
            }
        }
    }
}

private struct AlertEditorSheet: View {
    let editing: AlertItem?
    let onSave: (String, String, String, String, Int, String, String, Bool) -> Void

    @State private var keyword = ""
    @State private var category = "All"
    @State private var platform = "All Platforms"
    @State private var jobType = "All types"
    @State private var minSalaryText = ""
    @State private var frequency = "Instant"
    @State private var mode = "per_posting"
    @State private var emailEnabled = true
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                TextField("Keyword (e.g. React, Support)", text: $keyword)
                TextField("Min salary (USD/yr, optional)", text: $minSalaryText)
                    .keyboardType(.numberPad)
                Picker("Category", selection: $category) {
                    ForEach(JobPulseCatalog.categories, id: \.self) { Text($0).tag($0) }
                }
                Picker("Source", selection: $platform) {
                    ForEach(["All Platforms"] + JobPulseCatalog.platforms, id: \.self) { Text($0).tag($0) }
                }
                Picker("Job type", selection: $jobType) {
                    ForEach(JobPulseCatalog.types, id: \.self) { Text($0).tag($0) }
                }
                Picker("Frequency", selection: $frequency) {
                    Text("Instant").tag("Instant")
                    Text("Daily").tag("Daily")
                    Text("Weekly").tag("Weekly")
                }
                Picker("Delivery", selection: $mode) {
                    Text("Each posting").tag("per_posting")
                    Text("Digest").tag("digest")
                }
                Toggle("Include in email alerts", isOn: $emailEnabled)
                    .tint(JpTheme.ink)
            }
            .navigationTitle(editing == nil ? "New alert" : "Edit alert")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .topBarTrailing) {
                    Button(editing == nil ? "Save" : "Update") {
                        onSave(keyword, category, platform, jobType, Int(minSalaryText) ?? 0, frequency, mode, emailEnabled)
                        dismiss()
                    }
                }
            }
            .onAppear {
                guard let editing else { return }
                keyword = editing.keyword
                category = editing.category
                platform = editing.platform
                jobType = editing.jobType
                minSalaryText = editing.minSalary > 0 ? "\(editing.minSalary)" : ""
                frequency = editing.frequency
                mode = editing.deliveryMode
                emailEnabled = editing.emailEnabled
            }
        }
    }
}

private struct EmailPreviewSheet: View {
    @ObservedObject var viewModel: JobPulseViewModel
    let preview: EmailPreviewResponse
    @State private var recipient = ""
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            VStack(spacing: 12) {
                HTMLPreviewWebView(html: preview.html)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .jpCard()
                    .padding(.horizontal, 16)
                VStack(spacing: 10) {
                    TextField("Recipient email", text: $recipient)
                        .textInputAutocapitalization(.never)
                        .keyboardType(.emailAddress)
                        .textFieldStyle(.roundedBorder)
                    Button {
                        Task { await viewModel.sendPreviewEmail(to: recipient) }
                    } label: {
                        Text(viewModel.emailBusy ? "Sending..." : "Send email")
                            .font(.system(size: 14, weight: .medium))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 12)
                            .background(preview.emailConfigured ? JpTheme.ink : JpTheme.line)
                            .foregroundStyle(.white)
                            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                    }
                    .disabled(!preview.emailConfigured || viewModel.emailBusy)
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 16)
            }
            .background(JpTheme.bg)
            .navigationTitle("Email preview")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) { Button("Close") { dismiss() } }
            }
            .onAppear { recipient = viewModel.accountEmail }
        }
    }
}

private struct HTMLPreviewWebView: UIViewRepresentable {
    let html: String
    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.defaultWebpagePreferences.allowsContentJavaScript = false
        let webView = WKWebView(frame: .zero, configuration: config)
        webView.loadHTMLString(html, baseURL: nil)
        return webView
    }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}
