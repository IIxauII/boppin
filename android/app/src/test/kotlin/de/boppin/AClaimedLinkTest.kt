package de.boppin

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds

private val LINK = ClaimedLink("Ab3dE9xZ", browserOnly = false)
private val DEEZER = MusicApp("deezer", "Deezer")
private const val DEEZERS_REAL_LINK = "https://www.deezer.com/track/14408104"

/**
 * A Claimed link as the Receiver meets it on the first screen, by the test's own clock: the read, the Bop page and
 * Auto-open, or the refusal in the first screen's note. The bop is the saved known bop's read.
 */
@RunWith(RobolectricTestRunner::class)
class AClaimedLinkTest {
    private val resources = RuntimeEnvironment.getApplication().resources

    /** The share IDs read, in order. */
    private val read = mutableListOf<String>()
    private val answers = mutableListOf<CompletableDeferred<PasteOutcome>>()

    /** What the Bop page's Live links bring, when the test sends it. */
    private val live = MutableSharedFlow<Bop>()

    private val knownBop by lazy { Answers.read("bop/answers/saved/v1/bops/read/known-bop.json") as PasteOutcome.Made }
    private val missingBop by lazy { Answers.read("bop/answers/saved/v1/bops/read/no-such-bop.json") }

    /** The known bop with Deezer's link a search link, as a Re-check's read can answer before its look finds it. */
    private val lookingForDeezer by lazy {
        val bop = knownBop.bop
        PasteOutcome.Made(bop.copy(musicApps = bop.musicApps.map { if (it.id == "deezer") it.copy(url = "https://www.deezer.com/search/x", real = false) else it }), looking = true)
    }

    private fun TestScope.pasteBox(): PasteBox =
        PasteBox(
            this,
            makeBop = { awaitAnswer() },
            liveBop = { _, _ -> live },
            readBop = { id ->
                read += id
                awaitAnswer()
            },
            timeSource = testScheduler.timeSource,
        )

    private suspend fun awaitAnswer(): PasteOutcome = CompletableDeferred<PasteOutcome>().also { answers += it }.await()

    private fun TestScope.after(by: Duration) {
        advanceTimeBy(by)
        runCurrent()
    }

    /** The real links the box asked to open, collected from the start. */
    private fun TestScope.autoOpened(box: PasteBox): List<String> = mutableListOf<String>().also { opened -> backgroundScope.launch(UnconfinedTestDispatcher(testScheduler)) { box.autoOpens.collect { opened += it } } }

    @Test
    fun theWaitSaysItOpensInTheSavedMusicAppWithTheBoxEmpty() =
        runTest {
            val box = pasteBox()
            box.open(LINK, DEEZER)
            runCurrent()
            val waiting = box.state.value as PasteBox.State.Waiting
            assertEquals("Opening in Deezer", waiting.said(resources))
            assertEquals("", box.text)
            assertEquals(listOf("Ab3dE9xZ"), read)
            after(2.seconds)
            assertEquals("boppin is taking a while.", (box.state.value as PasteBox.State.Waiting).said(resources))
        }

    @Test
    fun withoutASavedMusicAppTheWaitSaysBopping() =
        runTest {
            val box = pasteBox()
            box.open(LINK, savedMusicApp = null)
            runCurrent()
            assertEquals("bopping", (box.state.value as PasteBox.State.Waiting).said(resources))
        }

    @Test
    fun aStoredRealLinkIsAutoOpenedAndTheReceiversBopPageShows() =
        runTest {
            val box = pasteBox()
            val opened = autoOpened(box)
            box.open(LINK, DEEZER)
            after(1.seconds)
            answers.single().complete(knownBop)
            runCurrent()
            assertEquals(PasteBox.State.Made(knownBop.bop, looking = false, maker = false), box.state.value)
            assertEquals(listOf(DEEZERS_REAL_LINK), opened)
        }

