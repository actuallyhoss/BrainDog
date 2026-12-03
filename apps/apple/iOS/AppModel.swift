import BrainDogKit
import Observation
import SwiftUI

/// One of the tab bar's places: the web's own (`places`, from `tabsOf`, More last), kept so the next launch draws the same
/// tabs at once. Each is the web's screen at its address; Work and More are Today's address with a word (`Address`).
struct Place: Codable, Hashable, Identifiable {
    let key: String
    let href: String
    let label: String
    let icon: String
    /// The addresses the web lights this tab on (`near`), so an address from outside opens in the tab it belongs to.
    var near: [String]? = nil
    /// What the tab wears, as the web's own tab bar draws it: `needs` is what needs you (the badge), `live` who is at work.
    var tone: String? = nil
    var count: Int? = nil
    var id: String { href }
    /// Its name as the web reads it (`work`, `agents`), whatever its address: the Agents place may be a page of his own.
    var name: String { key.replacingOccurrences(of: "section:", with: "").trimmingCharacters(in: .whitespaces).lowercased() }

    /// One of his pinned projects, under the places in the iPad's sidebar.
    var pin: Bool? = nil
    /// A pin's mark, as the web's sidebar draws it (`ProjectPic`): the glyph its mark names, the letter it wears where
    /// the app holds no such glyph, and its colour slot.
    var glyph: String? = nil
    var letter: String? = nil
    var slot: String? = nil

    /// What the tab bar draws of it: a change here waits for the next launch (`settlePlaces`); one in what it wears does not.
    var look: [String] { [key, href, label, icon] }

    static let today = Place(key: "today", href: "/", label: Words.today, icon: "today")
    static let more = Place(key: "menu", href: Address.more, label: Words.more, icon: "more")
    /// What an older app kept as a tab of its own, which is Work's now.
    static func retired(_ place: Place) -> Bool { place.key == "decide" || place.href == "/decide" }

    /// The web's places as the tab bar takes them: Today first, at most four more of the web's own, then More, which
    /// the web names or the app adds (an older web sent none).
    static func tabs(_ all: [Place]) -> [Place]? {
        let own = all.filter { !retired($0) && !$0.href.isEmpty }
        let four = Array(own.filter { $0.key != more.key }.prefix(4))
        /* A RECORD'S TABS START WITH TODAY: a set without it came from a page outside the record. */
        guard four.first?.href == today.href else { return nil }
        return four + [own.first { $0.key == more.key } ?? more]
    }

    /// The iPad's sidebar: every place the web's sidebar lists, in its order, Today first and no More, since
    /// the sidebar holds what More would; then his pinned projects, each once and none that is a place already.
    static func side(_ all: [Place], pins: [Place]) -> [Place]? {
        var own = all.filter { !retired($0) && !$0.href.isEmpty && $0.key != more.key && $0.pin != true }
        guard !own.isEmpty else { return nil }
        if own.first?.href != today.href { own = [today] + own.filter { $0.href != today.href } }
        var hrefs = Set(own.map(\.href))
        let pinned = pins.filter { !$0.href.isEmpty && hrefs.insert($0.href).inserted }.map { p -> Place in
            var p = p
            p.pin = true
            return p
        }
        return own + pinned
    }

    /// A kept set read back as this device draws it: the iPad's sidebar as it was kept, Today first; the phone's tabs.
    static func shaped(_ kept: [Place]) -> [Place]? {
        AppModel.wide ? (kept.first?.href == today.href ? kept : nil) : tabs(kept)
    }
}

/// What a stack holds above its root: a web screen, or the native Settings root.
enum Screen: Hashable {
    case web(Pushed)
    case settings
}

/// A web screen pushed on a stack, told apart by its own id.
struct Pushed: Hashable {
    let id = UUID()
    let screen: WebScreen
    static func == (a: Pushed, b: Pushed) -> Bool { a.id == b.id }
    func hash(into h: inout Hasher) { h.combine(id) }
}

