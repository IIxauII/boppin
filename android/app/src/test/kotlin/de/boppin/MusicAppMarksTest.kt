package de.boppin

import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment

@RunWith(RobolectricTestRunner::class)
class MusicAppMarksTest {
    private val app = RuntimeEnvironment.getApplication()

    @Test
    fun everyMusicAppTheWorkerListsHasItsMark() {
        val listed =
            Answers.file("catalog/answers/saved/v1/music-apps/DE.json").getValue("body").jsonObject.getValue(
                "musicApps"
            ).jsonArray
        for (musicApp in listed) {
            val id = musicApp.jsonObject.getValue("id").jsonPrimitive.content
            assertNotNull(id, MusicAppMarks.drawable(app, id))
        }
    }

    @Test
    fun aMusicAppNoBoppinAppKnowsHasNoMarkAndShowsItsInitial() {
        val napster = Answers.bop("bop/answers/by-hand/v1/bops/unknown-music-app.json").musicApps[1]
        assertNull(MusicAppMarks.drawable(app, napster.id))
        assertEquals("N", MusicAppMarks.initial(napster.name))
    }

    @Test
    fun anIdThatCouldntNameAMarkFindsNone() {
        assertNull(MusicAppMarks.drawable(app, "Spotify"))
        assertNull(MusicAppMarks.drawable(app, "a-new-music-app"))
        assertNull(MusicAppMarks.drawable(app, ""))
    }

    @Test
    fun aNameStartingWithNoLetterShowsAQuestionMark() {
        assertEquals("?", MusicAppMarks.initial("7digital"))
        assertEquals("?", MusicAppMarks.initial(""))
        assertEquals("Ö", MusicAppMarks.initial("ö1 music"))
    }
}
