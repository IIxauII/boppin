package de.boppin

import android.content.Intent
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment

private const val NEW_SONG = "bop/answers/saved/v1/bops/new-song.json"
private const val LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"

@RunWith(RobolectricTestRunner::class)
class OpenInBoppinTest {
    private val app = RuntimeEnvironment.getApplication()
    private val pasted = mutableListOf<String>()

    private fun TestScope.pasteBox(): PasteBox = PasteBox(
        this,
        makeBop = { text ->
            pasted += text
            Answers.paste(NEW_SONG, text)
        },
        liveBop = { _, _ -> emptyFlow() }
    )

    @Test
    fun theShareSheetOffersOpenInBoppinBesideTheShareEntry() {
        val entries = boppinInTheShareSheet()
        val open = entries.single { it.activityInfo.name == OPEN_IN_BOPPIN }
        assertEquals("de.boppin.MainActivity", open.activityInfo.targetActivity)
        assertEquals(R.string.openInBoppinTitle, open.activityInfo.labelRes)
        assertTrue(entries.any { it.activityInfo.name == ShareEntryActivity::class.java.name })
    }

    @Test
    fun whatWasSharedIsTakenAsAPasteAndLandsOnItsBopPage() = runTest {
        val box = pasteBox()
        box.arrived(LINK)
        advanceUntilIdle()
        assertEquals(listOf(LINK), pasted)
        assertEquals(Answers.bop(NEW_SONG), (box.state.value as PasteBox.State.Made).bop)
    }

    @Test
    fun whatWasSharedOnABopPageTakesItsPlace() = runTest {
        val box = pasteBox()
        box.changed(LINK)
        advanceUntilIdle()
        box.arrived("https://www.deezer.com/track/14408104")
        advanceUntilIdle()
        assertEquals(listOf(LINK, "https://www.deezer.com/track/14408104"), pasted)
        assertTrue(box.state.value is PasteBox.State.Made)
    }

    @Test
    fun aShareItCantTakeOpensTheBoppinAppAsByItself() {
        val cases =
            RuleCases.android("paste/cases/longest-paste.json").filter {
                it.getValue("via").jsonPrimitive.content == "share" &&
                    it.getValue("then").jsonPrimitive.content == "nothing"
            }
        assertTrue(cases.size >= 3)
        for (text in cases.map(RuleCases::padded) + null) {
            val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
            Robolectric.buildActivity(MainActivity::class.java, send).use { started ->
                val activity = started.create().get()
                val what = "${text?.length} characters"
                assertFalse(what, activity.isFinishing)
                val box = ViewModelProvider(activity)[PasteBoxModel::class.java].box
                assertEquals(what, "", box.text)
                assertEquals(what, PasteBox.State.Ready, box.state.value)
            }
        }
    }

    @Test
    fun forgedShowTheBopPageIntentsAreIgnored() {
        val forged = listOf(
            Intent(MainActivity.SHOW_THE_BOP_PAGE).putExtra(MainActivity.BOP_ID, "Ab3dE9xZ"),
            Intent(MainActivity.SHOW_THE_BOP_PAGE)
                .putExtra(MainActivity.BOP_ID, "Ab3dE9xZ")
                .putExtra(MainActivity.EXTRA_INTERNAL_TOKEN, "wrong-token")
        )
        for (intent in forged) {
            Robolectric.buildActivity(MainActivity::class.java, intent).use { started ->
                val activity = started.create().get()
                val box = ViewModelProvider(activity)[PasteBoxModel::class.java].box
                assertEquals(PasteBox.State.Ready, box.state.value)
            }
        }
    }

    @Test
    fun showTheBopPageRejectsInvalidBopIds() {
        for (badId in listOf("", "short", "Ab3dE9xZ9", "../secrt", "Ab3dE9x!")) {
            Robolectric.buildActivity(MainActivity::class.java, MainActivity.showingTheBopPage(app, badId)).use {
                val activity = it.create().get()
                val box = ViewModelProvider(activity)[PasteBoxModel::class.java].box
                assertEquals(badId, PasteBox.State.Ready, box.state.value)
            }
        }
    }

    @Test
    fun showingTheBopPageWithAValidTokenAndIdOpensTheBop() {
        Robolectric.buildActivity(MainActivity::class.java, MainActivity.showingTheBopPage(app, "Ab3dE9xZ")).use {
            val activity = it.create().get()
            val box = ViewModelProvider(activity)[PasteBoxModel::class.java].box
            val waiting = box.state.value as PasteBox.State.Waiting
            assertEquals(
                PasteBox.Claimed(ClaimedLink("Ab3dE9xZ", neverAutoOpens = true), opensIn = null),
                waiting.claimed
            )
            box.back()
        }
    }

    @Test
    fun forgedPickAMusicAppIntentsAreIgnoredAndAuthenticatedOnesWork() {
        val factory = { activity: MainActivity ->
            ViewModelProvider(
                activity,
                viewModelFactory { initializer { SettingsModel(activity.application) } }
            )[SettingsModel::class.java]
        }
        val forged = listOf(
            Intent(MainActivity.PICK_A_MUSIC_APP),
            Intent(MainActivity.PICK_A_MUSIC_APP).putExtra(MainActivity.EXTRA_INTERNAL_TOKEN, "wrong-token")
        )
        for (intent in forged) {
            Robolectric.buildActivity(MainActivity::class.java, intent).use { started ->
                val settings = factory(started.create().get())
                assertNull(runBlocking { withTimeoutOrNull(50) { settings.picks.first() } })
            }
        }
        Robolectric.buildActivity(MainActivity::class.java, MainActivity.pickingAMusicApp(app)).use { started ->
            val settings = factory(started.create().get())
            assertNotNull(runBlocking { withTimeoutOrNull(100) { settings.picks.first() } })
        }
    }

    @Test
    fun poisonedExtrasNeverCrashMainActivity() {
        val poisoned = listOf(
            poisonedIntent(Intent.ACTION_SEND, Intent.EXTRA_TEXT),
            poisonedIntent(MainActivity.SHOW_THE_BOP_PAGE, MainActivity.EXTRA_INTERNAL_TOKEN),
            poisonedIntent(MainActivity.PICK_A_MUSIC_APP, MainActivity.EXTRA_INTERNAL_TOKEN)
        )
        for (intent in poisoned) {
            Robolectric.buildActivity(MainActivity::class.java, intent).use { started ->
                val activity = started.create().get()
                assertFalse(activity.isFinishing)
                val box = ViewModelProvider(activity)[PasteBoxModel::class.java].box
                assertEquals(PasteBox.State.Ready, box.state.value)
            }
        }
    }
}
