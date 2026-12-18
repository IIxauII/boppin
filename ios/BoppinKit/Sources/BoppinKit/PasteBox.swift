import Foundation
import Observation

/// The Paste box on the boppin app's first screen: what is in it, and where a paste has got to. A paste, a pick or an
/// opened Claimed link starts a wait (`../libs/paste/cases/the-wait.json`), which ends in the bop, a refusal, no answer
/// or the give-up, and a Claimed link's also in Back; an answer after it ended is dropped. Nothing stops a
/// paste's wait from the screen: the give-up is the way out. Text longer than the box takes stays in it and does
/// nothing (`../libs/paste/cases/longest-paste.json`).
@MainActor @Observable
public final class PasteBox {
    public enum State: Equatable, Sendable {
        case ready
        /// The wait: the box holds the paste, or the typed words of a pick, greyed.
        case bopping
        case refused(Refusal)
        /// The Maker lands on the bop's Bop page; `looking` is true while a look for the bop runs.
        case made(Bop, looking: Bool)
        /// A Claimed link's wait landed: the Receiver is on its Bop page (`claimed`), the box under it empty.
        case received

        public var refusal: Refusal? {
            if case .refused(let refusal) = self { refusal } else { nil }
        }

        public var made: Bop? {
            if case .made(let bop, _) = self { bop } else { nil }
        }

        /// A wait landed on a Bop page, the Maker's or the Receiver's.
        public var landed: Bool {
            made != nil || self == .received
        }
    }

    /// What shows under the box while a person types: the Suggestions, a link's own row, or a note saying why
    /// no song shows.
    public enum Panel: Equatable, Sendable {
        case none
        case songs([Suggestion])
        /// "Bop this link", or "Bop this ISRC", for a link or an ISRC that didn't bop on paste.
        case linkRow(String, isrc: Bool)
        case note(Note)
    }

    /// What a screen reader is told of a wait, which shows no words: "bopping" at its start, that a music app is taking
    /// a while, and a refusal's reason as it shows, or Try again where no answer came. A Claimed link's wait
    /// starts with where the bop is about to open, when there is a Saved music app, and says boppin is taking a while:
    /// opening one asks no music app.
    public enum Told: Equatable, Sendable {
        case bopping
        case openingIn(String)
        case takingAWhile
        case boppinTakingAWhile
        case refused(Refusal)
        /// No answer: the note shows Try again alone, and that is what is told.
        case tryAgain

        /// How a wait that ended in `refusal` is told.
        static func ended(by refusal: Refusal) -> Told {
            refusal.isNoAnswer ? .tryAgain : .refused(refusal)
        }
    }

    /// boppin.de's notes under its Paste box, which mean the same here.
    public enum Note: Equatable, Sendable {
        case finding
        case noneFound
        /// Return with fewer letters than a song search needs.
        case keepTyping
        /// Return with nothing in the box.
        case emptyBox
        /// The Worker refused the song search, such as past the Visitor limit. No answer shows no note.
        case refused(Refusal)
    }

    public var text = ""
    public private(set) var state = State.ready
    public private(set) var panel = Panel.none
    /// Everything a screen reader has been told, in order: the screen announces each as it comes.
    public private(set) var told: [Told] = []
    /// Counts what arrived from outside the box (`arrived(_:)`), so the Paste screen starts afresh on each.
    public private(set) var arrivals = 0
    /// The cover the record shows as its label, nil for boppin's own: a picked Suggestion's from the pick, a pasted
    /// link's or a Claimed link's once its bop lands. A refusal takes it off again.
    public private(set) var label: URL?
    /// The Claimed link whose screen is pushed over the first screen, while its wait runs and on its Bop page.
    public private(set) var claimed: ClaimedLinkOpening?

    /// Started as each wait's bop is asked for: its Bop page's Live links count from there
    /// (`../libs/bop/cases/live-links.json`).
    @ObservationIgnored public private(set) var askedAt: LiveBop.Clock

