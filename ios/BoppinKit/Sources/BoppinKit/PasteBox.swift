import Foundation
import Observation

@MainActor @Observable
public final class PasteBox {
    public enum State: Equatable, Sendable {
        case ready
        case bopping
        case refused(Refusal)
        case made(Bop, looking: Bool)
        case received

        public var refusal: Refusal? {
            if case .refused(let refusal) = self { refusal } else { nil }
        }

        public var made: Bop? {
            if case .made(let bop, _) = self { bop } else { nil }
        }

        public var landed: Bool {
            made != nil || self == .received
        }
    }

    public enum Panel: Equatable, Sendable {
        case none
        case songs([Suggestion])
        case linkRow(String, isrc: Bool)
        case note(Note)
    }

    public enum Told: Equatable, Sendable {
        case bopping
        case openingIn(String)
        case takingAWhile
        /// Opening a Claimed link asks no music app, so boppin itself is taking a while.
        case boppinTakingAWhile
        case refused(Refusal)
        case tryAgain

        static func ended(by refusal: Refusal) -> Told {
            refusal.isNoAnswer ? .tryAgain : .refused(refusal)
        }

        /// Without `pasteInstead`, or `Texts.spoken` would read out the hint the card leaves out.
        static func endedOnTheShareCard(by refusal: Refusal) -> Told {
            ended(by: Refusal(code: refusal.code, values: refusal.values, canRetry: refusal.canRetry))
        }
    }

    public enum Note: Equatable, Sendable {
        case finding
        case noneFound
        case keepTyping
        case emptyBox
        case refused(Refusal)
    }

    public var text = ""
    public private(set) var state = State.ready
    public private(set) var panel = Panel.none
    public private(set) var told: [Told] = []
    public private(set) var arrivals = 0
    public private(set) var label: URL?
    public private(set) var claimed: ClaimedLinkOpening?

    @ObservationIgnored public private(set) var askedAt: LiveBop.Clock

    @ObservationIgnored private let clock: @Sendable () -> LiveBop.Clock
    private let makeBop: @Sendable (String) async -> PasteOutcome
    private let suggest: @Sendable (String) async -> SuggestionsOutcome
    private let sleep: ShareCard.Sleep
    private let pause: Duration
    private var refusedPaste: String?
    private var refusedCover: URL?
    private var refusedClaim: ClaimedLinkOpening?
    private var answeredWords: String?
    private var asking: (words: String, task: Task<Void, Never>)?
    private var askSent: String?
    /// Goes up on arrivals and on Back too, so that the late answer to a wait they ended is dropped.
    private var pastes = 0
    private var coveredPaste: Int?
    private var waiting: Task<PasteOutcome?, Never>?
    private var reading: Task<Result<BopAnswer, Refusal>?, Never>?
    /// The text field may pass this change on to `changed`, which must not take it a second time.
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

    public var canTryAgain: Bool {
        state.refusal?.canRetry ?? false
    }

    public var showsClearButton: Bool {
        !text.isEmpty && state != .bopping && !state.landed
    }

    public var underBopPage: Bool {
        state.made != nil && coveredPaste == pastes
    }

    /// `.received` is left out: a Claimed link's bop lands on its own screen, which covers the first screen already.
    public var waitingInSight: Bool {
        state == .bopping || (state.made != nil && !underBopPage)
    }

    public var refusedClaimedLink: Bool {
        state.refusal != nil && refusedClaim != nil
    }

