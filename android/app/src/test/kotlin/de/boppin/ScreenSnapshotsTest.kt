package de.boppin

import android.content.Context
import android.content.pm.verify.domain.DomainVerificationUserState.DOMAIN_STATE_VERIFIED
import android.graphics.Bitmap
import android.view.ViewGroup
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isOn
import androidx.compose.ui.test.isToggleable
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeUp
import androidx.compose.ui.unit.Density
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import java.io.File
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.emptyFlow
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

private const val PHONE_LIGHT = "en-rUS-w411dp-h923dp-port-notnight-420dpi"
private const val PHONE_DARK = "en-rUS-w411dp-h923dp-port-night-420dpi"
private const val WIDE_LIGHT = "en-rUS-w1280dp-h800dp-land-notnight-xhdpi"
private const val PHONE_LIGHT_DE = "de-rDE-w411dp-h923dp-port-notnight-420dpi"
private const val PHONE_DARK_DE = "de-rDE-w411dp-h923dp-port-night-420dpi"

private const val PHONE_STATUS_BAR_PX = 142
private const val PHONE_NAV_BAR_PX = 63
private const val PHONE_KEYBOARD_PX = 866
private const val WIDE_STATUS_BAR_PX = 48
private const val WIDE_NAV_BAR_PX = 48

private data class Pass(
    val theme: String,
    val language: String,
    val wide: Boolean = false,
    val largestText: Boolean = false
) {
    val statusBarPx: Int get() = if (wide) WIDE_STATUS_BAR_PX else PHONE_STATUS_BAR_PX
    val navBarPx: Int get() = if (wide) WIDE_NAV_BAR_PX else PHONE_NAV_BAR_PX
    val fontScale: Float get() = if (largestText) 2f else 1f
}

