import AuthenticationServices
import Foundation

/// Every sentence a native screen says, in one place, in the design system's voice (plan 3.5): plain, calm, no ids,
/// codes or capitalised enums. Where the web already says the same thing, these are its words
/// (`apps/web/src/lib/copy/account.ts`), so a person meets one product.
public enum Words {
    // Sign in
    public static let signInTitle = "Sign in to BrainDog"
    public static let signInLede = "Email or a passkey."
    public static let withPasskey = "Use a passkey"
    public static let newHere = "New here? Create your account"
    public static let waitingForPasskey = "Waiting for your passkey"
    public static let passkeyCancelled = "Sign-in was cancelled. Nothing changed."
    public static let emailLabel = "Email"
    public static let emailLike = "you@example.com"
    public static let emailLink = "Email me a sign-in link"
    public static let sendingLink = "Sending the link"
    public static let or = "or"
    public static let emailMissing = "Type the email you sign in with first."
    public static let emailOdd = "That does not look like an email address. Check it and try again."
    public static let linkSentTitle = "Check your email"
    public static func linkSentBody(_ email: String) -> String {
        "If \(email) can sign in here, a link and a code are on their way. Open the link on this \(device), or type the code."
    }
    public static let codeLabel = "Code from the email"
    public static let codeLike = "123 456"
    public static let codeSignIn = "Sign in"
    public static let codeMissing = "Type the six digits from the email first."
    public static let codeExpired = "That code has run out. Send a new link and use the code in it."
    public static let sendAgain = "Send it again"
    public static let useAnotherEmail = "Use a different email"
    public static let signingIn = "Signing you in"
    public static let rejected = "That did not sign you in. Check the code, or send a new link."
    public static let linkUnasked = "This sign-in link was not asked for here. Use it only if you asked for it yourself, somewhere else: someone could send you a link of theirs, and what you add would go to them."
    public static let linkUnaskedYes = "It's mine, sign in"
    public static let linkUnaskedNo = "Not mine"
    public static let linkNotForApp = "This link is for signing in in a browser. Ask for a new one here."
    public static let mailDown = "Mail is not going out right now. Use a passkey, or try in a few minutes."
    public static let offline = "You're offline. Check your connection, then try again."
    public static func locked(_ seconds: Int) -> String {
        let minutes = max(1, (seconds + 59) / 60)
        return "Sign-in is paused for \(minutes == 1 ? "a minute" : "\(minutes) minutes"). There were too many tries."
    }
    public static let unreachable = "BrainDog did not answer. Check your connection, then try again."
    public static let privacy = "Signing in keeps you signed in on this \(device) until you sign out."

    static func passkeyUnusable(_ error: Error) -> String {
        if let e = error as? ASAuthorizationError, e.code == .failed || e.code == .invalidResponse {
            return "This \(device) cannot use a passkey for BrainDog yet. Use the email link instead."
        }
        return "The passkey did not finish. Try again, or use the email link."
    }

    /// The sentence for a call that came back without an answer.
    public static func failure(_ failure: CallFailure) -> String {
        switch failure {
        case .offline: return offline
        case .signedOut: return rejected
        case .locked(let seconds): return locked(seconds)
        case .refused(let refusal): return refusal.code == "UNAUTHORIZED" ? rejected : refusal.fix
        case .failed: return unreachable
        }
    }

    // Account
    public static let signOut = "Sign out"
    public static let account = "Account"

    // Settings (iOS: billing is managed on the web, App Store 3.1.1)
    public static let settings = "Settings"
    public static let about = "About"
    public static func version(_ v: String, _ build: String) -> String { "BrainDog for \(device) \(v) (\(build))" }

    // Plan (App Store 3.1.1: the App Store's products and prices, bought with Apple)
    public static let plan = "Plan"
    public static let planSubscribe = "Subscribe"
    public static let planCurrent = "Your plan"
    public static let planRestore = "Restore Purchases"
    public static let planManage = "Manage Subscription"
    public static let planTerms = "Terms of Use"
    public static let planPrivacy = "Privacy Policy"
    public static let planFree = "Free"
    public static let planActive = "Active"
    public static let planBehind = "Renewal is late. The App Store is retrying the payment."
    public static let planLapsed = "Ended. This BrainDog is read-only until a plan is chosen again."
    public static let planOwnerOnly = "The owner of this BrainDog chooses its plan."
    public static let planHeldElsewhere = "This plan is already on. There is nothing to buy here."
    public static let planNoProducts = "The App Store's plans could not be read just now. Try again in a minute."
    public static let planPending = "Waiting for approval. The plan starts once the purchase is approved."
    public static let planFailed = "The App Store could not finish the purchase. Nothing was charged."
    public static let planNothingToRestore = "No BrainDog subscription was found on this Apple account."
    public static let planRenews = "Payment is charged to your Apple account. The subscription renews each month unless it is turned off at least 24 hours before the period ends, and can be managed or cancelled in your Apple account's subscription settings."
    public static func planFor(_ record: String) -> String { "For \(record)" }
    public static func planPrice(_ price: String, _ every: String) -> String { "\(price) \(every)" }
    public static let planCloudLine = "Your BrainDog hosted for you, with Slash."
    public static let planPlusLine = "More Slash, more AI tools and more people."

