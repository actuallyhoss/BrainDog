import Foundation

/// Where an address is in the app, read the way the web reads it (`placeOf` in `apps/web/src/lib/nav.ts`), in one place
/// and with no state, so a check outside the app can run every case (`apps/desktop/test/apple-address.test.mjs` compiles
/// this file alone).
///
/// WORK AND MORE ARE TODAY'S ADDRESS WITH A WORD (`/?work`, `/?menu`), so an address is matched on its place, not on its
/// path with the query cut off: cut off, a link to Work opened Today.
nonisolated public enum Address {
    /// The Work screen, where Needs you is now.
    public static let work = "/?work"
    /// The More screen: every place the tab bar does not carry, the pinned projects, every list and Settings.
    public static let more = "/?menu"

    /// An address read as a place: where it is inside the record (`/`, `/?work`, `/p/money`), and whether it asks for more
    /// than the place itself (a task open in Work, a view, a part of the page).
    public struct Spot: Sendable, Equatable {
        public let place: String
        public let extra: Bool
        public init(place: String, extra: Bool) {
            self.place = place
            self.extra = extra
        }
    }

    /// The place of an address, with the record's own name taken off its path (`/the-studio/money` is `/money`).
    public static func spot(_ raw: String, slug: String? = nil) -> Spot {
        let hash = raw.firstIndex(of: "#")
        let beforeHash = hash.map { String(raw[..<$0]) } ?? raw
        let fragment = hash.map { String(raw[raw.index(after: $0)...]) } ?? ""
        let mark = beforeHash.firstIndex(of: "?")
        var path = mark.map { String(beforeHash[..<$0]) } ?? beforeHash
        let query = mark.map { String(beforeHash[beforeHash.index(after: $0)...]) } ?? ""
        if let slug, !slug.isEmpty {
            if path == "/\(slug)" || path == "/\(slug)/" { path = "/" } else if path.hasPrefix("/\(slug)/") { path = String(path.dropFirst(slug.count + 1)) }
        }
        if path.isEmpty { path = "/" }
        let words = query.split(separator: "&", omittingEmptySubsequences: true).map { part in
            String(part.prefix { $0 != "=" }).removingPercentEncoding ?? String(part.prefix { $0 != "=" })
        }
        /* THE WEB'S OWN ORDER: Work's word first, then More's, and only on Today's address. */
        let word = path == "/" ? (words.contains("work") ? "work" : words.contains("menu") ? "menu" : nil) : nil
        let place = word.map { "/?\($0)" } ?? path
        let rest = words.filter { $0 != word }
        return Spot(place: place, extra: !rest.isEmpty || !fragment.isEmpty)
    }

    /// An address as a push says it, `/<record>/decide/SG4`, read inside its record: the name the Worker puts before it
    /// cut off, as the Worker itself reads it (`placeOf` in `apps/worker/src/apns.ts`). One that does not start with the
    /// name is itself.
    public static func inside(_ open: String, record: String?) -> String {
        guard let record, !record.isEmpty else { return open }
        if open == "/\(record)" { return "/" }
        if open.hasPrefix("/\(record)/") { return String(open.dropFirst(record.count + 1)) }
        if open.hasPrefix("/\(record)?") || open.hasPrefix("/\(record)#") { return "/" + open.dropFirst(record.count + 1) }
        return open
    }

    /// The tab a door from outside belongs to when no tab is lit on it, by the tab's name (`work`, `agents`): a question
    /// is Work's, where Needs you is now, and a session's conversation Agents'. Nil for anything else.
    public static func home(of spot: Spot) -> String? {
        func under(_ root: String) -> Bool { spot.place == root || spot.place.hasPrefix(root + "/") }
        if under("/decide") { return "work" }
        if under("/agents") { return "agents" }
        return nil
    }

    /// The place among `places` (each its address and the addresses it is lit on, `near`) an address belongs to, as the
    /// web's tab bar lights it (`isHere`): its own place, one of its addresses, or one under them. Nil when none is.
    public static func owner(of spot: Spot, among places: [(href: String, near: [String])]) -> Int? {
        if let own = places.firstIndex(where: { Self.spot($0.href).place == spot.place }) { return own }
        return places.firstIndex { place in
            place.near.contains { near in
                let at = Self.spot(near).place
                return at == spot.place || (at != "/" && spot.place.hasPrefix(at + "/"))
            }
        }
    }
}