@OptIn(ExperimentalTestApi::class)
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = PHONE_LIGHT)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class ScreenSnapshotsTest {
    @get:Rule(order = 0)
    val animationsOff = AnimationsOff()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val app get() = RuntimeEnvironment.getApplication()
    private val scopes = mutableListOf<CoroutineScope>()
    private var slot by mutableIntStateOf(0)
    private var fontScale by mutableStateOf(1f)
    private var body by mutableStateOf<@Composable () -> Unit>({})
    private var hostMounted = false

    @Before
    fun holdScreensStill() {
        screensRunOverride = true
        screensRunShowsNoCover = false
    }

    @After
    fun restore() {
        scopes.forEach { it.cancel() }
        scopes.clear()
        screensRunShowsNoCover = false
        screensRunOverride = null
    }

    @Test
    @Config(qualifiers = PHONE_LIGHT)
    fun lightEnglish() {
        val pass = Pass(theme = "light", language = "en")
        val taken = captureEnglishMatrix(pass, includeSettings = true, includeListing = true)
        assertEquals(
            setOf(
                "android-paste-box-light.png",
                "android-paste-box-wait-light.png",
                "android-paste-box-wait-pick-light.png",
                "android-paste-box-refusal-light.png",
                "android-paste-box-refusal-try-again-light.png",
                "android-paste-box-suggestions-light.png",
                "android-bop-page-maker-light.png",
                "android-bop-page-receiver-light.png",
                "android-bop-page-more-apps-light.png",
                "android-claimed-link-waiting-light.png",
                "android-claimed-link-refused-no-connection-light.png",
                "android-claimed-link-refused-missing-bop-light.png",
                "android-settings-light.png",
                "android-settings-open-links-in-light.png",
                "android-first-open-how-to-share-en-light.png",
                "android-first-open-where-links-open-en-light.png",
                "android-first-open-sent-a-song-en-light.png",
                "android-how-to-share-en-light.png",
                "android-next-time-light.png",
                "android-settings-links-allow-en-light.png",
                "android-settings-links-some-missing-en-light.png",
                "android-settings-links-on-en-light.png",
                "android-share-entry-wait-light.png",
                "android-share-entry-refusal-light.png",
                "android-share-entry-refusal-try-again-light.png",
                "android-open-in-my-music-app-wait-light.png",
                "android-open-in-my-music-app-refusal-light.png",
                "android-open-in-my-music-app-refusal-try-again-light.png",
                "android-listing-song-search-en-light.png",
                "android-listing-bop-page-en-light.png"
            ),
            taken
        )
    }

    @Test
    @Config(qualifiers = PHONE_DARK)
    fun darkEnglish() {
        val pass = Pass(theme = "dark", language = "en")
        val taken = captureEnglishMatrix(pass, includeSettings = true, includeListing = false)
        assertEquals(28, taken.size)
        assertTrue(taken.all { it.endsWith("-dark.png") })
    }

    @Test
    @Config(qualifiers = WIDE_LIGHT)
    fun wideLight() {
        val pass = Pass(theme = "light", language = "en", wide = true)
        val width = compose.activity.resources.configuration.screenWidthDp
        assertTrue("wide window is $width dp, under $TWO_COLUMNS_FROM", width >= TWO_COLUMNS_FROM.value)
        val taken = captureWideMatrix(pass)
        assertEquals(
            setOf(
                "android-paste-box-wide-light.png",
                "android-paste-box-wait-wide-light.png",
                "android-paste-box-wait-pick-wide-light.png",
                "android-bop-page-maker-wide-light.png",
                "android-bop-page-receiver-wide-light.png",
                "android-claimed-link-waiting-wide-light.png"
            ),
            taken
        )
    }

    @Test
    @Config(qualifiers = PHONE_LIGHT)
    fun largestTextEnglish() {
        val pass = Pass(theme = "light", language = "en", largestText = true)
        val taken = captureEnglishMatrix(pass, includeSettings = false, includeListing = false)
        assertEquals(26, taken.size)
        assertTrue(taken.all { it.endsWith("-largest-text-light.png") })
    }

    @Test
    @Config(qualifiers = PHONE_LIGHT_DE)
    fun lightGerman() {
        val pass = Pass(theme = "light", language = "de")
        val taken = captureGermanMatrix(pass, includeListing = true)
        assertEquals(
            setOf(
                "android-first-open-how-to-share-de-light.png",
                "android-first-open-where-links-open-de-light.png",
                "android-first-open-sent-a-song-de-light.png",
                "android-how-to-share-de-light.png",
                "android-settings-links-allow-de-light.png",
                "android-settings-links-some-missing-de-light.png",
                "android-settings-links-on-de-light.png",
                "android-settings-links-none-saved-de-light.png",
                "android-listing-song-search-de-light.png",
                "android-listing-bop-page-de-light.png"
            ),
            taken
        )
    }

    @Test
    @Config(qualifiers = PHONE_DARK_DE)
    fun darkGerman() {
        val pass = Pass(theme = "dark", language = "de")
        val taken = captureGermanMatrix(pass, includeListing = false)
        assertEquals(8, taken.size)
        assertTrue(taken.all { it.endsWith("-de-dark.png") })
    }

    @Test
    @Config(qualifiers = PHONE_LIGHT_DE)
    fun largestTextGerman() {
        val pass = Pass(theme = "light", language = "de", largestText = true)
        val taken = captureGermanMatrix(pass, includeListing = false)
        assertEquals(8, taken.size)
        assertTrue(taken.all { it.endsWith("-de-largest-text-light.png") })
    }

    private fun captureWideMatrix(pass: Pass): Set<String> {
        val taken = mutableSetOf<String>()
        taken += capturePasteBox(pass)
        taken += capturePasteBoxWait(pass)
        taken += capturePasteBoxWaitPick(pass)
        taken += captureBopPageMaker(pass)
        taken += captureBopPageReceiver(pass)
        taken += captureClaimedLinkWaiting(pass)
        return taken
    }

    private fun captureEnglishMatrix(pass: Pass, includeSettings: Boolean, includeListing: Boolean): Set<String> {
        assertLocale(pass.language)
        val taken = mutableSetOf<String>()
        taken += captureWideMatrix(pass)
        taken += capturePasteBoxRefusal(pass)
        taken += capturePasteBoxRefusalTryAgain(pass)
        taken += capturePasteBoxSuggestions(pass)
        taken += captureBopPageMoreApps(pass)
        taken += captureClaimedLinkRefusedNoConnection(pass)
        taken += captureClaimedLinkRefusedMissingBop(pass)
        if (includeSettings) {
            taken += captureSettings(pass)
            taken += captureSettingsOpenLinksIn(pass)
        }
        taken += captureFirstOpenSlides(pass)
        taken += captureHowToShare(pass)
        taken += captureNextTime(pass)
        taken += captureCatchingAllow(pass)
        taken += captureCatchingSomeMissing(pass)
        taken += captureCatchingOn(pass)
        taken += captureShareEntryWait(pass)
        taken += captureShareEntryRefusal(pass)
        taken += captureShareEntryRefusalTryAgain(pass)
        taken += captureOpenInMyMusicAppWait(pass)
        taken += captureOpenInMyMusicAppRefusal(pass)
        taken += captureOpenInMyMusicAppRefusalTryAgain(pass)
        if (includeListing) taken += captureListing(pass)
        return taken
    }

    private fun captureGermanMatrix(pass: Pass, includeListing: Boolean): Set<String> {
        assertLocale(pass.language)
        val taken = mutableSetOf<String>()
        taken += captureFirstOpenSlides(pass)
        taken += captureHowToShare(pass)
        taken += captureCatchingAllow(pass)
        taken += captureCatchingSomeMissing(pass)
        taken += captureCatchingOn(pass)
        taken += captureCatchingNoneSaved(pass)
        if (includeListing) taken += captureListing(pass)
        return taken
    }

    private fun capturePasteBox(pass: Pass): String {
        val box = pasteBox()
        showPasteScreen(pass, box)
        compose.onNodeWithContentDescription(Boppin.NAME).assertIsDisplayed()
        return snap(pass, "paste-box")
    }

    private fun capturePasteBoxWait(pass: Pass): String {
        val box = pasteBox(makeBop = { awaitCancellation() })
        showPasteScreen(pass, box)
        compose.runOnIdle { box.changed("https://stand-in.test/bop/v1/bops/answers-after-20-s") }
        compose.waitUntilAtLeastOneExists(hasContentDescription("bopping"), 5_000)
        return snap(pass, "paste-box-wait")
    }

    private fun capturePasteBoxWaitPick(pass: Pass): String {
        val box = pasteBox(makeBop = { awaitCancellation() }, suggest = { Fixtures.slowSuggestions })
        showPasteScreen(pass, box)
        compose.runOnIdle {
            box.changed("stand-in.test/paste/v1/suggestions/slow")
            box.submit()
        }
        compose.waitUntilAtLeastOneExists(hasText("Never Gonna Give You Up"), 5_000)
        compose.onNodeWithText("Never Gonna Give You Up").performClick()
        compose.waitUntilAtLeastOneExists(hasContentDescription("bopping"), 5_000)
        return snap(pass, "paste-box-wait-pick")
    }

    private fun capturePasteBoxRefusal(pass: Pass): String {
        val box = pasteBox(makeBop = { Fixtures.notASourceMusicApp })
        showPasteScreen(pass, box)
        compose.runOnIdle { box.changed("https://stand-in.test/paste/v1/bops/not-a-source-music-app") }
        compose.waitUntilAtLeastOneExists(hasText("Tidal links", substring = true), 5_000)
        return snap(pass, "paste-box-refusal")
    }

    private fun capturePasteBoxRefusalTryAgain(pass: Pass): String {
        val box = pasteBox(makeBop = { Fixtures.lookFailed })
        showPasteScreen(pass, box)
        compose.runOnIdle { box.changed("https://stand-in.test/paste/v1/bops/look-failed") }
        compose.waitUntilAtLeastOneExists(hasText("Try again"), 5_000)
        return snap(pass, "paste-box-refusal-try-again")
    }

    private fun capturePasteBoxSuggestions(pass: Pass): String {
        val box = pasteBox(suggest = { Fixtures.vangelisBlade })
        showPasteScreen(pass, box, imePx = PHONE_KEYBOARD_PX)
        compose.onNodeWithTag("paste-box").performClick()
        compose.runOnIdle {
            box.changed("vangelis blade")
            box.submit()
        }
        compose.waitUntilAtLeastOneExists(hasText("Blade Runner Blues"), 5_000)
        return snap(pass, "paste-box-suggestions")
    }

    private fun captureBopPageMaker(pass: Pass): String {
        val box = pasteBox(makeBop = { Fixtures.newSong })
        showPasteScreen(pass, box)
        compose.runOnIdle { box.changed("https://stand-in.test/bop/v1/bops/new-song") }
        compose.waitUntilAtLeastOneExists(hasText("Never Gonna Give You Up"), 5_000)
        compose.waitUntilDoesNotExist(hasTestTag("paste-box"), 5_000)
        return snap(pass, "bop-page-maker")
    }

    private fun captureBopPageReceiver(pass: Pass): String {
        val box = pasteBox(readBop = { Fixtures.knownBop })
        showPasteScreen(pass, box)
        compose.runOnIdle { box.open(ClaimedLink("Ab3dE9xZ", neverAutoOpens = false), savedMusicApp = null) }
        compose.waitUntilAtLeastOneExists(hasText("Never Gonna Give You Up"), 5_000)
        compose.waitUntilDoesNotExist(hasTestTag("claimed-link"), 5_000)
        return snap(pass, "bop-page-receiver")
    }

    private fun captureBopPageMoreApps(pass: Pass): String {
        val box = pasteBox(makeBop = { Fixtures.unknownMusicApp })
        showPasteScreen(pass, box)
        compose.runOnIdle { box.changed("https://stand-in.test/bop/v1/bops/unknown-music-app") }
        compose.waitUntilAtLeastOneExists(hasContentDescription("Open in Napster"), 5_000)
        compose.onNodeWithText("More apps").performScrollTo().performClick()
        compose.waitUntilAtLeastOneExists(hasContentDescription("Open in Deezer"), 5_000)
        compose.onNodeWithText("Privacy and terms").performScrollTo()
        compose.onNode(hasScrollAction()).performTouchInput { swipeUp() }
        return snap(pass, "bop-page-more-apps")
    }

    private fun captureClaimedLinkWaiting(pass: Pass): String {
        val box = pasteBox(readBop = { awaitCancellation() })
        showPasteScreen(pass, box)
        compose.runOnIdle { box.open(ClaimedLink("HeldRead", neverAutoOpens = false), savedMusicApp = null) }
        compose.waitUntilAtLeastOneExists(hasContentDescription("bopping"), 5_000)
        return snap(pass, "claimed-link-waiting")
    }

    private fun captureClaimedLinkRefusedNoConnection(pass: Pass): String {
        val box = pasteBox(readBop = { PasteOutcome.Refused(Refusal.noConnection) })
        showPasteScreen(pass, box)
        compose.runOnIdle { box.open(ClaimedLink("NoAnswer", neverAutoOpens = false), savedMusicApp = null) }
        compose.waitUntilAtLeastOneExists(hasText("Try again"), 5_000)
        compose.waitUntilDoesNotExist(hasTestTag("claimed-link"), 5_000)
        return snap(pass, "claimed-link-refused-no-connection")
    }

    private fun captureClaimedLinkRefusedMissingBop(pass: Pass): String {
        val box = pasteBox(readBop = { Fixtures.noSuchBop })
        showPasteScreen(pass, box)
        compose.runOnIdle { box.open(ClaimedLink("AAAAAAAA", neverAutoOpens = false), savedMusicApp = null) }
        compose.waitUntilAtLeastOneExists(
            hasText("That boppin link doesn't exist any more.", substring = true),
            5_000
        )
        compose.waitUntilDoesNotExist(hasTestTag("claimed-link"), 5_000)
        return snap(pass, "claimed-link-refused-missing-bop")
    }

    private fun captureSettings(pass: Pass): String {
        showSettings(pass, saved = null, added = emptySet())
        compose.onNode(hasText("Open links in")).assertIsDisplayed()
        compose.onNode(hasText("Privacy and terms")).assertIsDisplayed()
        return snap(pass, "settings")
    }

    private fun captureSettingsOpenLinksIn(pass: Pass): String {
        showSettings(pass, saved = null, added = emptySet(), picking = true)
        compose.waitUntilAtLeastOneExists(hasText("Tidal"), 5_000)
        return snap(pass, "settings-open-links-in")
    }

    private fun captureFirstOpenSlides(pass: Pass): List<String> {
        resetPrefs(slidesShown = false)
        val saved = SavedMusicApp(app)
        val firstOpen = FirstOpen(app, saved)
        val musicApps = MusicAppsList(testScope(), saved) { Fixtures.musicApps }
        showMainSurface(pass) {
            FirstOpenSlides(firstOpen, musicApps, setUpCatching = {}, done = {})
        }
        compose.waitUntilAtLeastOneExists(hasText(text(R.string.howToShare)), 5_000)
        val slide1 = snap(pass, "first-open-how-to-share-${pass.language}")
        compose.onNodeWithText(text(R.string.next)).performClick()
        compose.waitUntilAtLeastOneExists(hasText("Deezer"), 5_000)
        val slide2 = snap(pass, "first-open-where-links-open-${pass.language}")
        compose.onNodeWithText("Deezer").performScrollTo().performClick()
        compose.waitUntilAtLeastOneExists(hasText(text(R.string.sentASongTitle)), 5_000)
        val slide3 = snap(pass, "first-open-sent-a-song-${pass.language}")
        return listOf(slide1, slide2, slide3)
    }

    private fun captureHowToShare(pass: Pass): String {
        resetPrefs()
        showMainSurface(pass) { HowToShareAlone(openCatchingSetting = {}, done = {}) }
        compose.waitUntilAtLeastOneExists(hasText(text(R.string.done)), 5_000)
        compose.onNode(hasText(text(R.string.catchingTitle), substring = true)).performScrollTo()
        return snap(pass, "how-to-share-${pass.language}")
    }

    private fun captureNextTime(pass: Pass): String {
        resetPrefs()
        val saved = SavedMusicApp(app)
        val firstOpen = FirstOpen(app, saved)
        val bop = Fixtures.newSongBop
        firstOpen.showing(bop.id)
        firstOpen.opened(DEEZER)
        firstOpen.wentAway()
        firstOpen.cameBack()
        showMainSurface(pass) {
            BopPage(bop, maker = true, saved = null, openHowToShare = {}, opened = {}) {
                NextTimeCard(firstOpen)
            }
        }
        compose.waitUntilAtLeastOneExists(hasText("Go straight to Deezer next time?"), 5_000)
        return snap(pass, "next-time")
    }

    private fun captureCatchingAllow(pass: Pass): String {
        showSettings(pass, saved = DEEZER, added = emptySet())
        compose.onNode(hasText(text(R.string.catchingTitle)) and isToggleable()).performClick()
        compose.waitUntilAtLeastOneExists(hasText(text(R.string.catchingAddAll)), 5_000)
        return snap(pass, "settings-links-allow-${pass.language}")
    }

    private fun captureCatchingSomeMissing(pass: Pass): String {
        showSettings(pass, saved = DEEZER, added = MusicAppLinkHosts.BY_MUSIC_APP.getValue("apple").toSet())
        compose.onNodeWithText(text(R.string.catchingAddMissing)).performScrollTo().assertIsDisplayed()
        return snap(pass, "settings-links-some-missing-${pass.language}")
    }

    private fun captureCatchingOn(pass: Pass): String {
        showSettings(pass, saved = DEEZER, added = everyLinkHost - "music.youtube.com")
        compose.onNode(isToggleable() and isOn()).assertIsDisplayed()
        return snap(pass, "settings-links-on-${pass.language}")
    }

    private fun captureCatchingNoneSaved(pass: Pass): String {
        showSettings(pass, saved = null, added = emptySet())
        compose.onNode(hasText(text(R.string.catchingTitle)) and isToggleable()).assertIsNotEnabled()
        return snap(pass, "settings-links-none-saved-${pass.language}")
    }

    private fun captureShareEntryWait(pass: Pass): String {
        showShareCard(pass) { ShareCard(ShareEntry.State.Waiting(takingAWhile = false), tryAgain = {}, close = {}) }
        compose.onNodeWithTag("record").assertIsDisplayed()
        return snap(pass, "share-entry-wait")
    }

    private fun captureShareEntryRefusal(pass: Pass): String {
        showShareCard(pass) {
            ShareCard(ShareEntry.State.Refused(Fixtures.notASourceMusicAppRefusal), tryAgain = {}, close = {})
        }
        compose.waitUntilAtLeastOneExists(hasText("Tidal links can't be converted yet."), 5_000)
        return snap(pass, "share-entry-refusal")
    }

    private fun captureShareEntryRefusalTryAgain(pass: Pass): String {
        showShareCard(pass) {
            ShareCard(ShareEntry.State.Refused(Fixtures.lookFailedRefusal), tryAgain = {}, close = {})
        }
        compose.waitUntilAtLeastOneExists(hasText("Try again"), 5_000)
        return snap(pass, "share-entry-refusal-try-again")
    }

    private fun captureOpenInMyMusicAppWait(pass: Pass): String {
        showShareCard(pass) {
            ShareCard(SendingOn.State.Waiting(DEEZER, takingAWhile = false), tryAgain = {}, close = {})
        }
        compose.onNodeWithTag("record").assertIsDisplayed()
        return snap(pass, "open-in-my-music-app-wait")
    }

    private fun captureOpenInMyMusicAppRefusal(pass: Pass): String {
        showShareCard(pass) {
            ShareCard(SendingOn.State.Refused(Fixtures.notASourceMusicAppRefusal), tryAgain = {}, close = {})
        }
        compose.waitUntilAtLeastOneExists(hasText("Tidal links can't be converted yet."), 5_000)
        return snap(pass, "open-in-my-music-app-refusal")
    }

    private fun captureOpenInMyMusicAppRefusalTryAgain(pass: Pass): String {
        showShareCard(pass) {
            ShareCard(SendingOn.State.Refused(Fixtures.lookFailedRefusal), tryAgain = {}, close = {})
        }
        compose.waitUntilAtLeastOneExists(hasText("Try again"), 5_000)
        return snap(pass, "open-in-my-music-app-refusal-try-again")
    }

    private fun captureListing(pass: Pass): List<String> {
        screensRunShowsNoCover = true
        return try {
            val searchBox = pasteBox(suggest = { Fixtures.vangelisBlade })
            showPasteScreen(pass, searchBox)
            compose.runOnIdle {
                searchBox.changed("vangelis blade")
                searchBox.submit()
            }
            compose.waitUntilAtLeastOneExists(hasText("Blade Runner Blues"), 5_000)
            val songSearch = snap(pass, "listing-song-search-${pass.language}")

            val bopBox = pasteBox(makeBop = { Fixtures.storeListingSong })
            showPasteScreen(pass, bopBox)
            compose.runOnIdle { bopBox.changed("https://stand-in.test/bop/v1/bops/store-listing-song") }
            compose.waitUntilAtLeastOneExists(hasText("Blade Runner Blues"), 5_000)
            compose.waitUntilDoesNotExist(hasTestTag("paste-box"), 5_000)
            compose.onNodeWithText(text(R.string.moreMusicApps)).performScrollTo()
            val bopPage = snap(pass, "listing-bop-page-${pass.language}")
            listOf(songSearch, bopPage)
        } finally {
            screensRunShowsNoCover = false
        }
    }

    private fun showPasteScreen(pass: Pass, box: PasteBox, imePx: Int = 0) {
        resetPrefs()
        val settings = SettingsModel(app) { Fixtures.musicApps }
        showMainSurface(pass, imePx) { PasteScreen(box, settings) }
    }

    private fun showSettings(pass: Pass, saved: MusicApp?, added: Set<String>, picking: Boolean = false) {
        resetPrefs()
        val savedMusicApp = SavedMusicApp(app)
        if (saved != null) savedMusicApp.save(saved)
        val musicApps = MusicAppsList(testScope(), savedMusicApp) { Fixtures.musicApps }
        val pickingState = mutableStateOf(picking)
        showMainSurface(pass) {
            SettingsScreen(
                savedMusicApp,
                musicApps,
                onBack = {},
                pickingAMusicApp = pickingState,
                readOpenByDefault = { openByDefault(added, YOUTUBE_MUSIC_LINK) }
            )
        }
    }

    private fun showMainSurface(pass: Pass, imePx: Int = 0, content: @Composable () -> Unit) {
        mount(pass, imePx) {
            BoppinTheme {
                Surface(
                    modifier = Modifier.fillMaxSize().paperGrain(),
                    color = Color.Transparent,
                    contentColor = MaterialTheme.colorScheme.onBackground,
                    content = content
                )
            }
        }
    }

    private fun showShareCard(pass: Pass, content: @Composable () -> Unit) {
        resetPrefs()
        mount(pass, imePx = 0) { BoppinTheme(content = content) }
    }

    private fun mount(pass: Pass, imePx: Int, content: @Composable () -> Unit) {
        fontScale = pass.fontScale
        body = content
        slot++
        if (!hostMounted) {
            hostMounted = true
            compose.setContent {
                val base = LocalDensity.current
                CompositionLocalProvider(LocalDensity provides Density(base.density, fontScale)) {
                    key(slot) { body() }
                }
            }
        }
        compose.waitForIdle()
        dispatchInsets(pass.statusBarPx, pass.navBarPx, imePx)
    }

    private fun dispatchInsets(statusBarPx: Int, navBarPx: Int, imePx: Int) {
        compose.runOnUiThread {
            val content = compose.activity.findViewById<ViewGroup>(android.R.id.content).getChildAt(0)
            val insets =
                WindowInsetsCompat.Builder()
                    .setInsets(WindowInsetsCompat.Type.statusBars(), Insets.of(0, statusBarPx, 0, 0))
                    .setVisible(WindowInsetsCompat.Type.statusBars(), statusBarPx > 0)
                    .setInsets(WindowInsetsCompat.Type.navigationBars(), Insets.of(0, 0, 0, navBarPx))
                    .setVisible(WindowInsetsCompat.Type.navigationBars(), navBarPx > 0)
                    .setInsets(WindowInsetsCompat.Type.ime(), Insets.of(0, 0, 0, imePx))
                    .setVisible(WindowInsetsCompat.Type.ime(), imePx > 0)
                    .build()
            ViewCompat.dispatchApplyWindowInsets(content, insets)
        }
        compose.waitForIdle()
    }

    private fun snap(pass: Pass, screen: String): String {
        compose.waitForIdle()
        val name =
            listOfNotNull(
                "android",
                screen,
                "wide".takeIf { pass.wide },
                "largest-text".takeIf { pass.largestText },
                pass.theme
            ).joinToString("-") + ".png"
        val folder = File(snapshotsRoot(), if (pass.largestText) "looked-at" else "screens").apply { mkdirs() }
        val file = File(folder, name)
        val bitmap = compose.onRoot().captureToImage().asAndroidBitmap()
        assertTrue("$name has empty size ${bitmap.width}x${bitmap.height}", bitmap.width > 0 && bitmap.height > 0)
        file.outputStream().use {
            assertTrue("failed to write $name", bitmap.compress(Bitmap.CompressFormat.PNG, 100, it))
        }
        bitmap.recycle()
        assertTrue("$name is empty", file.length() > 8)
        return name
    }

    private fun snapshotsRoot(): File =
        File(checkNotNull(System.getProperty("boppin.snapshotsDir")) { "no boppin.snapshotsDir" })

    private fun pasteBox(
        makeBop: suspend (String) -> PasteOutcome = { Fixtures.newSong },
        suggest: suspend (String) -> SuggestionsOutcome = { SuggestionsOutcome.Songs(emptyList()) },
        readBop: suspend (String) -> PasteOutcome = { PasteOutcome.Refused(Refusal.noConnection) }
    ): PasteBox = PasteBox(
        testScope(),
        makeBop = makeBop,
        liveBop = { _, _ -> emptyFlow() },
        suggest = suggest,
        readBop = readBop
    )

    private fun testScope(): CoroutineScope =
        CoroutineScope(Dispatchers.Unconfined + SupervisorJob()).also { scopes += it }

    private fun resetPrefs(slidesShown: Boolean = true) {
        for (file in listOf("first-open", "saved-music-app", "catching")) {
            app.getSharedPreferences(file, Context.MODE_PRIVATE).edit().clear().commit()
        }
        if (slidesShown) FirstOpen(app, SavedMusicApp(app)).slidesOpened()
    }

    private fun assertLocale(language: String) {
        val shown = compose.activity.resources.configuration.locales[0].language
        assertEquals("snapshot locale", language, shown)
    }

    private fun text(id: Int): String = compose.activity.getString(id)

    private object Fixtures {
        val musicApps by lazy { Answers.musicApps() }
        val newSong by lazy { Answers.paste("bop/answers/saved/v1/bops/new-song.json") }
        val newSongBop by lazy { (newSong as PasteOutcome.Made).bop }
        val storeListingSong by lazy { Answers.paste("bop/answers/saved/v1/bops/store-listing-song.json") }
        val unknownMusicApp by lazy { Answers.paste("bop/answers/by-hand/v1/bops/unknown-music-app.json") }
        val knownBop by lazy { Answers.read("bop/answers/saved/v1/bops/read/known-bop.json") }
        val noSuchBop by lazy { Answers.read("bop/answers/saved/v1/bops/read/no-such-bop.json") }
        val notASourceMusicApp by lazy { Answers.paste("paste/answers/saved/v1/bops/not-a-source-music-app.json") }
        val notASourceMusicAppRefusal by lazy { (notASourceMusicApp as PasteOutcome.Refused).refusal }
        val lookFailed by lazy { Answers.paste("paste/answers/saved/v1/bops/look-failed.json") }
        val lookFailedRefusal by lazy { (lookFailed as PasteOutcome.Refused).refusal }
        val vangelisBlade by lazy { Answers.suggestions("vangelis-blade.json") }
        val slowSuggestions by lazy { Answers.suggestionsAt("paste/answers/by-hand/v1/suggestions/slow.json") }
    }

    private companion object {
        val DEEZER = MusicApp("deezer", "Deezer")
        val YOUTUBE_MUSIC_LINK = LinkStates(mapOf("music.youtube.com" to DOMAIN_STATE_VERIFIED), true)
    }
}