    // The shell
    public static let today = "Today"
    public static let needsYou = "Needs you"
    public static let work = "Work"
    public static let activity = "Activity"
    public static let searchTab = "Search"
    public static let searchPrompt = "Search or go to"
    public static let places = "Places"
    public static let lists = "Lists"
    public static let more = "More"
    public static let usage = "Usage"
    public static let admin = "Admin"
    public static func entries(_ n: Int) -> String { n == 1 ? "1 entry" : "\(n.formatted()) entries" }
    public static func nothingFound(_ q: String) -> String { "Nothing in your BrainDog matches \u{201C}\(q)\u{201D}." }
    public static let nothingFoundNext = "Try fewer words, or a name as it is written."
    public static let offlineTitle = "You're offline"
    public static let offlinePage = "This page has not been kept on this \(device). It opens once you are back online."
    public static let tryAgain = "Try again"
    public static func offlineSince(_ time: String) -> String { "Offline, showing what you last saw at \(time)." }
    public static let share = "Share"
    public static let back = "Back"

    // Account
    public static let yourBrainDogs = "Your BrainDogs"
    public static let opening = "Opening"
    public static let signedInHere = "Signed in here"

    // A question's Later, and Undo
    public static let later = "Later"
    public static let undo = "Undo"

    // Tell
    public static let tell = "Tell"
    public static let ask = "Ask"
    public static let tellLine = "Tell BrainDog…"
    public static let tellLike = "Call June tomorrow, or paid 120 for hosting"
    public static let askLike = "What is due this week?"
    public static let becomes = "That becomes"
    public static let addNothingYet = "Nothing is added until you press Add."
    public static let add = "Add"
    public static let adding = "Adding"
    public static let askIt = "Ask"
    public static let tellMissing = "Type what happened first. One thing a line."
    public static let askMissing = "Type what you want to know first."
    public static func needs(_ what: [String]) -> String { "Needs \(and(what))" }
    public static let notSentOffline = "Not sent: you're offline. It is kept here until you press Add again."
    public static let nothingReady = "None of these can be added yet. Each says what it needs."
    public static let tellUnavailable = "Tell cannot read here yet. Try again in a moment."
    public static let done = "Done"
    public static func addTo(_ list: String) -> String { "Add it to \(list)" }
    public static func keptInField(_ n: Int) -> String { n == 1 ? "The line it could not place is still in the field." : "The \(n) lines it could not place are still in the field." }
    public static let tellUndone = "Taken back. None of it was kept."
    public static let tellTitle = "Tell BrainDog"
    public static func attachmentGoes(_ kind: String) -> String { "The \(kind) goes with the first entry whose list keeps a file." }
    public static func takeOff(_ kind: String) -> String { "Take the \(kind) off" }
    public static func fileNotKept(_ kind: String) -> String { "The \(kind) was not kept: none of these lists keeps a file." }
    public static func fileTooBig(_ kind: String) -> String { "The \(kind) was not kept: it is over 2 MB." }
    public static func fileNotSent(_ kind: String) -> String { "The \(kind) was not kept: it could not be sent." }
    public static let shareSignIn = "Open BrainDog and sign in first. Then share to it again."

    // Outside the app: widgets, Siri and Shortcuts, the menu bar
    public static func waitCount(_ n: Int) -> String { n == 1 ? "1 waits on you" : "\(n) wait on you" }
    public static let nothingWaits = "Nothing waits on you."
    public static let keyNumbers = "Key numbers"
    public static let noKeyNumbers = "No key numbers on Today yet."
    public static let signInToSee = "Sign in to BrainDog to see this."
    public static func readAt(_ time: String) -> String { "At \(time)" }
    public static func whatNeedsMe(_ n: Int, first: String?) -> String {
        guard n > 0 else { return "Nothing needs you. You're up to date." }
        let count = n == 1 ? "One thing needs you" : "\(n) things need you"
        return first.map { "\(count). First: \($0)" } ?? "\(count)."
    }
    public static let tellAsk = "What do you want to tell BrainDog?"
    public static let openToFinish = "BrainDog could not add that by itself. It is open in Tell to finish."
    public static let openBrainDog = "Open BrainDog"