/// One tab's navigation stack (plan 3.3, Stacks): its root, and a web view per screen above it, from the warm pool.
///
/// THE PREVIOUS SCREEN STAYS LIVE, so the system's swipe back is exact with no history to sync. AT MOST FOUR LIVE: a
/// screen deeper than that is put to sleep with its picture kept, and loads again at its address when it is next on top.
@Observable
final class Stack {
    let place: Place
    /// The root's web screen; nil for the search tab, whose root is native.
    let root: WebScreen?
    var path: [Screen] = [] {
        didSet { rest() }
    }

    init(place: Place, root: WebScreen?) {
        self.place = place
        self.root = root
    }

    static let live = 4

    func push(_ screen: WebScreen) {
        path.append(.web(Pushed(screen: screen)))
    }

    func popToRoot() {
        path.removeAll()
    }

    /// Every web screen on the stack, the root first.
    var screens: [WebScreen] {
        (root.map { [$0] } ?? []) + path.compactMap { if case .web(let p) = $0 { p.screen } else { nil } }
    }

    /// The screen on top, where a pull, a share or a title belongs.
    var top: WebScreen? { screens.last }

    private func rest() {
        let all = screens
        guard all.count > Self.live else { return }
        for screen in all.dropLast(Self.live) { Task { await screen.sleep() } }
    }
}

/// The signed-in app: the tabs and their stacks, Needs you and Tell, the Account sheet, and where an address goes.
@Observable
final class AppModel {
    static let shared = AppModel()
    /// An iPad: the tabs are a sidebar of every place and his pins (`Place.side`).
    static let wide = UIDevice.current.userInterfaceIdiom == .pad
    /// On an iPad, whether the sidebar is out rather than folded to the bar, and how much of the page it covers while it
    /// is (`SideWatch`).
    var sideShown = false
    var sideWidth: CGFloat = 0

    private(set) var places: [Place]
    private(set) var stacks: [String: Stack] = [:]
    var selected: String = Place.today.href

    private(set) var boot: Boot?
    @ObservationIgnored private var bootRaw: JSONValue?
    let tell = TellModel()
    var tellOpen = false
    /// What is typed in Search or go to.
    var searchText = ""
    /// Search or go to, open over the tab in front: the web's round search beside its bar. Not a tab: with the design's
    /// five, a sixth folds two of them into the system's own More.
    var searchOpen = false
    var accountOpen = false
    /// A link or a file the page handed to the share sheet.
    var sharing: Sharing?
    /// A file the page opened to be looked at, in Quick Look.
    var previewing: URL?
    /// An address outside BrainDog, opened in the in-app browser.
    var outside: Outside?
    /// An address that arrived before sign-in finished, opened once it has.
    @ObservationIgnored var waiting: String?
    /// Tell an agent, aimed at a session (Control Center's, `braindog://agent?run=`).
    var agentTell: AgentTelling?
    #if DEBUG
    /// The widgets and the share sheet drawn in the app, for the screenshot walk (`Gallery.swift`).
    var gallery: Gallery?
    #endif

    struct AgentTelling: Identifiable { let id = UUID(); let model: AgentTellModel }
    struct Sharing: Identifiable { let id = UUID(); let items: [Any] }
    struct Outside: Identifiable { let id = UUID(); let url: URL }

    private init() {
        /* THE TABS SETTLE BETWEEN USES (M23): a new set of places the web named while he was here waits for the next cold
           start, or a return after half an hour away, so a tab never moves under his thumb. */
        /* AN OLDER APP KEPT ITS OWN NEEDS YOU AS A TAB, AND NO MORE: read through `Place.tabs`, the kept set is the design's. */
        let next = (UserDefaults.standard.data(forKey: Self.nextPlacesKey)).flatMap { try? JSONDecoder().decode([Place].self, from: $0) }.flatMap(Place.shaped)
        let kept = (UserDefaults.standard.data(forKey: Self.placesKey)).flatMap { try? JSONDecoder().decode([Place].self, from: $0) }.flatMap(Place.shaped)
        places = next ?? kept ?? [Place.today, Place.more]
        if let next {
            if let data = try? JSONEncoder().encode(next) { UserDefaults.standard.set(data, forKey: Self.placesKey) }
            UserDefaults.standard.removeObject(forKey: Self.nextPlacesKey)
        }
        tell.onAsk = { [weak self] q in
            self?.tellOpen = false
            self?.open("/slash?q=\(q.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? "")")
        }
        tell.onChanged = { [weak self] in self?.refreshAll() }
        /* WHAT WAS LAST READ, SO A COLD START OFFLINE STILL KNOWS WHO IS HERE (plan 3.8): the face, the role, the count. */
        if let kept = Kept.load("boot", as: Boot.self) { took(kept) }
        build()
    }

