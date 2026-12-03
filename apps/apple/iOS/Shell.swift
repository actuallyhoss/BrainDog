import BrainDogKit
import QuickLook
import SafariServices
import SwiftUI
import UIKit

/// The tab bar (plan 3.3, Tabs; the rewrite of 2 Dec): the web's four as it orders them (`places`, "his five win"),
/// Today, Work, Agents and Pages, then More, each the web's own screen. Work wears the web's count in the red and Agents
/// who is at work in the green, as the web's own tab bar draws them. The Liquid Glass bar is the only glass in the app.
/// The line over it holds Tell, for anybody who may add, and at its end Search or go to: the web's round search beside
/// its bar. Not a tab: iOS holds five, and a sixth folded More and Search into a More of its own.
struct Shell: View {
    @State private var app = AppModel.shared
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        TabView(selection: $app.selected) {
            ForEach(app.places.filter { $0.pin != true }) { place in tab(place) }
            /* ON AN IPAD, HIS PINNED PROJECTS UNDER THE PLACES, as the web's sidebar draws them; in the sidebar only, never
               in the bar it folds to. */
            if AppModel.wide, app.places.contains(where: { $0.pin == true }) {
                TabSection(Words.pinned) {
                    ForEach(app.places.filter { $0.pin == true }) { place in tab(place) }
                }
                .defaultVisibility(.hidden, for: .tabBar)
            }
        }
        .modifier(SideOnPad())
        /* AT THE PAGE'S TOP THE BAR STAYS WHOLE: a pull's bounce back counted as scrolling down, and left it shrunk with
           nothing above it to read. Past the top it steps aside as usual. */
        .tabBarMinimizeBehavior(app.current?.top?.restsAtTop == true ? .never : .onScrollDown)
        .modifier(TellAccessory(tells: app.canTell, stepsAside: app.current?.top?.modal == true, open: { app.openTell() }, search: { app.openSearch() }))
        .background(BadgeTones(
            live: app.places.filter { app.worn($0).live && app.worn($0).count > 0 }.map(\.label),
            counts: Dictionary(app.places.map { ($0.label, app.worn($0).count) }, uniquingKeysWith: { first, _ in first })
        ))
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

    /// One place as a tab: its stack, its name and glyph, and what it wears.
    private func tab(_ place: Place) -> some TabContent<String> {
        Tab(value: place.href) {
            if let stack = app.stack(place.href) {
                StackView(stack: stack)
                    /* THE PAGE KEEPS THE APP'S INK, whatever the iPad's sidebar is tinted (`SideOnPad`). */
                    .tint(Palette.ink)
                    /* BESIDE THE IPAD'S SIDEBAR, as the web's page is beside its own, never under it: UIKit lays the
                       sidebar over the page (the TabView takes no other layout), and its glass showed the page's colours
                       through its ground and hid the page's left edge. Under it now is the plain board. */
                    .padding(.leading, app.sideWidth)
                    .background {
                        if AppModel.wide {
                            Palette.board.ignoresSafeArea()
                            SideWatch { shown, width in
                                if app.sideShown != shown { app.sideShown = shown }
                                if app.sideWidth != width { app.sideWidth = width }
                            }
                        }
                    }
            }
        } label: {
            Label { Text(place.label) } icon: {
                /* A PIN WEARS ITS PROJECT'S MARK in its own colours, as the web's sidebar draws it. */
                if place.pin == true {
                    Image(uiImage: ProjectMark.image(glyph: place.glyph, letter: place.letter ?? place.label, slot: place.slot, dark: scheme == .dark))
                        .renderingMode(.original)
                } else {
                    Glyph.named(place.icon).tabImage
                }
            }
        }
        /* WHILE THE IPAD'S SIDEBAR IS OUT ITS ROWS WEAR THE COUNT (`SideCounts`): UIKit writes a tab's own badge there
           plain grey beside it. */
        .badge(app.sideShown ? 0 : app.worn(place).count)
    }
}

/// On an iPad the tabs are a sidebar: every place in the web's order and his pins under them. Tell and Search
/// stay on the line at the page's foot, as on the phone, so they are there with the sidebar folded too.
struct SideOnPad: ViewModifier {
    @Environment(\.colorScheme) private var scheme

    func body(content: Content) -> some View {
        if AppModel.wide {
            content
                .tabViewStyle(.sidebarAdaptable)
                /* OPEN AS THE WEB'S SIDEBAR IS, beside the page; folded to the bar at the top by his own press. */
                .defaultAdaptableTabBarPlacement(Self.folded ? .tabBar : .sidebar)
                /* THE SIDEBAR DRAWS THE PLACE IN FRONT WHITE ON THE TINT, and the bar draws it in the tint. The ink does
                   both in light; in dark it is near white, and the place's name went white on white in the sidebar. So
                   while the sidebar is out in dark, the grey that holds white words and still shows the glyphs beside them. */
                .tint(scheme == .dark && AppModel.shared.sideShown ? Palette.switchOff : Palette.ink)
        } else {
            content
        }
    }