    @ObservationIgnored private let clock: @Sendable () -> LiveBop.Clock
    private let makeBop: @Sendable (String) async -> PasteOutcome
    private let suggest: @Sendable (String) async -> SuggestionsOutcome
    private let sleep: ShareCard.Sleep
    /// After the last letter typed, before the words are asked for: boppin.de's.
    private let pause: Duration
    /// The text of the paste a refusal answered, for Try again; never logged.
    private var refusedPaste: String?
    /// The cover of the Suggestion a refusal answered, the label again on Try again.
    private var refusedCover: URL?
    /// The Claimed link a refusal answered, opened again on Try again.
    private var refusedClaim: ClaimedLinkOpening?
    /// The words `panel`'s songs or none-found note are for.
    private var answeredWords: String?
    private var asking: (words: String, task: Task<Void, Never>)?
    /// The words of `asking` once its pause has passed and the Worker is asked.
    private var askSent: String?
    /// Counts up on each paste sent and each arrival: an answer to a paste the count has moved past is dropped, since
    /// an arrival replaces a paste in flight.
    private var pastes = 0
    /// The paste in `pastes` whose Bop page has covered the first screen.
    private var coveredPaste: Int?
    /// The wait in flight, its clock and its request: cancelled when an arrival takes its place.
    private var waiting: Task<PasteOutcome?, Never>?
    /// A Claimed link's wait in flight: cancelled by Back, or when an arrival takes its place.
    private var reading: Task<Result<BopAnswer, Refusal>?, Never>?
    /// The text an arrival put in the box. The text field may pass that change on to `changed`, which must then not
    /// take it a second time.
    private var textFromOutside: String?

    public convenience init(api: BoppinAPI, sleep: @escaping ShareCard.Sleep = { try await Task.sleep(for: $0) }) {
        self.init(
            makeBop: { text in await api.makeBop(from: text) },
            suggest: { words in await api.suggestions(for: words) },
            sleep: sleep
        )
    }

    public init(
        makeBop: @escaping @Sendable (String) async -> PasteOutcome,
        suggest: @escaping @Sendable (String) async -> SuggestionsOutcome = { _ in .songs([]) },
        pause: Duration = .seconds(Look.Times.suggestionsPause),
        sleep: @escaping ShareCard.Sleep = { try await Task.sleep(for: $0) },
        clock: @escaping @Sendable () -> LiveBop.Clock = { .startingNow() }
    ) {
        self.clock = clock
        askedAt = clock()
        self.makeBop = makeBop
        self.suggest = suggest
        self.pause = pause
        self.sleep = sleep
    }

    /// Only where trying again can help: a music app that didn't answer, or no connection.
    public var canTryAgain: Bool {
        state.refusal?.canRetry ?? false
    }

    /// The clear button (×): once the box holds text, never during a wait, nor once it landed under the Bop page.
    public var showsClearButton: Bool {
        !text.isEmpty && state != .bopping && !state.landed
    }

    /// The Bop page has covered the first screen since the Maker's bop landed: what shows under it is at its rest, for
    /// Back.
    public var underBopPage: Bool {
        state.made != nil && coveredPaste == pastes
    }

    /// While a wait runs, and after the Maker's bop landed until the Bop page has covered the first screen: the box is
    /// greyed and takes no tap or focus, and the wordmark is in the top row. A Claimed link's bop lands on the link's own
    /// screen, which covers the first screen already.
    public var waitingInSight: Bool {
        state == .bopping || (state.made != nil && !underBopPage)
    }

    /// The refusal in the note is a Claimed link's, whose screen has just closed.
    public var refusedClaimedLink: Bool {
        state.refusal != nil && refusedClaim != nil
    }

