package de.boppin

import android.content.Context
import android.content.SharedPreferences
import androidx.core.content.edit
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Stays on the device and is never sent to the Worker, so the Bop page moves it to the front itself. */
class SavedMusicApp(context: Context) {
    private val kept: SharedPreferences = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
    private val current = MutableStateFlow(counts())

    /** The name is kept beside the id, so Settings can show it before the Worker's list is read. */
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

    fun listed(musicApps: MusicApps) {
        kept.edit { putStringSet(LIST, musicApps.musicApps.map { it.id }.toSet()) }
        current.value = counts()
    }

    private fun list(): Set<String>? = kept.getStringSet(LIST, null)

    private fun counts(): MusicApp? {
        val id = kept.getString(ID, null) ?: return null
        // It stays kept, so it counts again once the Worker's list holds it again.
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
