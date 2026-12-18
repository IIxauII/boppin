package de.boppin

import android.annotation.SuppressLint
import android.content.Context
import androidx.annotation.DrawableRes

object MusicAppMarks {
    // By name, so a mark `mise run //libs/catalog:marks` adds needs no change here: getIdentifier is discouraged for
    // being slower than R.drawable, but a Bop page asks for a dozen marks at most.
    @SuppressLint("DiscouragedApi")
    @DrawableRes
    fun drawable(context: Context, id: String): Int? {
        if (!id.matches(Regex("[a-z0-9]+"))) return null
        return context.resources.getIdentifier("music_app_$id", "drawable", context.packageName).takeIf { it != 0 }
    }

    fun initial(name: String): String = name.firstOrNull()?.takeIf { it.isLetter() }?.uppercase() ?: "?"
}
