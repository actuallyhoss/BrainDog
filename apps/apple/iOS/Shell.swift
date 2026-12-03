import BrainDogKit
import QuickLook
import SafariServices
import SwiftUI

/// The tab bar (plan 3.3, Tabs; the rewrite of 2 Dec): the web's four as it orders them (`places`, "his five win"),
/// Today, Work, Agents and Pages, then More, each the web's own screen. Work wears the web's count in the red and Agents
/// who is at work in the green, as the web's own tab bar draws them. The Liquid Glass bar is the only glass in the app.
/// The line over it holds Tell, for anybody who may add, and at its end Search or go to: the web's round search beside
/// its bar. Not a tab: iOS holds five, and a sixth folded More and Search into a More of its own.
struct Shell: View {
    @State private var app = AppModel.shared

    var body: some View {
        TabView(selection: $app.selected) {
            ForEach(app.places) { place in
                Tab(value: place.href) {
                    if let stack = app.stack(place.href) { StackView(stack: stack) }
                } label: {
                    Label { Text(place.label) } icon: { Glyph.named(place.icon).tabImage }
                }
                .badge(app.worn(place).count)
            }
        }
        /* AT THE PAGE'S TOP THE BAR STAYS WHOLE: a pull's bounce back counted as scrolling down, and left it shrunk with
           nothing above it to read. Past the top it steps aside as usual. */
        .tabBarMinimizeBehavior(app.current?.top?.restsAtTop == true ? .never : .onScrollDown)
        .modifier(TellAccessory(tells: app.canTell, stepsAside: app.current?.top?.modal == true, open: { app.openTell() }, search: { app.openSearch() }))
        .background(BadgeTones(live: app.places.filter { app.worn($0).live && app.worn($0).count > 0 }.map(\.label)))
        .sensoryFeedback(.selection, trigger: app.selected)
        .sheet(isPresented: $app.tellOpen) {
            TellSheet(model: app.tell)
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
                /* WORDS ARE READ ON A SOLID GROUND (ops rule 1): the glass sheet let Today's red press show through them. */
                .presentationBackground(Palette.tile)
        }
        .sheet(item: $app.agentTell) { telling in
            AgentTellView(model: telling.model, done: { app.agentTell = nil })
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
                .presentationBackground(Palette.tile)
        }
        .sheet(isPresented: $app.searchOpen) {
            SearchTab()
                .presentationDetents([.large])
                .presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $app.accountOpen) {
            AccountSheet()
        }
        .sheet(item: $app.sharing) { sharing in
            ShareSheet(items: sharing.items).presentationDetents([.medium, .large]).ignoresSafeArea()
        }
        /* AN ATTACHED PDF OPENED FULL SCREEN from its viewer (`WebScreen.onPreview`): every page, with Share and Markup. */
        .quickLookPreview($app.previewing)
        .fullScreenCover(item: $app.outside) { outside in
            Browser(url: outside.url).ignoresSafeArea()
        }
        #if DEBUG
        .fullScreenCover(item: $app.gallery) { GalleryView(gallery: $0) }
        #endif
        .task {
            await app.load()
            QuickActions.runLaunched()
        }
        /* HANDOFF: the page in front, made current whenever the tab, the stack or the page's name changes (M5). */
        .onChange(of: handoffKey, initial: true) { _, _ in
            let front = app.inFront
            Handoff.advertise(path: front.flatMap { $0.path.hasPrefix("/") ? $0.path : nil }, title: front?.title)
        }
    }

    private var handoffKey: String {
        "\(app.selected)|\(app.current?.path.count ?? 0)|\(app.current?.top?.title ?? "")"
    }
}

/// Tell in the tab bar's accessory, only for somebody who may add: for anybody else the control is absent, not disabled.
struct TellAccessory: ViewModifier {
    /// He may add: the line is Tell, with Search at its end. Otherwise the line is Search.
    let tells: Bool
    /// A sheet of the page's own is open, and the bar and this line go with it (`isEnabled`, iOS 26.1).
    var stepsAside = false
    let open: () -> Void
    let search: () -> Void

    func body(content: Content) -> some View {
        if #available(iOS 26.1, *) {
            content.tabViewBottomAccessory(isEnabled: !stepsAside) { TellLine(tells: tells, open: open, search: search) }
        } else {
            content.tabViewBottomAccessory { TellLine(tells: tells, open: open, search: search) }
        }
    }
}

