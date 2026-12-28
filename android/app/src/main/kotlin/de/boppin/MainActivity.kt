package de.boppin

import android.content.Context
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
import androidx.lifecycle.DEFAULT_ARGS_KEY
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewmodel.CreationExtras
import androidx.lifecycle.viewmodel.MutableCreationExtras
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import java.util.UUID
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override val defaultViewModelCreationExtras: CreationExtras
        get() = MutableCreationExtras(super.defaultViewModelCreationExtras).apply {
            // Intent extras come from other apps and can hold unreadable Parcelables; ViewModels don't read them.
            this[DEFAULT_ARGS_KEY] = Bundle.EMPTY
        }

    // Android's own factory keeps the first `Application` it sees in a static: in the unit tests, an earlier test's.
    private val settings: SettingsModel by viewModels {
        viewModelFactory { initializer { SettingsModel(application) } }
    }
    private val pasteBox: PasteBoxModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            BoppinTheme {
                Surface(
                    modifier = Modifier.fillMaxSize().paperGrain(),
                    color = Color.Transparent,
                    contentColor = MaterialTheme.colorScheme.onBackground
                ) {
                    PasteScreen(pasteBox.box, settings)
                }
            }
        }
        if (savedInstanceState == null) open(intent)
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) { pasteBox.box.autoOpens.collect(::autoOpen) }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        // No setIntent: ActivityScenario follows the activity by the intent that started it.
        open(intent)
    }

    private fun open(intent: Intent) {
        // Back ends a task a link or a share began, as Android keeps only those a launcher's tap began, and Recents then
        // starts it again with the intent it first had.
        if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
        when (intent.action) {
            Intent.ACTION_VIEW -> {
                val link = intent.dataString?.let(ClaimedLink::of) ?: return
                pasteBox.box.open(link, settings.saved.musicApp.value)
            }

            Intent.ACTION_SEND -> {
                val shared = intent.sharedText
                if (shared != null && ShareEntry.takes(shared)) pasteBox.box.arrived(shared)
            }

            SHOW_THE_BOP_PAGE -> {
                if (!intent.hasInternalToken()) return
                val id = intent.safeStringExtra(BOP_ID) ?: return
                if (!isValidBopId(id)) return
                pasteBox.box.open(ClaimedLink(id, true), savedMusicApp = null)
            }

            PICK_A_MUSIC_APP -> {
                if (!intent.hasInternalToken()) return
                settings.pickAMusicApp()
            }
        }
    }

    private fun autoOpen(url: String) {
        // Behind the app the link was tapped in, so Back from the music app returns there and not to boppin.
        if (LinkOut.open(this, url, ownTask = true)) moveTaskToBack(true)
    }

    override fun onStart() {
        super.onStart()
        pasteBox.inSight.value = true
        settings.firstOpen.cameBack()
    }

    override fun onStop() {
        super.onStop()
        if (isChangingConfigurations) return
        settings.firstOpen.wentAway()
        pasteBox.inSight.value = false
    }

    companion object {
        internal const val SHOW_THE_BOP_PAGE = "de.boppin.SHOW_THE_BOP_PAGE"
        internal const val BOP_ID = "de.boppin.BOP_ID"
        internal const val PICK_A_MUSIC_APP = "de.boppin.PICK_A_MUSIC_APP"
        internal const val EXTRA_INTERNAL_TOKEN = "de.boppin.INTERNAL_TOKEN"

        private val internalToken: String = UUID.randomUUID().toString()

        private fun Intent.hasInternalToken(): Boolean = safeStringExtra(EXTRA_INTERNAL_TOKEN) == internalToken

        private fun isValidBopId(id: String): Boolean = id.length == BoppinLinkAddresses.SHARE_ID_LENGTH &&
            id.all { it in '0'..'9' || it in 'A'..'Z' || it in 'a'..'z' }

        /** A Receiver's, never Auto-opened. */
        fun showingTheBopPage(context: Context, id: String): Intent = Intent(SHOW_THE_BOP_PAGE)
            .setClass(context, MainActivity::class.java)
            .putExtra(BOP_ID, id)
            .putExtra(EXTRA_INTERNAL_TOKEN, internalToken)

        fun pickingAMusicApp(context: Context): Intent = Intent(PICK_A_MUSIC_APP)
            .setClass(context, MainActivity::class.java)
            .putExtra(EXTRA_INTERNAL_TOKEN, internalToken)
    }
}