    /// ONE COUNT, THE WEB'S (`setBadge`): what Work says needs you, questions, permissions, what agents asked back and
    /// tasks handed back. Worn by the Work tab and the app icon; kept, so a cold start shows the last number the web said
    /// until it says the next. Nothing native counts on its own, so the number never flips between two.
    var badge = Push.kept {
        didSet {
            guard badge != oldValue, Session.shared.signedIn else { return }
            Push.badge(badge)
            /* THE FIRST TIME SOMETHING WAITS ON HIM, the system's ask, once. */
            if badge > 0 { Task { await considerAskingPush() } }
        }
    }

    /// What a tab wears: Work the web's count, Agents who is at work, as the web's own tab bar draws them.
    func worn(_ place: Place) -> (count: Int, live: Bool) {
        switch place.tone {
        case "needs": (badge, false)
        case "live": (place.count ?? 0, true)
        default: (0, false)
        }
    }

    static let placesKey = "shell.places"
    static let nextPlacesKey = "shell.places.next"
    /// This phone's token from Apple, once given, registered on each BrainDog this session opens.
    @ObservationIgnored private var token: Data?

    // MARK: stacks

    private func build() {
        var next: [String: Stack] = [:]
        for place in places {
            if let kept = stacks[place.href] { next[place.href] = kept; continue }
            let screen = WebScreen(kind: .ios, path: place.href)
            if place.href == Place.today.href {
                screen.cover = Kept.launch
                /* THE PICTURE IS KEPT SOON AFTER THE PAGE HAS DRAWN, not only on the way out, where the snapshot often
                   comes too late: the app is suspended before WebKit answers, and the next launch opens on nothing. */
                screen.onDrawn = { [weak self] in
                    Task { @MainActor in
                        /* THE OTHER TABS LOAD BEHIND TODAY ONCE IT HAS DRAWN, so a first tap on Work is a page that is
                           there, not a cold boot behind a blank board. */
                        self?.warmTabs()
                        try? await Task.sleep(for: .seconds(1.5))
                        await self?.keepLaunchPicture()
                    }
                }
            }
            let stack = Stack(place: place, root: screen)
            bind(screen, in: stack)
            next[place.href] = stack
        }
        stacks = next
        if !places.contains(where: { $0.href == selected }) { selected = places.first?.href ?? Place.today.href }
    }

    func stack(_ href: String) -> Stack? { stacks[href] }
    var current: Stack? { stack(selected) }

    /// Whether he runs this host (`GET /account/ops/me`): Admin is listed in Search, as the web's sidebar lists it.
    private(set) var isOperator = UserDefaults.standard.bool(forKey: AppModel.operatorKey)
    static let operatorKey = "shell.operator"

    @ObservationIgnored private var warming = false

    /// Load every tab's page behind the one in front, one at a time, each once the last has drawn (or two seconds on), so
    /// they never all ask the record at once; and warm the pool for the first link pressed.
    func warmTabs() {
        guard !warming else { return }
        warming = true
        WebPool.shared.prepare()
        Task { @MainActor in
            /* HIS PINS ARE NOT WARMED: a project's page loads when he opens it, so a long list of pins asks nothing. */
            for place in places where place.href != Place.today.href && place.pin != true {
                guard let screen = stacks[place.href]?.root, !screen.ready else { continue }
                await screen.load()
                for _ in 0..<20 where !screen.ready { try? await Task.sleep(for: .milliseconds(100)) }
            }
        }
    }

