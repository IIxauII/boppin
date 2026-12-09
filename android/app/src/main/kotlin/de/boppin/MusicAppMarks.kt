package de.boppin

import android.annotation.SuppressLint
import android.content.Context
import androidx.annotation.DrawableRes

object MusicAppMarks {
    /**
     * The music app's mark among the drawables `mise run //libs/catalog:marks` writes, or null for a music app this
     * build has none for, such as one a newer Worker added. By name, not a list kept here, so a mark the script adds
     * is found with no change to the code.
     */
    // getIdentifier is discouraged for being slower than R.drawable; a Bop page asks for a dozen marks at most.
    @SuppressLint("DiscouragedApi")
    @DrawableRes
    fun drawable(context: Context, id: String): Int? {
        if (!id.matches(Regex("[a-z0-9]+"))) return null
        return context.resources.getIdentifier("music_app_$id", "drawable", context.packageName).takeIf { it != 0 }
    }

    /** What a neutral mark shows: the name's first letter, or a question mark for a name that starts with none. */
    fun initial(name: String): String = name.firstOrNull()?.takeIf { it.isLetter() }?.uppercase() ?: "?"
}