/// The accessory's one line: "Tell BrainDog…", a press that opens the Tell sheet, and the search at its end.
struct TellLine: View {
    let tells: Bool
    let open: () -> Void
    let search: () -> Void

    var body: some View {
        HStack(spacing: 0) {
            if tells {
                press(Words.tellLine, glyph: .plus, action: open)
                Button {
                    Haptic.press.play()
                    search()
                } label: {
                    Glyph.search.image.resizable().frame(width: 20, height: 20)
                        .frame(width: Space.tap)
                        .padding(.trailing, Space.s2)
                        .frame(maxHeight: .infinity)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(Words.searchPrompt)
            } else {
                press(Words.searchPrompt, glyph: .search, action: search)
            }
        }
        .foregroundStyle(Palette.ink2)
    }

    private func press(_ words: String, glyph: Glyph, action: @escaping () -> Void) -> some View {
        Button {
            Haptic.press.play()
            action()
        } label: {
            HStack(spacing: Space.s2) {
                glyph.image.resizable().frame(width: 18, height: 18).accessibilityHidden(true)
                Text(words).font(Typeface.control)
                Spacer(minLength: 0)
            }
            .padding(.leading, Space.s4)
            .frame(maxHeight: .infinity)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(words)
    }
}

/// One tab's stack: its root, the web's screen at the tab's address, then a web view per pushed screen.
struct StackView: View {
    @Bindable var stack: Stack

    var body: some View {
        NavigationStack(path: $stack.path) {
            rootView
                .navigationDestination(for: Screen.self) { screen in
                    switch screen {
                    case .web(let pushed): WebPage(screen: pushed.screen, root: false, stack: stack)
                    case .settings: SettingsRoot(stack: stack)
                    }
                }
        }
    }

    @ViewBuilder private var rootView: some View {
        if let root = stack.root { WebPage(screen: root, root: true, stack: stack) }
    }
}

/// A web screen in a stack, under the native bar with the page's own name, offline said in place of the page.
struct WebPage: View {
    let screen: WebScreen
    let root: Bool
    let stack: Stack

    var body: some View {
        /* THE PAGE RUNS UNDER THE BARS, top and foot, as a native list does, and the web view's own insets keep its words
           clear of them: no band of flat board above the page, no hard line where a scrolled card is cut off, and the
           glass has something to float over. */
        WebView(screen)
            .ignoresSafeArea(.container, edges: [.top, .bottom])
            .background(ScrollEdge(scroll: screen.webView.scrollView))
            .toolbarVisibility(screen.modal ? .hidden : .automatic, for: .tabBar)
            .overlay {
                if screen.offline { Offline { screen.reload() } }
            }
            .navigationTitle(screen.title ?? (root ? stack.place.label : ""))
            .modifier(ScreenBar(root: root, title: screen.title ?? (root ? stack.place.label : "")))
            .toolbar {
                /* THE PAGE'S OWN BUTTONS ARE THE BAR'S (`head-actions.ts`): they stood in a row of their own under it. */
                if root {
                    RootTools(stack: stack, screen: screen)
                } else if !screen.actions.isEmpty {
                    PageActions(screen: screen)
                }
            }
    }
}

/// A screen's bar, as the web's phone bar draws it (plan 3.3): the page's name on the leading side at 22/600, and on a
/// pushed screen the way back before it, with no glass round the back. The system's own back wears a glass circle on
/// iOS 26 and drops the name to a second row, and an inline-large name collapses to the centre as the page scrolls, so
/// both are drawn here and the system's title is left empty. The edge swipe back is kept (`SwipeBack`).
struct ScreenBar: ViewModifier {
    let root: Bool
    let title: String
    @Environment(\.dismiss) private var dismiss

    func body(content: Content) -> some View {
        let bar = content
            .toolbarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    HStack(spacing: Space.s1) {
                        if !root {
                            Button {
                                dismiss()
                            } label: {
                                Glyph.back.image.resizable().frame(width: 22, height: 22).foregroundStyle(Palette.ink2)
                                    .frame(width: Space.tap, height: Space.tap)
                                    .contentShape(Rectangle())
                            }
                            .accessibilityLabel(Words.back)
                        }
                        Text(title)
                            .font(Typeface.figure)
                            .tracking(Typeface.tight(22))
                            .foregroundStyle(Palette.ink)
                            .lineLimit(1)
                            .truncationMode(.tail)
                            .frame(maxWidth: root ? 230 : 250, alignment: .leading)
                            .fixedSize(horizontal: true, vertical: false)
                            .padding(.leading, root ? Space.s1 : 0)
                            .accessibilityAddTraits(.isHeader)
                    }
                    .id(title)
                }
                .sharedBackgroundVisibility(.hidden)
                ToolbarItem(placement: .principal) { Color.clear.frame(width: 1, height: 1).accessibilityHidden(true) }
            }
        if root {
            bar
        } else {
            bar.navigationBarBackButtonHidden(true).background(SwipeBack())
        }
    }
}