    /// Back in front: the pages lived, so their kept looks go. NO PAGE IS TOLD TO READ AGAIN: each asks the record's version
    /// as it becomes visible and re-reads quietly only when something moved (`live.svelte.ts`); a forced read made Today
    /// draw itself afresh, a second of the record's time on a lived-in record, on every return.
    func cameForward(after away: TimeInterval) {
        for stack in stacks.values { for screen in stack.screens { screen.forgetLook() } }
    }

    /// The read in the background (`Refresh`): what waits, `boot` and the glance, kept for the badge, the widgets and the
    /// next launch. No page is asked: a web view does not run while the app is away.
    func readAway() async {
        if let (boot, _) = try? await Calls.boot() {
            took(boot)
            Kept.save(boot, as: "boot")
        }
        await GlanceStore.refresh()
    }

    /// Going away: the page in front keeps its look, in case iOS ends it while the app is in the background; and what he
    /// read is kept for New to read.
    func wentAway() async {
        await current?.top?.keepLook()
        await keepSeen()
    }

    /// Which document pages he has read, as the web keeps it in the page (`Seen`), kept for New to read in the widgets.
    func keepSeen() async {
        guard let view = (current?.top ?? stacks[Place.today.href]?.root)?.webView else { return }
        Seen.keep(try? await view.evaluateJavaScript(Seen.script))
    }

    /// Tell an agent, aimed at a session (its handle), or at the first open one.
    func openAgentTell(_ run: String?) {
        guard Session.shared.signedIn else { return }
        tellOpen = false
        agentTell = AgentTelling(model: AgentTellModel(run: run))
    }

    /// Hear what a screen asks of the app.
    func bind(_ screen: WebScreen, in stack: Stack) {
        screen.onAsk = { [weak self, weak stack, weak screen] ask in self?.heard(ask, in: stack, from: screen) }
        screen.onFile = { [weak self] file in self?.sharing = Sharing(items: [file]) }
        screen.onPreview = { [weak self] file in self?.previewing = file }
    }

    private func heard(_ ask: ShellAsk, in stack: Stack?, from screen: WebScreen?) {
        switch ask {
        case .visit(let path, _):
            visit(path, from: stack)
        case .places(let tabs, let all, let pins):
            /* ONLY A TAB'S OWN PAGE NAMES THE TABS: a pushed page that was not there (an old link, a refused one) said "Today"
               alone, and the next launch drew two tabs. */
            if let screen, screen === stack?.root { takePlaces(tabs, all: all, pins: pins) }
        case .share(let url, let title):
            sharing = Sharing(items: title.map { [url, $0] as [Any] } ?? [url])
        case .tell(let prefill):
            openTell(prefill: prefill)
        case .ask(let prefill):
            openTell(prefill: prefill, mode: .ask)
        case .badge(let n):
            /* THE COUNT MOVED, SO TODAY'S PICTURE IS OLD (an answered card in it): kept again in a moment, not only on the
               way out, where the snapshot often comes too late, so the next launch does not open on the card just closed. */
            if n != badge {
                Task {
                    try? await Task.sleep(for: .seconds(0.6))
                    await keepLaunchPicture()
                }
            }
            badge = n
        case .open(let url):
            outside = Outside(url: url)
        case .pushAsk:
            /* THE WEB'S NOTIFICATIONS SETTING ASKS THE PHONE (`askPush`): the system's own ask, and the answer said back. */
            Task {
                let given = await askPush()
                screen?.emit("pushAnswer", given ? "yes" : "no")
            }
        case .told(let run, let instruction, let name, let at):
            /* A MESSAGE HE JUST SENT A SESSION, followed on the Lock Screen and in the Dynamic Island until it is answered. */
            let record = boot?.record?.slug ?? ""
            Task { await SessionLive.start(run: run, name: name, instruction: instruction, sent: at, record: record) }
        case .notify, .ready, .haptic, .signedOut, .title, .drag, .titleBarDoubleClick, .scheme, .modal, .settled, .actions, .plans:
            /* A notification from the page would ring twice beside the record's push; the rest the screen answered. */
            break
        }
    }

