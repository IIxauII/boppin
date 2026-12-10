package de.boppin

import android.content.ComponentName
import android.content.Intent
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.shadows.ShadowLog

@RunWith(RobolectricTestRunner::class)
class ShareEntryTest {
    private val ownEntry = ComponentName(RuntimeEnvironment.getApplication(), ShareEntryActivity::class.java)

    /** What a music app hands over: a line of its own with the song's link in it. */
    private val shared = "Never Gonna Give You Up by Rick Astley https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=a1b2c3"

    @Test
    fun sendsTheSharedTextAsItCameAndHandsOverTheShortLinkAlone() {
        val (outcome, request) =
            Answers.serving(Answers.response("bop/answers/saved/v1/bops/new-song.json")) { api, server ->
                ShareEntry(api, ownEntry).share(shared) to server.takeRequest()
            }

        assertEquals("POST", request.method)
        assertEquals("/api/v1/bops", request.url.encodedPath)
        assertEquals(null, request.url.query)
        val sent = Json.parseToJsonElement(checkNotNull(request.body).utf8()).jsonObject
        assertEquals(setOf("text"), sent.keys)
        assertEquals(shared, sent.getValue("text").jsonPrimitive.content)
        assertFalse(request.url.toString().contains("made"))

        val chooser = (outcome as? ShareEntry.Outcome.HandOver ?: error("refused: $outcome")).secondShareSheet
        assertEquals(Intent.ACTION_CHOOSER, chooser.action)
        @Suppress("DEPRECATION")
        val send = checkNotNull(chooser.getParcelableExtra<Intent>(Intent.EXTRA_INTENT))
        assertEquals(Intent.ACTION_SEND, send.action)
        assertEquals("text/plain", send.type)
        assertEquals(setOf(Intent.EXTRA_TEXT), send.extras?.keySet())
        assertEquals("https://boppin.de/s/Ab3dE9xZ", send.getStringExtra(Intent.EXTRA_TEXT))
        assertFalse(send.getStringExtra(Intent.EXTRA_TEXT)!!.contains("made"))
    }

    @Test
    fun leavesBoppinOutOfTheSecondShareSheet() {
        val outcome = Answers.serving(Answers.response("bop/answers/saved/v1/bops/new-song.json")) { api, _ -> ShareEntry(api, ownEntry).share(shared) }
        val chooser = (outcome as ShareEntry.Outcome.HandOver).secondShareSheet
        @Suppress("DEPRECATION")
        val excluded = checkNotNull(chooser.getParcelableArrayExtra(Intent.EXTRA_EXCLUDE_COMPONENTS))
        assertArrayEquals(arrayOf(ownEntry), excluded)
    }

    @Test
    fun aRefusedShareHandsNothingOver() {
        val outcome =
            Answers.serving(Answers.response("paste/answers/saved/v1/bops/not-a-song.json")) { api, _ -> ShareEntry(api, ownEntry).share(shared) }
        assertEquals("notASong", (outcome as? ShareEntry.Outcome.Refused ?: error("handed over: $outcome")).refusal.code)
    }

    @Test
    fun neverLogsTheSharedText() {
        ShadowLog.clear()
        Answers.serving(Answers.response("bop/answers/saved/v1/bops/new-song.json")) { api, _ -> ShareEntry(api, ownEntry).share(shared) }
        assertTrue(ShadowLog.getLogs().none { it.msg.contains("open.spotify.com") || it.msg.contains("Rick Astley") })
    }

    @Test
    fun withoutTextTheShareEntryEndsAtOnce() {
        val activity = Robolectric.buildActivity(ShareEntryActivity::class.java, Intent(Intent.ACTION_SEND).setType("text/plain")).setup().get()
        assertTrue(activity.isFinishing)
    }
}