    /// Each change to `text`. A refusal goes once the box changes. A link that arrives pasted bops at once, a
    /// typed one gets its row (`../libs/paste/cases/link-row.json`); words are asked for after the pause, once they are
    /// enough letters (`../libs/paste/cases/song-search-letters.json`). Returns once those words are answered, or
    /// newer ones replace them.
    public func changed(from old: String, to new: String) async {
        if let fromOutside = textFromOutside {
            textFromOutside = nil
            if new == fromOutside { return }
        }
        guard state != .bopping, old != new else { return }
        if state.refusal != nil { state = .ready }
        guard PasteBoxRules.fits(new) else {
            show(.none)
            return
        }
        let arrived: PasteBoxRules.Arrived = PasteBoxRules.arrivedPasted(from: old, to: new) ? .pasted : .typed
        let trimmed = new.trimmingCharacters(in: .whitespacesAndNewlines)
        switch PasteBoxRules.onArrival(new, arrived: arrived) {
        case .bop:
            await bop(new)
        case .linkRow:
            show(.linkRow(trimmed, isrc: false))
        case .isrcRow:
            show(.linkRow(trimmed, isrc: true))
        case .noRow:
            guard let words = PasteBoxRules.songsAskedFor(new) else {
                show(.none)
                return
            }
            if words == answeredWords {
                stopAsking()
                return
            }
            // Added white space, with the words' search still unanswered.
            if let asking, words == askSent {
                await asking.task.value
                return
            }
            // A note is for the text it was shown for, but a refusal's is for the time: it stays until the next
            // answer. Songs for other words stay until new ones come.
            switch panel {
            case .linkRow, .note(.finding), .note(.noneFound), .note(.keepTyping), .note(.emptyBox): show(.none)
            case .none, .songs, .note(.refused): break
            }
            await ask(words, after: pause)
        }
    }

    /// Return on the keyboard. A link bops; words are never pasted, only a Suggestion picked from them, so
    /// Return asks for them at once, or says what the box needs.
    public func submit() async {
        guard state != .bopping, PasteBoxRules.fits(text) else { return }
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if PasteBoxRules.isLink(trimmed) {
            await bop(text)
            return
        }
        if case .linkRow(let link, _) = panel, link == trimmed {
            await bop(link)
            return
        }
        guard let words = PasteBoxRules.songsAskedFor(text) else {
            show(.note(trimmed.isEmpty ? .emptyBox : .keepTyping))
            return
        }
        if words == answeredWords { return }
        show(.note(.finding), keepAsking: words)
        // Asked already, its answer is awaited; still in the typing pause, Return asks at once.
        if let asking, asking.words == words, askSent == words {
            await asking.task.value
        } else {
            await ask(words, after: .zero)
        }
    }

    /// A Suggestion, or the "Bop this link" row: its link is pasted, and the Maker lands on its Bop page. The box keeps
    /// the typed words, through the wait and a refusal; a Suggestion's `cover` is the record's label while it waits.
    public func pick(_ link: String, cover: URL? = nil) async {
        await bop(link, cover: cover)
    }

    /// Text from outside the box, such as Open in boppin's `PasteAddress`, taken as a paste whatever the box was
    /// doing: it replaces the text, a refusal and a paste in flight, whose answer is dropped. A link starts the
    /// paste's wait at once; words get their Suggestions without the typing pause.
    public func arrived(_ pasted: String) async {
        arrivals += 1
        startAfresh(holding: pasted)
        if PasteBoxRules.onArrival(pasted, arrived: .pasted) == .bop {
            await bop(pasted)
        } else if let words = PasteBoxRules.songsAskedFor(pasted) {
            await ask(words, after: .zero)
        }
    }

    /// A Claimed link opened, whatever the box was doing: its screen is pushed over the first screen with the box empty
    /// under it, and its wait starts, replacing a paste in flight and an earlier Claimed link. The bop lands the
    /// Receiver on its Bop page in that screen, its cover the label; a refusal or the give-up closes the screen and
    /// shows its reason in the note, with Try again where that can help.
    public func open(_ opening: ClaimedLinkOpening) async {
        // A Bop page over the first screen goes first, so the Claimed link's screen sits right over it.
        if state.landed || claimed != nil { arrivals += 1 }
        startAfresh(holding: "")
        state = .bopping
        claimed = opening
        told.append(opening.toldAtStart)
        let sent = pastes
        let sleep = sleep
        let read = Task {
            await opening.read(sleep: sleep) {
                if sent == self.pastes { self.told.append(.boppinTakingAWhile) }
            }
        }
        reading = read
        let answer = await read.value
        guard sent == pastes, let answer else { return }
        reading = nil
        switch answer {
        case .success(let bop):
            // In one go with the screen's Bop page, so the record that waited is handed to the page's in the same frame.
            opening.show(bop)
            label = bop.bop.cover
            state = .received
        case .failure(let refusal):
            opening.close()
            claimed = nil
            refusedClaim = opening
            state = .refused(refusal)
            told.append(.ended(by: refusal))
        }
    }

