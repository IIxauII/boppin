package de.boppin

import android.content.ClipboardManager
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.net.Uri
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment

@RunWith(RobolectricTestRunner::class)
class PassOnTest {
    private val app = RuntimeEnvironment.getApplication()
    private val passOn = PassOn(Answers.bop("bop/answers/saved/v1/bops/new-song.json"))

    @Suppress("DEPRECATION")
    private fun Intent.sent(): Intent = checkNotNull(getParcelableExtra<Intent>(Intent.EXTRA_INTENT))

    @Test
    fun copyPutsTheShortLinkOnTheClipboard() {
        passOn.copy(app)
        val clip = checkNotNull(app.getSystemService(ClipboardManager::class.java).primaryClip)
        assertEquals(1, clip.itemCount)
        assertEquals("https://boppin.de/s/Ab3dE9xZ", clip.getItemAt(0).text.toString())
    }

    @Test
    fun copyDoesNothingWhenClipboardManagerIsUnavailable() {
        val withoutClipboard =
            object : ContextWrapper(app) {
                override fun getSystemService(name: String): Any? =
                    if (name == Context.CLIPBOARD_SERVICE) null else super.getSystemService(name)
            }
        passOn.copy(withoutClipboard)
    }

    @Test
    fun shareHandsTheSystemShareSheetTheShortLinkAlone() {
        val chooser = passOn.shareIntent()
        assertEquals(Intent.ACTION_CHOOSER, chooser.action)
        val send = chooser.sent()
        assertEquals(Intent.ACTION_SEND, send.action)
        assertEquals("text/plain", send.type)
        assertEquals(setOf(Intent.EXTRA_TEXT, Intent.EXTRA_TITLE), send.extras?.keySet())
        assertEquals("https://boppin.de/s/Ab3dE9xZ", send.getStringExtra(Intent.EXTRA_TEXT))
        assertFalse(chooser.hasExtra(Intent.EXTRA_TITLE))
        assertNull(send.clipData)
    }

    @Test
    fun theSecondShareSheetsHeaderNamesTheSongInOneLine() {
        assertEquals(
            "Never Gonna Give You Up – Rick Astley",
            passOn.shareIntent().sent().getStringExtra(Intent.EXTRA_TITLE)
        )
    }

    @Test
    fun theSongInOneLineIsAsTheRuleCasesSay() {
        val cases = RuleCases.android("bop/cases/song-line.json")
        assertTrue(cases.size >= 5)
        for (case in cases) {
            val title = case.getValue("title").jsonPrimitive.content
            val artist = case.getValue("artist").jsonPrimitive.content
            assertEquals(case.toString(), case.getValue("line").jsonPrimitive.content, songLine(title, artist))
        }
    }

    @Test
    fun aCoverThatCameInTimeGoesWithTheShareAsItsPreview() {
        val cover = Uri.parse("content://de.boppin.covers/Ab3dE9xZ.jpg")
        val send = passOn.shareIntent(cover).sent()
        val clip = checkNotNull(send.clipData)
        assertEquals(cover, clip.getItemAt(0).uri)
        assertTrue(send.flags and Intent.FLAG_GRANT_READ_URI_PERMISSION != 0)
        assertEquals("https://boppin.de/s/Ab3dE9xZ", send.getStringExtra(Intent.EXTRA_TEXT))
    }
}
