package de.boppin

import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.Process
import android.os.SystemClock
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import android.util.Log
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Text
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

// PROTOTYPE for #388, never merged: a tile, a share sheet entry and an entry over selected text, each opening a
// see-through screen that waits as long as the link says (w=, in ms, standing for the Worker's answer), then opens the
// stand-in music app (android/standin) and ends. Driven over adb by tools/prototype-388/drive.py: an app under a UI
// test started from the shell may start activities from the background, which is what this is here to find out.

private fun note(text: String) {
    Log.i("WaysIn388", text)
}

private const val MUSIC = "https://music.example.com/track/388"

open class SeeThrough388 : Activity() {
    private val main = Handler(Looper.getMainLooper())
    private var taken = false
    private val way get() = javaClass.simpleName
    private val fromTheClipboard get() = intent.action != Intent.ACTION_SEND && intent.action != Intent.ACTION_PROCESS_TEXT

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        note("$way created, task $taskId, root $isTaskRoot, process up ${SystemClock.uptimeMillis() - Process.getStartUptimeMillis()} ms")
        when (intent.action) {
            Intent.ACTION_SEND -> take(intent.getCharSequenceExtra(Intent.EXTRA_TEXT))
            Intent.ACTION_PROCESS_TEXT -> take(intent.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT))
            else -> readTheClipboard("onCreate")
        }
    }

    override fun onResume() {
        super.onResume()
        note("$way resumed")
        if (fromTheClipboard) readTheClipboard("onResume")
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        note("$way focus $hasFocus")
        if (hasFocus && fromTheClipboard) readTheClipboard("focus")
    }

    override fun onPause() {
        super.onPause()
        note("$way paused, finishing $isFinishing")
    }

    override fun onStop() {
        super.onStop()
        note("$way stopped, finishing $isFinishing")
    }

    override fun onDestroy() {
        super.onDestroy()
        main.removeCallbacksAndMessages(null)
        note("$way destroyed")
    }

    private fun readTheClipboard(at: String) {
        if (taken) return
        val text = getSystemService(ClipboardManager::class.java).primaryClip?.getItemAt(0)?.text
        note("$way read in $at: $text")
        if (text != null) take(text)
    }

    private fun take(text: CharSequence?) {
        taken = true
        val wait = Regex("w=(\\d+)").find(text ?: "")?.groupValues?.get(1)?.toLong() ?: 6_000
        val ownTask = "t=same" !in (text ?: "")
        note("$way has '$text', waits $wait ms, own task $ownTask")
        main.postDelayed({
            note("$way opens the music app")
            note("$way open call answered ${LinkOut.open(this, MUSIC, ownTask)}")
            finish()
        }, wait)
    }
}

class SeeThroughTile388 : SeeThrough388()

class SeeThroughShare388 : SeeThrough388()

class SeeThroughText388 : SeeThrough388()

private fun Context.seeThrough() = Intent(this, SeeThroughTile388::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

private fun Context.pendingSeeThrough() = PendingIntent.getActivity(this, 0, seeThrough(), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

/** Starts the see-through screen from its click. */
class TileStart388 : TileService() {
    override fun onStartListening() {
        qsTile?.apply { state = Tile.STATE_INACTIVE }?.updateTile()
    }

    @Suppress("DEPRECATION", "StartActivityAndCollapseDeprecated")
    override fun onClick() {
        val read = runCatching { getSystemService(ClipboardManager::class.java).primaryClip?.getItemAt(0)?.text }
        note("TileStart388 clicked, locked $isLocked, secure $isSecure, its own read of the clipboard: $read")
        if (Build.VERSION.SDK_INT >= 34) startActivityAndCollapse(pendingSeeThrough()) else startActivityAndCollapse(seeThrough())
    }
}

/** Leaves the start to the system, from Android 14. */
class TileLaunch388 : TileService() {
    override fun onStartListening() {
        val tile = qsTile ?: return
        tile.state = Tile.STATE_INACTIVE
        if (Build.VERSION.SDK_INT >= 34) tile.activityLaunchForClick = pendingSeeThrough()
        tile.updateTile()
        note("TileLaunch388 listens")
    }

    override fun onClick() = note("TileLaunch388 clicked: the system didn't start the screen by itself")
}

/** The control: a start with no window of boppin's, which Android 10 and later should block. */
class LateStart388 : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        note("LateStart388 opens the music app with no window")
        note("LateStart388 open call answered ${LinkOut.open(context.applicationContext, MUSIC, ownTask = true)}")
    }
}

/** A link in Compose's own selectable text, as an app written in Compose shows it. */
class ComposeText388 : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val link = intent.getStringExtra("link") ?: ""
        setContent { SelectionContainer(Modifier.padding(top = 200.dp, start = 24.dp)) { Text(link) } }
    }
}
