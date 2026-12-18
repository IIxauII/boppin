import BoppinKit
import Testing

/// The spec's iPhone: 402 × 874 pt, its keyboard 336 pt tall with the prediction bar.
private let iPhone = PasteScreenLayout.Screen(width: 402, height: 874, top: 62, bottom: 34)
private let smallestIPhone = PasteScreenLayout.Screen(width: 375, height: 667, top: 20, bottom: 0)
private let iPhoneOnItsSide = PasteScreenLayout.Screen(width: 874, height: 402, top: 0, bottom: 21)

/// Five Suggestions of two lines each: 56 pt a row and the panel's 6 pt padding above and below.
private let fiveSuggestions = 5 * 56.0 + 12

@Test func atRestTheBoxSitsAtTheBottomAcrossTheRecordsLowerEdgeUnderTheWordmark() {
    let layout = PasteScreenLayout(screen: iPhone, bottomInset: 34)
    #expect(!layout.keyboardUp)
    #expect(layout.boxBottom == 874 - 34 - 12)
    #expect(layout.boxPadding == 12)
    #expect(layout.wordmark == .rest)
    #expect(layout.topRowShown)
    #expect(layout.record == PasteScreenLayout.Record(x: 402 - 480 * 0.7, y: 308, diameter: 480))
    let boxTop = layout.boxBottom - PasteScreenLayout.boxHeight
    #expect(layout.record.y < boxTop && boxTop < layout.record.y + layout.record.diameter)
    #expect(layout.record.y + layout.record.diameter < layout.boxBottom)
    #expect(layout.wordmarkCenter < layout.record.y)
}

@Test func withTheKeyboardUpTheBoxRidesItWholeAndTheWordmarkShrinksIntoTheTopRow() {
    let layout = PasteScreenLayout(screen: iPhone, bottomInset: 336)
    #expect(layout.keyboardUp)
    #expect(layout.boxBottom == 874 - 336 - 8)
    #expect(layout.boxPadding == 8)
    #expect(layout.wordmark == .topRow)
    #expect(layout.wordmarkCenter == 62 + 22)
    #expect(layout.suggestionsBottom == layout.boxBottom - 64 - 8)
    #expect(layout.room >= fiveSuggestions, "five Suggestions fit above the box")
}

@Test func theRecordStaysAtItsRestWhileTheKeyboardIsUp() {
    #expect(
        PasteScreenLayout(screen: iPhone, bottomInset: 336).record
            == PasteScreenLayout(screen: iPhone, bottomInset: 34).record)
}

/// A hardware keyboard shows no keyboard, or only its bar: nothing moves, the wordmark keeps its size, and the
/// Suggestions open above the resting box.
@Test func aHardwareKeyboardMovesNothingAndTheSuggestionsOpenAboveTheRestingBox() {
    let rest = PasteScreenLayout(screen: iPhone, bottomInset: 34)
    #expect(rest.suggestionsBottom == rest.boxBottom - 64 - 8)
    #expect(rest.room >= fiveSuggestions)
    let bar = PasteScreenLayout(screen: iPhone, bottomInset: 55)
    #expect(!bar.keyboardUp)
    #expect(bar.wordmark == .rest)
    #expect(bar.wordmarkCenter == rest.wordmarkCenter)
    #expect(bar.record == rest.record)
    #expect(bar.boxBottom == rest.boxBottom)
    #expect(bar.suggestionsTop == rest.suggestionsTop && bar.suggestionsBottom == rest.suggestionsBottom)
    #expect(bar.boxPadding == 874 - 55 - rest.boxBottom, "the box is padded from the bar's top down to its rest")
}

@Test func whereFiveDontFitTheBoxStaysWholeAndTheSuggestionsGetTheRoomUnderTheTopRow() {
    let layout = PasteScreenLayout(screen: smallestIPhone, bottomInset: 260)
    #expect(layout.boxBottom == 667 - 260 - 8)
    #expect(layout.boxBottom - PasteScreenLayout.boxHeight > layout.suggestionsTop)
    #expect(layout.suggestionsTop == 20 + PasteScreenLayout.topRowHeight)
    #expect(layout.room < fiveSuggestions, "the Suggestions scroll")
    #expect(layout.room > 56, "a Suggestion still shows whole")
}

@Test func onItsSideTheTopRowHidesWhileTheKeyboardIsUp() {
    let typing = PasteScreenLayout(screen: iPhoneOnItsSide, bottomInset: 200)
    #expect(typing.keyboardUp)
    #expect(typing.wordmark == .hidden)
    #expect(!typing.topRowShown)
    #expect(typing.suggestionsTop == 8)
    #expect(typing.room > 56, "the box and a Suggestion fit")
    let resting = PasteScreenLayout(screen: iPhoneOnItsSide, bottomInset: 21)
    #expect(resting.topRowShown)
    #expect(resting.wordmark == .rest)
}

@Test func theSuggestionsAreDrawnUpwardTheBestMatchNextToTheBox() {
    #expect(PasteScreenLayout.drawnUpward(["best", "second", "third"]) == ["third", "second", "best"])
}

@Test func voiceOverReadsTheSuggestionsBestMatchFirstAgainstTheOrderTheyAreDrawnIn() {
    let drawn = PasteScreenLayout.drawnUpward(["best", "second", "third", "fourth", "fifth"])
    let read = drawn.enumerated()
        .sorted {
            PasteScreenLayout.readingPriority(drawnAt: $0.offset)
                > PasteScreenLayout.readingPriority(drawnAt: $1.offset)
        }
        .map(\.element)
    #expect(read == ["best", "second", "third", "fourth", "fifth"])
}