    /// The web's tabs, as its own bar draws them: Today, Work, Agents and Pages (or the four he picked), then More. On an
    /// iPad, the sidebar's every place and his pins under them.
    private func takePlaces(_ tabs: JSONValue, all: JSONValue, pins: JSONValue) {
        /* PINS THE PAGE DOES NOT KNOW YET ARE THE ONES DRAWN NOW, so a cold start keeps them rather than dropping them. */
        let pinned = pins == .null ? places.filter { $0.pin == true } : pins.decoded(as: [Place].self) ?? []
        let side = Self.wide ? all.decoded(as: [Place].self).flatMap { Place.side($0, pins: pinned) } : nil
        guard let five = side ?? tabs.decoded(as: [Place].self).flatMap(Place.tabs) else { return }
        /* A PIN MADE OR TAKEN OFF IS TAKEN AT ONCE: it moves none of the places above it. */
        let unpinned = { (list: [Place]) in list.filter { $0.pin != true }.map(\.look) }
        if Self.wide, unpinned(five) == unpinned(places), five.map(\.look) != places.map(\.look) {
            apply(five)
            return
        }
        /* WHAT A TAB WEARS AND WHERE IT IS LIT ARE TAKEN AT ONCE: they move nothing under his thumb. */
        guard five.map(\.look) != places.map(\.look) else {
            if five != places { keep(five) }
            UserDefaults.standard.removeObject(forKey: Self.nextPlacesKey)
            return
        }
        /* THE FIRST SET IS TAKEN AT ONCE (nothing to move from); ANY LATER CHANGE WAITS for `settlePlaces`. */
        if UserDefaults.standard.data(forKey: Self.placesKey) == nil {
            apply(five)
        } else if let data = try? JSONEncoder().encode(five) {
            UserDefaults.standard.set(data, forKey: Self.nextPlacesKey)
        }
    }

    private func keep(_ five: [Place]) {
        places = five
        if let data = try? JSONEncoder().encode(five) { UserDefaults.standard.set(data, forKey: Self.placesKey) }
    }

    private func apply(_ five: [Place]) {
        keep(five)
        UserDefaults.standard.removeObject(forKey: Self.nextPlacesKey)
        build()
    }

    /// Back after half an hour away: the places the web named meanwhile are taken now, before he has touched anything.
    func settlePlaces() {
        guard let next = (UserDefaults.standard.data(forKey: Self.nextPlacesKey)).flatMap({ try? JSONDecoder().decode([Place].self, from: $0) }) else { return }
        apply(next)
    }

    // MARK: addresses

    /// An address as a place, inside the record: Work and More by their word, matched whole (`Address`).
    private func spot(_ path: String) -> Address.Spot { Address.spot(path, slug: boot?.record?.slug) }

    /// The tab whose own place an address is, asking for nothing more: that tab is the address.
    private func tab(at spot: Address.Spot) -> Place? {
        spot.extra ? nil : places.first { Address.spot($0.href).place == spot.place }
    }

    /// A link pressed in a page: a tab's own place selects that tab; anything else is pushed on the stack it came from.
    func visit(_ path: String, from stack: Stack?) {
        let at = spot(path)
        if let place = tab(at: at) {
            select(place.href, toRoot: true)
            return
        }
        if at.place == "/settings" {
            (stack ?? current)?.path.append(.settings)
            return
        }
        push(path, on: stack ?? current)
    }

