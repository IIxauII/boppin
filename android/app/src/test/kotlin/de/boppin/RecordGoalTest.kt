package de.boppin

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test
import kotlin.time.Duration.Companion.seconds

private const val LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"

/** The best match for "blinding" in `suggestions/words.json`. */
private const val PICKED_COVER = "https://cdn-images.dzcdn.net/images/cover/fd00ebd6d30d7253f813dba3bb1c66a9/250x250-000000-80-0-0.jpg"

/** The saved new song's cover. */
private const val BOP_COVER = "https://i.scdn.co/image/ab67616d0000b273255e131abc1410833be95673"

/** Where the record goes for what the Paste box is doing, and the label it carries there (#305, "The record"). */
class RecordGoalTest {
    private val answers = mutableListOf<CompletableDeferred<PasteOutcome>>()

    private fun TestScope.pasteBox(): PasteBox =
        PasteBox(
            this,
            makeBop = { CompletableDeferred<PasteOutcome>().also { answers += it }.await() },
            liveBop = { _, _ -> emptyFlow() },
            suggest = { Answers.suggestions("words.json") },
        )

    private fun PasteBox.goal() = RecordGoal.of(state.value)

    private fun TestScope.pickTheBestMatch(box: PasteBox) {
        for (end in 1.."blinding".length) box.changed("blinding".take(end))
        advanceTimeBy(1.seconds)
        runCurrent()
        box.pick((box.panel.value as PasteBox.Panel.Songs).songs.first())
        runCurrent()
    }

    @Test
    fun atRestTheRecordRestsWithItsOwnLabel() =
        runTest {
            assertEquals(RecordGoal(RecordGoal.Place.Rest, label = null), pasteBox().goal())
        }

    @Test
    fun aPastedLinkWaitsWithTheRecordsOwnLabelAndLandsWithTheBopsCover() =
        runTest {
            val box = pasteBox()
            box.changed(LINK)
            runCurrent()
            assertEquals(RecordGoal(RecordGoal.Place.Waiting, label = null), box.goal())
            answers.single().complete(Answers.paste("bop/answers/saved/v1/bops/new-song.json"))
            runCurrent()
            assertEquals(RecordGoal(RecordGoal.Place.Sleeve, label = BOP_COVER), box.goal())
        }

    @Test
    fun aPickedSuggestionsCoverBecomesTheLabelAtThePick() =
        runTest {
            val box = pasteBox()
            pickTheBestMatch(box)
            assertEquals(RecordGoal(RecordGoal.Place.Waiting, label = PICKED_COVER, labelTries = Look.Rules.suggestionCoverTries), box.goal())
            advanceTimeBy(2.seconds)
            runCurrent()
            assertEquals("still, once it is taking a while", RecordGoal(RecordGoal.Place.Waiting, label = PICKED_COVER, labelTries = Look.Rules.suggestionCoverTries), box.goal())
        }

    /** The pick's cover is the one already loaded, so the label doesn't blank while the bop's own loads. */
    @Test
    fun aPickedSuggestionsCoverStaysTheLabelUntilTheBopPageIsThere() =
        runTest {
            val box = pasteBox()
            pickTheBestMatch(box)
            answers.single().complete(Answers.paste("bop/answers/saved/v1/bops/new-song.json"))
            runCurrent()
            assertEquals(RecordGoal(RecordGoal.Place.Sleeve, label = PICKED_COVER, labelTries = Look.Rules.suggestionCoverTries), box.goal())
        }

    @Test
    fun aRefusalTakesThePickedCoverOffAndTheRecordBackToItsRest() =
        runTest {
            val box = pasteBox()
            pickTheBestMatch(box)
            answers.single().complete(Answers.paste("paste/answers/saved/v1/bops/look-failed.json"))
            runCurrent()
            assertEquals(RecordGoal(RecordGoal.Place.Rest, label = null), box.goal())
            box.tryAgain()
            runCurrent()
            assertEquals("the pick again", RecordGoal(RecordGoal.Place.Waiting, label = PICKED_COVER, labelTries = Look.Rules.suggestionCoverTries), box.goal())
        }

    @Test
    fun backDuringAWaitTakesThePickedCoverOffAndTheRecordBackToItsRest() =
        runTest {
            val box = pasteBox()
            pickTheBestMatch(box)
            box.back()
            assertEquals(RecordGoal(RecordGoal.Place.Rest, label = null), box.goal())
        }

    @Test
    fun backFromTheBopPageLeavesTheRecordAtItsRestWithItsOwnLabel() =
        runTest {
            val box = pasteBox()
            box.changed(LINK)
            runCurrent()
            answers.single().complete(Answers.paste("bop/answers/saved/v1/bops/new-song.json"))
            runCurrent()
            box.leftBopPage()
            assertEquals(RecordGoal(RecordGoal.Place.Rest, label = null), box.goal())
        }
}