    @Test
    fun aRealLinkFoundByALiveLinkWithin10SecondsIsAutoOpenedOnce() =
        runTest {
            val box = pasteBox()
            val opened = autoOpened(box)
            box.open(LINK, DEEZER)
            after(1.seconds)
            answers.single().complete(lookingForDeezer)
            after(8.9.seconds)
            assertEquals(emptyList<String>(), opened)
            live.emit(knownBop.bop)
            live.emit(knownBop.bop)
            runCurrent()
            assertEquals(listOf(DEEZERS_REAL_LINK), opened)
            assertEquals(knownBop.bop, (box.state.value as PasteBox.State.Made).bop)
            box.leftBopPage()
        }

    @Test
    fun aRealLinkFoundAt10SecondsOrLaterShowsTheBopPageAlone() =
        runTest {
            val box = pasteBox()
            val opened = autoOpened(box)
            box.open(LINK, DEEZER)
            after(1.seconds)
            answers.single().complete(lookingForDeezer)
            after(9.seconds)
            live.emit(knownBop.bop)
            runCurrent()
            assertEquals(emptyList<String>(), opened)
            assertEquals(knownBop.bop, (box.state.value as PasteBox.State.Made).bop)
            box.leftBopPage()
        }

    /**
     * Leaving boppin cancels nothing (`../libs/bop/cases/auto-open.json`): a real link the Bop page takes once the
     * Receiver came back, within 10 s of the read, is opened. The page takes no Live link while boppin is out of sight
     * (`LiveLinksTest`), so here it comes when they are back.
     */
    @Test
    fun aRealLinkTakenAfterTheReceiverCameBackIsStillAutoOpened() =
        runTest {
            val box = pasteBox()
            val opened = autoOpened(box)
            box.open(LINK, DEEZER)
            after(1.seconds)
            answers.single().complete(lookingForDeezer)
            after(6.seconds)
            live.emit(knownBop.bop)
            runCurrent()
            assertEquals(listOf(DEEZERS_REAL_LINK), opened)
            box.leftBopPage()
        }

    /** A stored link whose read ended while boppin was out of sight, where nothing takes what Auto-open picked. */
    @Test
    fun aStoredRealLinkTakenOnComingBackWithin10SecondsIsAutoOpened() =
        runTest {
            val box = pasteBox()
            box.open(LINK, DEEZER)
            after(1.seconds)
            answers.single().complete(knownBop)
            after(8.9.seconds)
            val opened = autoOpened(box)
            runCurrent()
            assertEquals(listOf(DEEZERS_REAL_LINK), opened)
        }

    @Test
    fun aStoredRealLinkTakenOnComingBackAt10SecondsOrLaterShowsTheBopPageAlone() =
        runTest {
            val box = pasteBox()
            box.open(LINK, DEEZER)
            after(1.seconds)
            answers.single().complete(knownBop)
            after(9.seconds)
            val opened = autoOpened(box)
            runCurrent()
            assertEquals(emptyList<String>(), opened)
            assertEquals(knownBop.bop, (box.state.value as PasteBox.State.Made).bop)
        }

    @Test
    fun withoutASavedMusicAppNothingIsAutoOpened() =
        runTest {
            val box = pasteBox()
            val opened = autoOpened(box)
            box.open(LINK, savedMusicApp = null)
            runCurrent()
            answers.single().complete(knownBop)
            runCurrent()
            assertEquals(PasteBox.State.Made(knownBop.bop, looking = false, maker = false), box.state.value)
            assertEquals(emptyList<String>(), opened)
        }

    /** `?music-app`, `?made` or `?show`, which Android 14 and lower open here: the Bop page, and nothing else. */
    @Test
    fun anAddressWithItsBrowserMeaningEndsOnTheBopPageWithNoAutoOpen() =
        runTest {
            val box = pasteBox()
            val opened = autoOpened(box)
            box.open(checkNotNull(ClaimedLink.of("https://boppin.de/s/Ab3dE9xZ?music-app=apple")), DEEZER)
            runCurrent()
            assertEquals("bopping", (box.state.value as PasteBox.State.Waiting).said(resources))
            answers.single().complete(knownBop)
            runCurrent()
            assertEquals(PasteBox.State.Made(knownBop.bop, looking = false, maker = false), box.state.value)
            assertEquals(emptyList<String>(), opened)
        }