    #if DEBUG
    /// A launch press that starts `go:bar` opens with the tabs folded to the bar, for the walk's shot of it.
    static var folded: Bool { UserDefaults.standard.string(forKey: "braindogPress")?.hasPrefix("go:bar") == true }
    #else
    static let folded = false
    #endif
}

/// Whether the iPad's sidebar is out, and how much of the page it covers while it is, read off UIKit's own controller
/// (`UITabBarController.sidebar`), as the TabView gives no binding for it: watched, and read again whenever the page's size
/// or insets move.
struct SideWatch: UIViewRepresentable {
    let shown: (Bool, CGFloat) -> Void

    func makeUIView(context: Context) -> Watch { Watch(shown: shown) }
    func updateUIView(_ view: Watch, context: Context) { view.shown = shown }

    final class Watch: UIView {
        var shown: (Bool, CGFloat) -> Void
        private var watching: NSKeyValueObservation?

        init(shown: @escaping (Bool, CGFloat) -> Void) {
            self.shown = shown
            super.init(frame: .zero)
            isUserInteractionEnabled = false
        }

        required init?(coder: NSCoder) { nil }

        private var controller: UITabBarController? {
            var at: UIResponder? = self
            while let here = at, !(here is UITabBarController) { at = here.next }
            return at as? UITabBarController
        }

        override func didMoveToWindow() {
            super.didMoveToWindow()
            watching = window == nil ? nil : controller?.sidebar.observe(\.isHidden, options: [.initial, .new]) { [weak self] _, _ in self?.read() }
        }

        override func layoutSubviews() {
            super.layoutSubviews()
            read()
        }

        override func safeAreaInsetsDidChange() {
            super.safeAreaInsetsDidChange()
            read()
        }

        private func read() {
            guard let tabs = controller else { return }
            let out = !tabs.sidebar.isHidden
            /* HOW MUCH OF THE PAGE IT COVERS, not its width: laid beside the page, it would cover none. */
            if out, let list = Self.sideList(in: tabs), let page = tabs.selectedViewController?.view {
                let covered = list.convert(list.bounds, to: nil).intersection(page.convert(page.bounds, to: nil)).width
                if covered > 0 { kept = covered }
            }
            shown(out, out ? kept : 0)
        }

        /// What the sidebar covered when last measured out: told again as it slides back, before it has moved.
        private var kept: CGFloat = 0

        /// The sidebar's own list: the one collection view the controller holds outside its tabs' screens, the height
        /// of the window. UIKit names no width for its sidebar.
        private static func sideList(in tabs: UITabBarController) -> UICollectionView? {
            let screens = Set(([tabs.selectedViewController] + (tabs.viewControllers ?? [])).compactMap { $0?.viewIfLoaded }.map(ObjectIdentifier.init))
            let tall = tabs.view.bounds.height / 2
            func find(_ view: UIView) -> UICollectionView? {
                if screens.contains(ObjectIdentifier(view)) { return nil }
                if let list = view as? UICollectionView, list.bounds.height > tall { return list }
                for sub in view.subviews { if let list = find(sub) { return list } }
                return nil
            }
            return find(tabs.view)
        }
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
/// work, named by the tabs that wear the green. SwiftUI's `badge` has no colour of its own, so the bar's items are told,
/// and on an iPad the sidebar's rows wear each place's count (`counts`, by name) in the same colours (`SideCounts`).
struct BadgeTones: UIViewControllerRepresentable {
    let live: [String]
    var counts: [String: Int] = [:]

    func makeUIViewController(context: Context) -> Finder { Finder() }
    func updateUIViewController(_ finder: Finder, context: Context) {
        finder.live = live
        finder.counts = counts
        finder.dress()
    }

    final class Finder: UIViewController {
        var live: [String] = []
        var counts: [String: Int] = [:]
        /// Held here: the sidebar keeps its delegate weakly.
        private var standIn: SideCounts?

        override func viewDidAppear(_ animated: Bool) {
            super.viewDidAppear(animated)
            dress()
        }

        /// Every item's badge, after SwiftUI has set its number this turn.
        func dress() {
            DispatchQueue.main.async { [weak self] in
                guard let self, let tabs = self.controller() else { return }
                for item in tabs.tabBar.items ?? [] {
                    let green = self.live.contains(item.title ?? "")
                    item.badgeColor = green ? PlatformPalette.good : PlatformPalette.redFill
                    item.setBadgeTextAttributes([.foregroundColor: green ? PlatformPalette.tile : PlatformPalette.onRed], for: .normal)
                }
                if AppModel.wide { self.dressSide(tabs) }
            }
        }