    /// "a, b and c".
    public static func and(_ items: [String]) -> String {
        guard items.count > 1 else { return items.first ?? "" }
        return items.dropLast().joined(separator: ", ") + " and " + items[items.count - 1]
    }

    // Push (M4)
    public static let pushAccept = "Accept"
    public static func pushSuggested(_ answer: String) -> String { "Suggested: \(answer)" }
    public static let pushOtherBrainDog = "That question is in another BrainDog. Open BrainDog to answer it there."
    public static let pushAlreadyAnswered = "That question was already answered or put off."
    public static let pushOpenToAnswer = "This one needs a few words. Open BrainDog to answer it."
    public static let pushLaterWhy = "Put off from a notification"

    // A session's push (3 Dec): a tool permission, a question, and what Reply sends
    public static let pushAllow = "Allow"
    public static let pushDeny = "Deny"
    public static let pushReply = "Reply"
    public static let pushSend = "Send"
    public static let pushReplyHint = "Your answer"
    /// A tool permission, as the notification says it: the tool, then what it would do.
    public static func pushPermit(_ tool: String, _ label: String) -> String { label.isEmpty ? tool : "\(tool): \(label)" }
    public static let pushPermitGone = "Already answered. Nothing more to do."
    public static let pushAskGone = "It is not waiting on you any more."
    public static let pushAllowed = "Allowed"
    public static let pushDenied = "Denied"
    public static func pushSentTo(_ name: String) -> String { "Sent to \(name)" }
    public static let pushNotSent = "Not sent. Open the session to try again."
    public static let pushElsewhere = "That is in another BrainDog. Open it there."

    // A message on its way, in the Live Activity (3 Dec)
    public static let liveSent = "Sent"
    public static let liveDelivered = "Delivered"
    public static let liveRead = "Read"
    public static let liveAnswered = "Answered"
    public static let liveWaiting = "On its way"

    // On this iPhone (Settings root, M4 and M5)
    public static let onThisPhone = "On this \(device)"
    public static let notifications = "Notifications"
    public static let notificationsOn = "On, for what you chose in Notifications."
    public static let notificationsOff = "Off. Turn them on to hear when you are needed."
    public static let notificationsDenied = "Off in the \(device)'s own Settings."
    public static let turnOn = "Turn on"
    public static let saysWhat = "Say what it is about"
    public static let saysWhatLine = "Show the question or the permission itself, and which session asks."
    public static let faceLock = "Lock with Face ID"
    public static let faceLockLine = "On opening, and after five minutes away."
    public static let faceLockUnavailable = "This \(device) has no Face ID or passcode set up."
    public static let unlock = "Unlock"
    public static let locked = "BrainDog is locked"
    public static let unlockReason = "Unlock BrainDog"

    // Widgets (M5), in Today's own words (`home/words.ts`, `TodayTop.svelte`)
    public static let comingUp = "Coming up"
    public static let nothingDue = "Nothing falls due in the next month."
    public static let todayNumber = "Today number"
    public static let pickNumber = "Pick a number in the widget's settings."
    public static func moreInWork(_ n: Int) -> String { "\(n) more in Work" }
    public static let agentsNow = "Agents now"
    public static let noAgents = "No agent is open now."
    public static let agentsOwner = "Only the record's owner sees its agents."
    public static let newToRead = "New to read"
    public static let nothingNew = "Nothing new since you last looked."
    public static let new = "New"
    public static let toAgent = "To an agent"
    public static func tellSession(_ name: String) -> String { "Tell the \(name) session" }
    public static let tellSessionLike = "What should it do next?"
    public static let pickSession = "Which session?"
    public static let sendNow = "Send now"
    public static let queueNext = "Queue for its next stop"
    public static let send = "Send"
    public static let sending = "Sending"
    public static func sent(_ name: String, held: Bool) -> String { held ? "Held for the \(name) session's next stop." : "Sent to the \(name) session." }
    public static let sayMissing = "Type what to tell it first."
    public static let noSessionOpen = "No session is open to tell. Start one from Agents."
    public static let agentsAsk = "What do you want to tell it?"
    public static let pinned = "Pinned"

    static var device: String {
        #if os(iOS)
        return "iPhone"
        #else
        return "Mac"
        #endif
    }
}
