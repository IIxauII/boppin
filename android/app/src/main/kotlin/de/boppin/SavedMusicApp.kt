package de.boppin

import android.content.Context
import android.content.SharedPreferences
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * The music app boppin links open in, set and cleared by the person. Kept in the boppin app's own file on the device,
 * apart from the browser's Saved music app cookie, and never sent to the Worker: the Bop page moves it to the front
 * itself (`MusicAppOrder`).
 */
class SavedMusicApp(context: Context) {
    private val kept: SharedPreferences = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
    private val current = MutableStateFlow(read())

    /** Null for Ask each time. The name is kept beside the id so Settings names it before the Worker's list is read. */
    val musicApp: StateFlow<MusicApp?> = current.asStateFlow()

    fun save(musicApp: MusicApp) {
        kept.edit().putString(ID, musicApp.id).putString(NAME, musicApp.name).apply()
        current.value = musicApp
    }

    fun clear() {
        kept.edit().clear().apply()
        current.value = null
    }

    private fun read(): MusicApp? {
        val id = kept.getString(ID, null) ?: return null
        return MusicApp(id, kept.getString(NAME, null) ?: id)
    }

    companion object {
        /**
         * The Saved music app that counts, null for Ask each time (`../libs/catalog/cases/saved-music-app-listed.json`):
         * one the Worker's last list doesn't hold counts as Ask each time, and stays kept, so it counts again once the
         * list holds it. With no list read, the kept one counts.
         */
        fun counts(saved: MusicApp?, listed: MusicApps?): MusicApp? =
            saved?.takeIf { kept -> listed == null || listed.musicApps.any { it.id == kept.id } }

        private const val FILE = "saved-music-app"
        private const val ID = "id"
        private const val NAME = "name"
    }
}