    /// `opening`'s screen closed by the person, with the back button or the swipe. Back during its wait stops it the way a
    /// refusal does, without the note, and drops its answer; Back from its Bop page leads to the first screen at rest.
    /// Only the link shown: a stack an arrival replaced may report its screen gone while a newer link waits.
    public func closedClaimedLink(_ opening: ClaimedLinkOpening) {
        guard claimed === opening else { return }
        claimed = nil
        switch state {
        case .bopping:
            pastes += 1
            reading?.cancel()
            reading = nil
            opening.close()
            state = .ready
        case .received:
            state = .ready
            label = nil
        case .ready, .refused, .made:
            break
        }
    }

    /// The clear button: the box empty, and the Suggestions or a refusal's note closed with it.
    public func clear() {
        guard showsClearButton else { return }
        // The text field passes the change on to `changed`, which must not take it a second time.
        textFromOutside = ""
        text = ""
        if state.refusal != nil { state = .ready }
        show(.none)
    }

    /// The wait again, from the start, with the paste, the pick or the Claimed link that was refused.
    public func tryAgain() async {
        guard canTryAgain else { return }
        if let claim = refusedClaim {
            await open(claim)
        } else if let paste = refusedPaste {
            await bop(paste, cover: refusedCover)
        }
    }

    /// The Bop page has come all the way over the first screen.
    public func coveredByBopPage() {
        coveredPaste = pastes
    }

    /// Back from the Bop page: the box is ready for the next paste. Only from a Bop page: the stack an arrival replaces
    /// may still report its Bop page gone while the arrival bops.
    public func leftBopPage() {
        guard state.made != nil else { return }
        text = ""
        state = .ready
        label = nil
        show(.none)
    }

    /// The box holding `text` from outside, at rest: whatever it showed and waited for is dropped, a Claimed link's
    /// screen closed.
    private func startAfresh(holding text: String) {
        if self.text != text {
            textFromOutside = text
            self.text = text
        }
        state = .ready
        label = nil
        refusedPaste = nil
        refusedCover = nil
        refusedClaim = nil
        pastes += 1
        waiting?.cancel()
        waiting = nil
        reading?.cancel()
        reading = nil
        claimed?.close()
        claimed = nil
        show(.none)
    }

    /// Shows `panel`, which holds the songs for `answering`, or none found for it. Asking for any other words
    /// than `keepAsking` stops.
    private func show(_ panel: Panel, answering: String? = nil, keepAsking words: String? = nil) {
        stopAsking(unless: words)
        self.panel = panel
        answeredWords = answering
    }

    private func stopAsking(unless words: String? = nil) {
        guard let asking, asking.words != words else { return }
        asking.task.cancel()
        self.asking = nil
        askSent = nil
    }

    private func ask(_ words: String, after pause: Duration) async {
        asking?.task.cancel()
        askSent = nil
        let sleep = sleep
        let task = Task {
            // A newer change cancels this one, and the sleep with it.
            if pause > .zero { try? await sleep(pause) }
            guard !Task.isCancelled else { return }
            askSent = words
            let outcome = await suggest(words)
            guard !Task.isCancelled else { return }
            asking = nil
            askSent = nil
            switch outcome {
            case .songs(let songs): show(songs.isEmpty ? .note(.noneFound) : .songs(songs), answering: words)
            case .link: show(.linkRow(words, isrc: false))
            case .isrc: show(.linkRow(words, isrc: true))
            case .refused(let refusal): show(refusal.isNoAnswer ? .none : .note(.refused(refusal)))
            }
        }
        asking = (words, task)
        await task.value
    }

