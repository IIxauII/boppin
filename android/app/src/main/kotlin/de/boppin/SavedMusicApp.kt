package de.boppin

import android.content.Context
import android.content.SharedPreferences
import androidx.core.content.edit
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * The music app boppin links open in, set and cleared by the person. Kept in the boppin app's own file on the device,
 * apart from the browser's Saved music app cookie, and never sent to the Worker: the Bop page moves it to the front
 * itself (`MusicAppOrder`). It counts only while the Worker's list of music apps holds it
 * (`../libs/catalog/cases/saved-music-app-listed.json`), by the list last read, which is kept with it across launches:
 * one the list no longer holds counts as Ask each time, and stays kept, so it counts again once the list holds it again.
 */
class SavedMusicApp(context: Context) {
    private val kept: SharedPreferences = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
    private val current = MutableStateFlow(counts())

    /** Null for Ask each time. The name is kept beside the id so Settings names it before the Worker's list is read. */
    val musicApp: StateFlow<MusicApp?> = current.asStateFlow()

    fun save(musicApp: MusicApp) {
        // A Bop page can offer a music app the Worker listed only after the list was last read.
        val list = list()?.plus(musicApp.id)
        kept.edit {
            putString(ID, musicApp.id)
            putString(NAME, musicApp.name)
            putStringSet(LIST, list)
        }
        current.value = counts()
    }

    fun clear() {
        kept.edit {
            remove(ID)
            remove(NAME)
        }
        current.value = counts()
    }

    /** The Worker's list as read; a list that couldn't be read is never given, and changes nothing. */
    fun listed(musicApps: MusicApps) {
        kept.edit { putStringSet(LIST, musicApps.musicApps.map { it.id }.toSet()) }
        current.value = counts()
    }

    /** The ids of the Worker's list as last read, in this launch or an earlier one; null before one was read. */
    private fun list(): Set<String>? = kept.getStringSet(LIST, null)

    private fun counts(): MusicApp? {
        val id = kept.getString(ID, null) ?: return null
        if (list()?.contains(id) == false) return null
        return MusicApp(id, kept.getString(NAME, null) ?: id)
    }

    private companion object {
        const val FILE = "saved-music-app"
        const val ID = "id"
        const val NAME = "name"
        const val LIST = "musicAppsListed"
    }
}