    @Test
    fun aMissingBopIsHandedToTheFirstScreensNoteWithItsHintAndNoTryAgain() =
        runTest {
            val box = pasteBox()
            box.open(LINK, DEEZER)
            after(1.seconds)
            answers.single().complete(missingBop)
            runCurrent()
            val refused = box.state.value as PasteBox.State.Refused
            assertEquals(
                "That boppin link doesn't exist any more. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link.",
                Texts.says(refused.refusal, resources),
            )
            assertTrue("the note waits for the record to fly back", refused.claimedLink)
            assertFalse(box.canTryAgain)
            assertEquals("", box.text)
            box.tryAgain()
            runCurrent()
            assertEquals(listOf("Ab3dE9xZ"), read)
        }

    @Test
    fun noConnectionOffersTryAgainWhichOpensTheLinkAgainAndAutoOpens() =
        runTest {
            val box = pasteBox()
            val opened = autoOpened(box)
            box.open(LINK, DEEZER)
            runCurrent()
            answers.single().complete(PasteOutcome.Refused(Refusal.noConnection))
            runCurrent()
            assertTrue(box.canTryAgain)
            box.tryAgain()
            runCurrent()
            assertEquals("Opening in Deezer", (box.state.value as PasteBox.State.Waiting).said(resources))
            assertEquals(listOf("Ab3dE9xZ", "Ab3dE9xZ"), read)
            answers.last().complete(knownBop)
            runCurrent()
            assertEquals(listOf(DEEZERS_REAL_LINK), opened)
        }

    @Test
    fun at10SecondsTheWaitGivesUpWithThePastesWordsAndTryAgain() =
        runTest {
            val box = pasteBox()
            box.open(LINK, DEEZER)
            after(Wait.GIVE_UP - 100.milliseconds)
            assertTrue(box.state.value is PasteBox.State.Waiting)
            after(100.milliseconds)
            val refused = box.state.value as PasteBox.State.Refused
            assertEquals("A music service isn't answering right now. Try again in a minute.", Texts.says(refused.refusal, resources))
            assertTrue(box.canTryAgain)
        }

    @Test
    fun aBopAfterTheGiveUpIsDropped() =
        runTest {
            val box = pasteBox()
            val opened = autoOpened(box)
            box.open(LINK, DEEZER)
            after(Wait.GIVE_UP)
            answers.single().complete(knownBop)
            after(1.seconds)
            assertTrue(box.state.value is PasteBox.State.Refused)
            assertEquals(emptyList<String>(), opened)
        }

    @Test
    fun backDuringTheWaitEndsItWithNoNoteAndDropsALateBop() =
        runTest {
            val box = pasteBox()
            val opened = autoOpened(box)
            box.open(LINK, DEEZER)
            after(3.seconds)
            box.back()
            assertEquals(PasteBox.State.Ready, box.state.value)
            assertEquals("", box.text)
            answers.single().complete(knownBop)
            after(1.seconds)
            assertEquals(PasteBox.State.Ready, box.state.value)
            assertEquals(emptyList<String>(), opened)
        }

    @Test
    fun aClaimedLinkTakesThePlaceOfAPasteInFlightAndEmptiesTheBox() =
        runTest {
            val box = pasteBox()
            box.changed("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")
            after(1.seconds)
            box.open(LINK, savedMusicApp = null)
            runCurrent()
            assertEquals("", box.text)
            answers.first().complete(PasteOutcome.Refused(Refusal.noConnection))
            runCurrent()
            assertTrue(box.state.value is PasteBox.State.Waiting)
            answers.last().complete(knownBop)
            runCurrent()
            assertEquals(PasteBox.State.Made(knownBop.bop, looking = false, maker = false), box.state.value)
        }

    @Test
    fun aClaimedLinkTakesThePlaceOfABopPage() =
        runTest {
            val box = pasteBox()
            box.open(LINK, savedMusicApp = null)
            runCurrent()
            answers.single().complete(knownBop)
            runCurrent()
            box.open(ClaimedLink("Zz9yX8wV", browserOnly = false), savedMusicApp = null)
            runCurrent()
            assertTrue(box.state.value is PasteBox.State.Waiting)
            assertEquals(listOf("Ab3dE9xZ", "Zz9yX8wV"), read)
        }
}