    /// An address from outside the app (a universal link, `braindog://open?path=`, a notification): in the tab it
    /// belongs to, as the web lights it, else by what it is (a question in Work, a session's conversation in Agents),
    /// pushed over that tab's root, or over Today's when no tab holds it.
    func open(_ path: String) {
        guard Session.shared.signedIn else {
            waiting = path
            return
        }
        let at = spot(path)
        if let place = tab(at: at) {
            select(place.href, toRoot: true)
            return
        }
        let rest = Array(places.dropFirst())
        let owner = Address.owner(of: at, among: rest.map { (href: $0.href, near: $0.near ?? []) }).map { rest[$0] }
            ?? Address.home(of: at).flatMap { home in rest.first { $0.name == home } }
            ?? places.first
        if let owner {
            select(owner.href, toRoot: true)
            push(path, on: stack(owner.href))
        }
    }

    func push(_ path: String, on stack: Stack?) {
        guard let stack else { return }
        let screen = WebPool.shared.take(path)
        bind(screen, in: stack)
        stack.push(screen)
    }

    func select(_ href: String, toRoot: Bool = false) {
        if toRoot, selected == href { stack(href)?.popToRoot() }
        selected = href
        if toRoot { stack(href)?.popToRoot() }
    }

    // MARK: reading

    /// `boot`, the lists' declarations for Tell, and Needs you, read at launch and again whenever the app comes forward.
    func load() async {
        WebPool.shared.prepare(after: .seconds(2))
        /* TODAY FIRST: the record answers one request at a time, and these went out before Today's page had asked, so
           Today waited behind them. They go once Today has drawn, or two and a half seconds on; what they fill in was
           drawn from what was kept meanwhile. */
        if let today = stacks[Place.today.href]?.root {
            for _ in 0..<25 where !today.ready { try? await Task.sleep(for: .milliseconds(100)) }
        }
        await withTaskGroup(of: Void.self) { group in
            group.addTask {
                guard let yes = await Calls.isOperator() else { return }
                await MainActor.run {
                    self.isOperator = yes
                    UserDefaults.standard.set(yes, forKey: Self.operatorKey)
                }
            }
            group.addTask {
                /* OFFLINE TELL STILL READS WHAT IS TYPED, against what was kept, and only the press says it cannot send. */
                guard let (boot, raw) = try? await Calls.boot() else {
                    await self.tell.learnKeptThenFresh()
                    return
                }
                await self.took(boot: boot, raw: raw)
            }
        }
        /* THE WIDGETS DRAW WHAT THE APP JUST READ (plan 3.10), once `boot` has named the record and its currency. */
        await keepSeen()
        await GlanceStore.refresh()
        if let path = waiting {
            waiting = nil
            open(path)
        }
    }

    private func took(_ boot: Boot) {
        self.boot = boot
    }

    private func took(boot: Boot, raw: JSONValue) async {
        took(boot)
        bootRaw = raw
        Kept.save(boot, as: "boot")
        /* SPOTLIGHT KNOWS HIS PAGES AND LISTS BY NAME (M5), and Apple's token is handed to this BrainDog too (M4). */
        Spotlight.index(boot)
        await registerPush()
        if boot.level.adds, let schemas = try? await Calls.schemas() {
            tell.learn(boot: raw, schemas: schemas)
            /* KEPT FOR THE SHARE SHEET AND SIRI, which read lines with no wait for the record. */
            TellModel.keep(boot: raw, schemas: schemas)
            /* THEN WHAT TODAY'S TELL KNOWS BY READING THE LISTS (M23): people, accounts, organisations, titled entries. */
            await tell.learnKnown(boot: raw, schemas: schemas)
        }
    }

    /// Every screen reads again (after Tell added, after an answer), as a pull would.
    func refreshAll() {
        for stack in stacks.values { for screen in stack.screens { screen.emit("refresh") } }
        Task { await GlanceStore.refresh() }
    }

    /// Another BrainDog opened on this session: every screen and every read starts again on it.
    func reopened() async {
        WebPool.shared.drain()
        warming = false
        stacks = [:]
        searchOpen = false
        boot = nil
        build()
        selected = places.first?.href ?? Place.today.href
        await load()
    }