/// Tells the bars which scroll view is the page's: a web view's is two levels in, so the bar's soft edge (the fade under
/// the name) and the tab bar's shrink as you scroll would otherwise never hear it.
struct ScrollEdge: UIViewControllerRepresentable {
    let scroll: UIScrollView

    func makeUIViewController(context: Context) -> Finder { Finder(scroll: scroll) }
    func updateUIViewController(_ controller: Finder, context: Context) {}

    final class Finder: UIViewController {
        let scroll: UIScrollView
        init(scroll: UIScrollView) {
            self.scroll = scroll
            super.init(nibName: nil, bundle: nil)
        }
        @available(*, unavailable) required init?(coder: NSCoder) { nil }

        override func viewWillAppear(_ animated: Bool) {
            super.viewWillAppear(animated)
            /* THE SOFT EDGE, the same as a native list's: the hard one draws a line under the bar. */
            scroll.topEdgeEffect.style = .soft
            scroll.bottomEdgeEffect.style = .soft
            var at: UIViewController? = parent
            while let controller = at {
                controller.setContentScrollView(scroll, for: .top)
                controller.setContentScrollView(scroll, for: .bottom)
                if controller is UINavigationController || controller.parent is UINavigationController { break }
                at = controller.parent
            }
        }
    }
}

/// The system's edge swipe back, kept on a screen whose back button is the app's own: UIKit turns it off when the back
/// button is hidden, and this hands it a delegate that allows it whenever there is a screen to go back to.
struct SwipeBack: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> Finder { Finder() }
    func updateUIViewController(_ controller: Finder, context: Context) {}

    final class Finder: UIViewController, UIGestureRecognizerDelegate {
        override func didMove(toParent parent: UIViewController?) {
            super.didMove(toParent: parent)
            navigationController?.interactivePopGestureRecognizer?.delegate = self
            navigationController?.interactivePopGestureRecognizer?.isEnabled = true
        }

        override func viewDidAppear(_ animated: Bool) {
            super.viewDidAppear(animated)
            navigationController?.interactivePopGestureRecognizer?.delegate = self
            navigationController?.interactivePopGestureRecognizer?.isEnabled = true
        }

        func gestureRecognizerShouldBegin(_ gesture: UIGestureRecognizer) -> Bool {
            (navigationController?.viewControllers.count ?? 0) > 1
        }

        func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool {
            false
        }
    }
}

/// A root's bar: the page's own buttons, then the face (the Account sheet) in a glass circle of its own. NO BELL: Activity
/// is on More, as the design draws the phone.
struct RootTools: ToolbarContent {
    let stack: Stack
    /// The root's web screen, whose own buttons go before the face.
    var screen: WebScreen? = nil
    @State private var app = AppModel.shared

    var body: some ToolbarContent {
        if let screen, !screen.actions.isEmpty {
            PageActions(screen: screen)
            /* TWO CIRCLES, as the ops page draws them: one glass capsule held them with air only on one side. */
            ToolbarSpacer(.fixed, placement: .topBarTrailing)
        }
        ToolbarItem(placement: .topBarTrailing) {
            Button {
                app.accountOpen = true
            } label: {
                Face(app.boot?.me?.name ?? app.boot?.record?.name ?? "B", side: 30, picture: app.boot?.me?.picture)
            }
            .accessibilityLabel(Words.account)
        }
    }
}

/// A page that could not be reached and was not kept: said, with Try again, never an error page.
struct Offline: View {
    let retry: () -> Void

    var body: some View {
        VStack {
            EmptyState(.alert, title: Words.offlineTitle, line: Words.offlinePage) {
                Button(Words.tryAgain) {
                    Haptic.press.play()
                    retry()
                }
                .buttonStyle(BDButtonStyle(.quiet, onTile: true, full: false))
            }
            .padding(Space.s4)
            .card()
            .padding(Space.gutter)
            Spacer()
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Ground())
    }
}

