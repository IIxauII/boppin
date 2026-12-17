package de.boppin

import android.content.Intent
import android.content.pm.PackageManager
import androidx.lifecycle.ViewModelProvider
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment

private const val NEW_SONG = "bop/answers/saved/v1/bops/new-song.json"
private const val LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"

/** Open in boppin: the share sheet's entry beside the Share entry, that opens the boppin app on what was shared. */
@RunWith(RobolectricTestRunner::class)
class OpenInBoppinTest {
    private val app = RuntimeEnvironment.getApplication()
    private val pasted = mutableListOf<String>()

    private fun TestScope.pasteBox(): PasteBox =
        PasteBox(
            this,
            makeBop = { text ->
                pasted += text
                Answers.paste(NEW_SONG, text)
            },
            liveBop = { _, _ -> emptyFlow() },
        )

    @Test
    fun theShareSheetOffersOpenInBoppinBesideTheShareEntry() {
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").setPackage(app.packageName)
        val entries = app.packageManager.queryIntentActivities(send, PackageManager.MATCH_ALL)
        val open = entries.single { it.activityInfo.name == OPEN_IN_BOPPIN }
        assertEquals("de.boppin.MainActivity", open.activityInfo.targetActivity)
        assertEquals(R.string.openInBoppinTitle, open.activityInfo.labelRes)
        assertTrue(entries.any { it.activityInfo.name == ShareEntryActivity::class.java.name })
    }

    @Test
    fun whatWasSharedIsTakenAsAPasteAndLandsOnItsBopPage() =
        runTest {
            val box = pasteBox()
            box.arrived(LINK)
            advanceUntilIdle()
            assertEquals(listOf(LINK), pasted)
            assertEquals(Answers.bop(NEW_SONG), (box.state.value as PasteBox.State.Made).bop)
        }

    @Test
    fun whatWasSharedOnABopPageTakesItsPlace() =
        runTest {
            val box = pasteBox()
            box.changed(LINK)
            advanceUntilIdle()
            box.arrived("https://www.deezer.com/track/14408104")
            advanceUntilIdle()
            assertEquals(listOf(LINK, "https://www.deezer.com/track/14408104"), pasted)
            assertTrue(box.state.value is PasteBox.State.Made)
        }

    /** Through `MainActivity`, for the shares of `../libs/paste/cases/longest-paste.json` that come to nothing, and one without text. */
    @Test
    fun aShareItCantTakeOpensTheBoppinAppAsByItself() {
        val cases =
            RuleCases.android("paste/cases/longest-paste.json").filter {
                it.getValue("via").jsonPrimitive.content == "share" && it.getValue("then").jsonPrimitive.content == "nothing"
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
}