    /// Signed out: nothing of the last person stays.
    func forget() {
        WebPool.shared.drain()
        stacks = [:]
        searchOpen = false
        boot = nil
        bootRaw = nil
        badge = 0
        UserDefaults.standard.removeObject(forKey: Self.placesKey)
        UserDefaults.standard.removeObject(forKey: Self.nextPlacesKey)
        UserDefaults.standard.removeObject(forKey: "tell.draft")
        UserDefaults.standard.removeObject(forKey: Self.operatorKey)
        isOperator = false
        warming = false
        Spotlight.forget()
        tell.forgetKnown()
        Handoff.advertise(path: nil, title: nil)
        Push.badge(0)
        Push.registered = [:]
        places = [Place.today, Place.more]
        build()
        /* AND THE HOME SCREEN: the widgets draw "Sign in" now, not the last person's questions. */
        GlanceStore.redraw()
    }

    // MARK: Tell

    var canTell: Bool { boot?.level.adds ?? true }

    func openTell(prefill: String = "", mode: TellModel.Mode = .tell) {
        tell.opened(prefill: prefill, mode: mode)
        tellOpen = true
    }

    // MARK: Search or go to

    func openSearch(_ text: String = "") {
        searchText = text
        searchOpen = true
    }

    /// A place or a result pressed in Search: it closes, and the tab in front goes there as a link pressed in it would.
    func went(_ path: String) {
        searchOpen = false
        visit(path, from: current)
    }

    // MARK: launch picture

    /// Today as it is drawn now, kept for the next launch.
    func keepLaunchPicture() async {
        guard let today = stacks[Place.today.href]?.root, today.atTop, !today.offline, let picture = await today.picture() else { return }
        Kept.launch = picture
    }

    func rescale() {
        for stack in stacks.values { for screen in stack.screens { screen.rescale() } }
    }

    // MARK: push (M4)

    /// The system's ask, then Apple's token: true when given. Asked by the web's Notifications setting, the native
    /// Settings row, and once by itself the first time something needs him.
    func askPush() async -> Bool {
        let given: Bool
        switch await Push.status() {
        case .authorized, .provisional, .ephemeral: given = true
        case .denied: given = false
        default: given = await Push.ask()
        }
        if given { UIApplication.shared.registerForRemoteNotifications() }
        return given
    }

    /// The first time something waits on him: the ask, once, never again whatever he answered.
    func considerAskingPush() async {
        #if DEBUG
        /* A walk on a simulator nobody sits at: the system's ask would stand over every shot, with nobody to answer it. */
        if UserDefaults.standard.string(forKey: "braindogPress") != nil { return }
        #endif
        guard !UserDefaults.standard.bool(forKey: "push.asked"), await Push.status() == .notDetermined else { return }
        UserDefaults.standard.set(true, forKey: "push.asked")
        _ = await askPush()
    }

    /// Already allowed: Apple is asked for the token at each launch (it can change), and it is handed to this BrainDog.
    private func registerPush() async {
        switch await Push.status() {
        case .authorized, .provisional, .ephemeral:
            if let token { await Push.register(token: token, record: boot?.record?.slug) } else { UIApplication.shared.registerForRemoteNotifications() }
        default:
            break
        }
    }

    func took(token: Data) async {
        self.token = token
        await Push.register(token: token, record: boot?.record?.slug)
    }

    /// A notification (or a page handed over) opens what it is about: in the BrainDog it came from, switched to first
    /// when that is another one he can open, then in the tab that owns the path; one with no path opens Work.
    func opened(push info: [AnyHashable: Any]) async {
        guard Session.shared.signedIn else { return }
        if let record = info["record"] as? String, !record.isEmpty, let here = boot?.record?.slug, record != here {
            guard (try? await Calls.open(record)) != nil else { return }
            await reopened()
        }
        open(Push.place(in: info).flatMap(WebGate.appPath) ?? Address.work)
    }

    // MARK: Handoff (M5)

    /// The page in front, for Handoff: the top of the selected tab, by its address and its name.
    var inFront: (path: String, title: String?)? {
        guard let stack = current else { return nil }
        if let top = stack.top { return (top.here, top.title) }
        return (stack.place.href, stack.place.label)
    }
}
