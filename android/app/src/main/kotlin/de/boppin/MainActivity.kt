package de.boppin

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import kotlinx.coroutines.launch

/**
 * The boppin app's one screen, in a task of its own (`launchMode="singleTask"`): a Claimed link tapped in a chat brings
 * that task forward, or starts it, rather than putting the boppin app on top of the chat's.
 */
class MainActivity : ComponentActivity() {
    // Android's own factory keeps the first `Application` it sees in a static: in the unit tests, an earlier test's.
    private val settings: SettingsModel by viewModels {
        viewModelFactory { initializer { SettingsModel(application) } }
    }
    private val pasteBox: PasteBoxModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Android 15 and up draw edge to edge by themselves; this does the same on Android 8 to 14.
        enableEdgeToEdge()
        setContent {
            BoppinTheme {
                // boppin.de's paper grain behind every screen that draws no ground of its own.
                Surface(
                    modifier = Modifier.fillMaxSize().paperGrain(),
                    color = Color.Transparent,
                    contentColor = MaterialTheme.colorScheme.onBackground
                ) {
                    PasteScreen(pasteBox.box, settings)
                }
            }
        }
        // Not when made again, by a turn of the phone or after Android stopped boppin: the link was opened then.
        if (savedInstanceState == null) open(intent)
        // Held while the screen is away, as across a turn of the phone, and dropped once it is too late (`autoOpens`).
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) { pasteBox.box.autoOpens.collect(::autoOpen) }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        // No setIntent: nothing reads the intent again, and ActivityScenario follows the activity by the one it started.
        open(intent)
    }

    /**
     * A Claimed link, read as Android handed it over, or what a share sheet's Open in boppin handed over, taken as a
     * paste; anything else, such as the launcher's, opens nothing. Nor does what a task was started with when Recents
     * starts it again, as Android 11 and lower do after Back left it.
     */
    private fun open(intent: Intent) {
        if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
        when (intent.action) {
            Intent.ACTION_VIEW -> {
                val link = intent.dataString?.let(ClaimedLink::of) ?: return
                pasteBox.box.open(link, settings.saved.musicApp.value)
            }

            Intent.ACTION_SEND -> {
                // An empty share, or one longer than a paste may be, opens the boppin app as by itself.
                val shared = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()
                if (shared != null && ShareEntry.takes(shared)) pasteBox.box.arrived(shared)
            }
        }
    }

    /**
     * The Saved music app's real link, in the music app or else the browser, in its own task; then boppin steps behind
     * the app the link was tapped in, so Back from the music app returns there, as iOS's way back to the chat does.
     */
    private fun autoOpen(url: String) {
        if (LinkOut.open(this, url, ownTask = true)) moveTaskToBack(true)
    }

    // When boppin comes back from a music app opened on a Bop page, "next time?" may be asked (`FirstOpen`).
    override fun onStart() {
        super.onStart()
        pasteBox.inSight.value = true
        settings.firstOpen.cameBack()
    }

    // A turn of the phone stops the activity too, but boppin never left the screen.
    override fun onStop() {
        super.onStop()
        if (isChangingConfigurations) return
        settings.firstOpen.wentAway()
        pasteBox.inSight.value = false
    }
}