    public func changed(from old: String, to new: String) async {
        if let fromOutside = textFromOutside {
            textFromOutside = nil
            if new == fromOutside { return }
        }
        guard state != .bopping, old != new else { return }
        takeRefusalAway()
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
            if let asking, words == askSent {
                await asking.task.value
                return
            }
            // A refusal, such as past the Visitor limit, isn't about the words: its note stays until the next answer.
            switch panel {
            case .linkRow, .note(.finding), .note(.noneFound), .note(.keepTyping), .note(.emptyBox): show(.none)
            case .none, .songs, .note(.refused): break
            }
            await ask(words, after: pause)
        }
    }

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
        takeRefusalAway()
        show(.note(.finding), keepAsking: words)
        if let asking, asking.words == words, askSent == words {
            await asking.task.value
        } else {
            await ask(words, after: .zero)
        }
    }

    public func pick(_ link: String, cover: URL? = nil) async {
        await bop(link, cover: cover)
    }

    public func arrived(_ pasted: String) async {
        arrivals += 1
        startAfresh(holding: pasted)
        if PasteBoxRules.onArrival(pasted, arrived: .pasted) == .bop {
            await bop(pasted)
        } else if let words = PasteBoxRules.songsAskedFor(pasted) {
            await ask(words, after: .zero)
        }
    }

    public func leftForMusicApps() {
        arrivals += 1
        startAfresh(holding: "")
    }

    public func open(_ opening: ClaimedLinkOpening) async {
        // Closes a Bop page over the first screen, so the Claimed link's screen sits right over the first screen.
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
            // In one go with the state, so the record that waited is handed to the Bop page's in the same frame.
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

    public func closedClaimedLink(_ opening: ClaimedLinkOpening) {
        // A stack an arrival replaced may report its screen gone while a newer link waits.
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

    public func clear() {
        guard showsClearButton else { return }
        textFromOutside = ""
        text = ""
        takeRefusalAway()
        show(.none)
    }

    public func tryAgain() async {
        guard canTryAgain else { return }
        if let claim = refusedClaim {
            await open(claim)
        } else if let paste = refusedPaste {
            await bop(paste, cover: refusedCover)
        }
    }

    public func coveredByBopPage() {
        coveredPaste = pastes
    }

    public func leftBopPage() {
        // The stack an arrival replaces may still report its Bop page gone while the arrival bops.
        guard state.made != nil else { return }
        text = ""
        state = .ready
        label = nil
        show(.none)
    }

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

    private func takeRefusalAway() {
        if state.refusal != nil { state = .ready }
    }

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

public enum PasteBoxRules {
    public static let minLetters = Look.Rules.songSearchLetters
    /// In UTF-16 code units, as the Worker counts.
    public static let longestPaste = Look.Rules.longestPaste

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

    public static func onArrival(_ text: String, arrived: Arrived) -> OnArrival {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard isLink(trimmed) else { return .noRow }
        if arrived == .pasted { return .bop }
        return isIsrc(trimmed) ? .isrcRow : .linkRow
    }

    /// Letters are counted as boppin.de counts them: code points, not what Swift counts as a character.
    public static func songsAskedFor(_ text: String) -> String? {
        let words = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return words.unicodeScalars.count < minLetters || isLink(words) ? nil : words
    }

    /// SwiftUI's text field tells no paste from typing, but typing puts in one character at a time and a paste more,
    /// even over a selection as long as itself.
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

    // Copies `LINK_PATTERN` in ../libs/paste/src/link-url.ts: a bare host and path is no link here, as on boppin.de.
    private static var linkPattern: Regex<(Substring, Substring)> {
        /(?i)(?:^|[\s(\[<{"'])(https?:\/\/[^\s<>"']+)/
    }

    private static let trailingPunctuation: Set<Character> = [".", ",", ";", ":", "!", "?", ")", "]", "}"]

    private static func trimTrailingPunctuation(_ raw: Substring) -> Substring {
        var end = raw.endIndex
        while end > raw.startIndex {
            let before = raw.index(before: end)
            guard trailingPunctuation.contains(raw[before]) else { break }
            end = before
        }
        return raw[..<end]
    }

    static func isLink(_ text: String) -> Bool {
        text.contains(linkPattern) || text.prefix(8).lowercased() == "spotify:" || isIsrc(text)
    }

    // Copies `linkTextIn` in ../libs/paste/src/link-url.ts.
    static func link(in text: String) -> URL? {
        text.firstMatch(of: linkPattern).flatMap {
            URL(string: String(trimTrailingPunctuation($0.output.1)))
        }
    }

    // Copies `ISRC_PATTERN` in ../libs/paste/src/isrc.ts.
    static func isIsrc(_ text: String) -> Bool {
        text.wholeMatch(of: /(?i)(?:isrc[\s:]*)?[a-z]{2}[-\s]?[a-z0-9]{3}[-\s]?\d{2}[-\s]?\d{5}/) != nil
    }
}