    private func bop(_ paste: String, cover: URL? = nil) async {
        guard state != .bopping else { return }
        show(.none)
        state = .bopping
        label = cover
        told.append(.bopping)
        pastes += 1
        let sent = pastes
        askedAt = clock()
        let makeBop = makeBop
        let sleep = sleep
        let wait = Task {
            await BopWait.answerOrGiveUp(paste, makeBop: makeBop, sleep: sleep) {
                if sent == self.pastes { self.told.append(.takingAWhile) }
            }
        }
        waiting = wait
        let outcome = await wait.value
        guard sent == pastes, let outcome else { return }
        waiting = nil
        switch outcome {
        case .made(let bop, let looking):
            refusedPaste = nil
            refusedCover = nil
            refusedClaim = nil
            label = cover ?? bop.cover
            state = .made(bop, looking: looking)
        case .refused(let refusal):
            refusedPaste = paste
            refusedCover = cover
            refusedClaim = nil
            label = nil
            state = .refused(refusal)
            told.append(.ended(by: refusal))
        }
    }
}

/// The Paste box's rules the boppin apps share with boppin.de's (`../website/src/paste-box-rules.ts`).
public enum PasteBoxRules {
    public static let minLetters = Look.Rules.songSearchLetters
    /// The longest text the box takes, in UTF-16 code units as the Worker counts. Longer text stays in the box and does
    /// nothing.
    public static let longestPaste = Look.Rules.longestPaste

    /// Whether the box takes `text`: no longer than `longestPaste`, counted before any trimming.
    public static func fits(_ text: String) -> Bool {
        text.utf16.count <= longestPaste
    }

    public enum Arrived: Equatable, Sendable {
        case typed
        case pasted
    }

    public enum OnArrival: Equatable, Sendable {
        case bop
        case linkRow
        case isrcRow
        case noRow
    }

    /// What text that just arrived in the box does by itself: a pasted link or ISRC bops at once, a typed one
    /// gets its row, "Bop this link" or "Bop this ISRC"; words get none.
    public static func onArrival(_ text: String, arrived: Arrived) -> OnArrival {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard isLink(trimmed) else { return .noRow }
        if arrived == .pasted { return .bop }
        return isIsrc(trimmed) ? .isrcRow : .linkRow
    }

    /// The words Suggestions are asked for, or nil: too few letters, counted as boppin.de counts them (code
    /// points, not what Swift counts as a character), or a link.
    public static func songsAskedFor(_ text: String) -> String? {
        let words = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return words.unicodeScalars.count < minLetters || isLink(words) ? nil : words
    }

    /// SwiftUI's text field tells no paste from typing, so the edit's shape does: typing puts in one character
    /// at a time, a paste more, even over a selection as long as itself.
    public static func arrivedPasted(from old: String, to new: String) -> Bool {
        let old = Array(old)
        let new = Array(new)
        let shorter = min(old.count, new.count)
        var same = 0
        while same < shorter, old[same] == new[same] { same += 1 }
        var sameAtEnd = 0
        while sameAtEnd < shorter - same, old[old.count - 1 - sameAtEnd] == new[new.count - 1 - sameAtEnd] {
            sameAtEnd += 1
        }
        return new.count - same - sameAtEnd > 1
    }

    // `LINK_PATTERN` in ../libs/paste/src/link-url.ts and `ISRC_PATTERN` in ../libs/paste/src/isrc.ts.
    // A bare host and path is not a link here: it goes as words, as on boppin.de.
    static func isLink(_ text: String) -> Bool {
        text.contains(/(?i)https?:\/\/[^\s<>"']+/) || text.hasPrefix("spotify:") || isIsrc(text)
    }

    static func isIsrc(_ text: String) -> Bool {
        text.wholeMatch(of: /(?i)(?:isrc[\s:]*)?[a-z]{2}[-\s]?[a-z0-9]{3}[-\s]?\d{2}[-\s]?\d{5}/) != nil
    }
}