        /// The sidebar's rows, told again whenever a count or who wears the green moves.
        private func dressSide(_ tabs: UITabBarController) {
            let sidebar = tabs.sidebar
            let rows: SideCounts
            if let standing = sidebar.delegate as? SideCounts {
                rows = standing
            } else {
                rows = SideCounts(standingFor: sidebar.delegate)
                standIn = rows
                sidebar.delegate = rows
            }
            guard rows.live != live || rows.counts != counts || rows.told == false else { return }
            rows.live = live
            rows.counts = counts
            rows.told = true
            for tab in tabs.tabs where !(tab is UITabGroup) { sidebar.reconfigureItem(for: tab) }
        }

        /// The tab bar controller this view stands in: SwiftUI's own, found up the chain or among the window's.
        private func controller() -> UITabBarController? {
            var at: UIViewController? = self
            while let controller = at {
                if let tabs = controller as? UITabBarController { return tabs }
                if let tabs = controller.tabBarController { return tabs }
                at = controller.parent
            }
            func find(_ controller: UIViewController?) -> UITabBarController? {
                guard let controller else { return nil }
                if let tabs = controller as? UITabBarController { return tabs }
                for child in controller.children { if let tabs = find(child) { return tabs } }
                return find(controller.presentedViewController)
            }
            return find(view.window?.rootViewController)
        }
    }
}

/// THE IPAD SIDEBAR'S COUNTS AS THE BAR WEARS THEM: Work's in the red, Agents' in the green (`BadgeTones`). The sidebar
/// writes a tab's badge as plain grey words at the row's end and gives no colour for it, so while it is out the tabs wear
/// none (`Shell.tab`) and each row wears its place's count as a badge of its own. Its delegate may dress each row
/// (`itemForRequest`, `updateItem`), but the delegate is SwiftUI's own and leaves those calls out. So this stands in front
/// of it: it answers those two and hands every other call the sidebar makes on to SwiftUI's, untouched.
final class SideCounts: NSObject, UITabBarController.Sidebar.Delegate {
    /// SwiftUI's delegate, which every call but these two goes on to.
    nonisolated(unsafe) private weak var standing: (any UITabBarController.Sidebar.Delegate)?
    /// The names of the tabs that wear the green.
    var live: [String] = []
    /// Each place's count, by its name.
    var counts: [String: Int] = [:]
    /// The rows have been told once since this stood in.
    var told = false

    init(standingFor standing: (any UITabBarController.Sidebar.Delegate)?) {
        self.standing = standing
        super.init()
    }

    nonisolated override func responds(to selector: Selector!) -> Bool {
        super.responds(to: selector) || standing?.responds(to: selector) == true
    }

    nonisolated override func forwardingTarget(for selector: Selector!) -> Any? {
        standing?.responds(to: selector) == true ? standing : super.forwardingTarget(for: selector)
    }

    func tabBarController(_ tabBarController: UITabBarController, sidebar: UITabBarController.Sidebar, itemFor request: UITabSidebarItem.Request) -> UITabSidebarItem {
        let item = UITabSidebarItem(request: request)
        dress(item)
        return item
    }

    func tabBarController(_ tabBarController: UITabBarController, sidebar: UITabBarController.Sidebar, update item: UITabSidebarItem) {
        dress(item)
    }

    /// A row's count as a badge in its colour, where it has one; the one it wore taken off.
    private func dress(_ item: UITabSidebarItem) {
        guard case .tab(let tab) = item.content else { return }
        let others = item.accessories.filter { if case .customView = $0.accessoryType { false } else { true } }
        guard let count = counts[tab.title], count > 0 else {
            if others.count != item.accessories.count { item.accessories = others }
            return
        }
        let badge = Self.badge(count.formatted(), green: live.contains(tab.title))
        item.accessories = others + [.customView(configuration: .init(customView: badge, placement: .trailing()))]
    }

    /// The web's sidebar badge (`.s-badge`): the number at 11 and 600 on a pill 18 high, five either side.
    private static func badge(_ count: String, green: Bool) -> UIView {
        let label = UILabel()
        label.text = count
        label.font = UIFontMetrics(forTextStyle: .caption2).scaledFont(for: .monospacedDigitSystemFont(ofSize: 11, weight: .semibold))
        label.textColor = green ? PlatformPalette.tile : PlatformPalette.onRed
        label.textAlignment = .center
        label.translatesAutoresizingMaskIntoConstraints = false
        let pill = UIView()
        pill.backgroundColor = green ? PlatformPalette.good : PlatformPalette.redFill
        pill.layer.cornerCurve = .continuous
        pill.addSubview(label)
        let height = max(18, label.font.lineHeight + 4)
        pill.layer.cornerRadius = height / 2
        NSLayoutConstraint.activate([
            label.leadingAnchor.constraint(equalTo: pill.leadingAnchor, constant: 5),
            label.trailingAnchor.constraint(equalTo: pill.trailingAnchor, constant: -5),
            label.centerYAnchor.constraint(equalTo: pill.centerYAnchor),
            pill.heightAnchor.constraint(equalToConstant: height),
            pill.widthAnchor.constraint(greaterThanOrEqualToConstant: height),
        ])
        return pill
    }
}