/// The system share sheet, for a link the page shares or a file it handed over.
struct ShareSheet: UIViewControllerRepresentable {
    let items: [Any]
    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }
    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}

/// An address outside BrainDog, in the in-app browser (plan 3.2), with the app's ink for its controls.
struct Browser: UIViewControllerRepresentable {
    let url: URL
    func makeUIViewController(context: Context) -> SFSafariViewController {
        let safari = SFSafariViewController(url: url)
        safari.preferredControlTintColor = PlatformPalette.ink
        safari.preferredBarTintColor = PlatformPalette.nav
        safari.dismissButtonStyle = .close
        return safari
    }
    func updateUIViewController(_ controller: SFSafariViewController, context: Context) {}
}

/// The page's own buttons in the bar: the primary one (add) in red on its own, the rest together in one glass capsule,
/// each pressed in the page as if it had been pressed there (`WebScreen.press`).
struct PageActions: ToolbarContent {
    let screen: WebScreen

    private var primary: WebScreen.PageAction? { screen.actions.first { $0.primary == true } }
    private var rest: [WebScreen.PageAction] { screen.actions.filter { $0.primary != true } }

    var body: some ToolbarContent {
        if !rest.isEmpty {
            ToolbarItemGroup(placement: .topBarTrailing) {
                ForEach(rest) { action in
                    Button {
                        Haptic.press.play()
                        screen.press(action)
                    } label: {
                        PageActionLabel(action: action).foregroundStyle(Palette.ink2)
                    }
                    .accessibilityLabel(action.label)
                }
            }
        }
        if let primary {
            if !rest.isEmpty { ToolbarSpacer(.fixed, placement: .topBarTrailing) }
            ToolbarItem(placement: .topBarTrailing) {
                Button {
                    Haptic.press.play()
                    screen.press(primary)
                } label: {
                    PageActionLabel(action: primary).foregroundStyle(Palette.onRed)
                }
                .buttonStyle(.glassProminent)
                .tint(Palette.red)
                .accessibilityLabel(primary.label)
            }
        }
    }
}

/// An action's glyph, the web's own by name, or its word where it has none.
struct PageActionLabel: View {
    let action: WebScreen.PageAction

    var body: some View {
        if let icon = action.icon, !icon.isEmpty {
            Glyph.named(icon).image.resizable().frame(width: 22, height: 22)
        } else {
            Text(action.label).font(Typeface.control).lineLimit(1)
        }
    }
}

/// The tab bar's badges in the web's colours (`TabBar.svelte`): the red fill for what needs you, the green for who is at
/// work, named by the tabs that wear the green. SwiftUI's `badge` has no colour of its own, so the bar's items are told.
struct BadgeTones: UIViewControllerRepresentable {
    let live: [String]

    func makeUIViewController(context: Context) -> Finder { Finder() }
    func updateUIViewController(_ finder: Finder, context: Context) {
        finder.live = live
        finder.dress()
    }

    final class Finder: UIViewController {
        var live: [String] = []

        override func viewDidAppear(_ animated: Bool) {
            super.viewDidAppear(animated)
            dress()
        }

        /// Every item's badge, after SwiftUI has set its number this turn.
        func dress() {
            DispatchQueue.main.async { [weak self] in
                guard let self, let bar = self.tabBar() else { return }
                for item in bar.items ?? [] {
                    let green = self.live.contains(item.title ?? "")
                    item.badgeColor = green ? PlatformPalette.good : PlatformPalette.redFill
                    item.setBadgeTextAttributes([.foregroundColor: green ? PlatformPalette.tile : PlatformPalette.onRed], for: .normal)
                }
            }
        }

        /// The tab bar this view stands in: SwiftUI's own controller, found up the chain or among the window's.
        private func tabBar() -> UITabBar? {
            var at: UIViewController? = self
            while let controller = at {
                if let tabs = controller as? UITabBarController { return tabs.tabBar }
                if let tabs = controller.tabBarController { return tabs.tabBar }
                at = controller.parent
            }
            func find(_ controller: UIViewController?) -> UITabBarController? {
                guard let controller else { return nil }
                if let tabs = controller as? UITabBarController { return tabs }
                for child in controller.children { if let tabs = find(child) { return tabs } }
                return find(controller.presentedViewController)
            }
            return find(view.window?.rootViewController)?.tabBar
        }
    }
}
