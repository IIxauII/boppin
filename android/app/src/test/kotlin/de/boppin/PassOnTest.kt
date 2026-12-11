package de.boppin

import android.content.ClipboardManager
import android.content.Intent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment

@RunWith(RobolectricTestRunner::class)
class PassOnTest {
    private val app = RuntimeEnvironment.getApplication()
    private val passOn = PassOn(Answers.bop("bop/answers/saved/v1/bops/new-song.json"))

    @Test
    fun copyPutsTheShortLinkOnTheClipboard() {
        passOn.copy(app)
        val clip = checkNotNull(app.getSystemService(ClipboardManager::class.java).primaryClip)
        assertEquals(1, clip.itemCount)
        assertEquals("https://boppin.de/s/Ab3dE9xZ", clip.getItemAt(0).text.toString())
    }

    @Test
    fun shareHandsTheSystemShareSheetTheShortLinkAlone() {
        val chooser = passOn.shareIntent()
        assertEquals(Intent.ACTION_CHOOSER, chooser.action)
        @Suppress("DEPRECATION")
        val send = checkNotNull(chooser.getParcelableExtra<Intent>(Intent.EXTRA_INTENT))
        assertEquals(Intent.ACTION_SEND, send.action)
        assertEquals("text/plain", send.type)
        assertEquals(setOf(Intent.EXTRA_TEXT, Intent.EXTRA_TITLE), send.extras?.keySet())
        assertEquals("https://boppin.de/s/Ab3dE9xZ", send.getStringExtra(Intent.EXTRA_TEXT))
        assertFalse(chooser.hasExtra(Intent.EXTRA_TITLE))
    }

    @Test
    fun theSecondShareSheetsHeaderNamesTheSongAndItsArtist() {
        @Suppress("DEPRECATION")
        val send = checkNotNull(passOn.shareIntent().getParcelableExtra<Intent>(Intent.EXTRA_INTENT))
        assertEquals("Never Gonna Give You Up · Rick Astley", send.getStringExtra(Intent.EXTRA_TITLE))
    }
}
