package de.boppin

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.withStarted
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

/**
 * The Share entry's window, see-through over the music app, holding the Share card: Android lets only an activity with
 * a window wait for the network. It ends as the Second share sheet opens, so closing that sheet lands back in the music
 * app, and the full app never opens. Close and Back end it there too. A UI test reaches it without a share sheet by
 * starting it with the `ACTION_SEND` a music app sends.
 */
class ShareEntryActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()
        if (text == null || !ShareEntry.takes(text)) {
            finish()
            return
        }
        enableEdgeToEdge()
        val entry = ViewModelProvider(this)[ShareEntryModel::class.java].entry
        entry.share(text)
        setContent {
            val state by entry.state.collectAsState()
            BoppinTheme { ShareCard(state, tryAgain = entry::tryAgain, close = ::finish) }
        }
        lifecycleScope.launch {
            val handOver = entry.state.first { it is ShareEntry.State.HandOver } as ShareEntry.State.HandOver
            val secondShareSheet = handOver.secondShareSheet.await()
            // Android starts no activity for an app the person has left: the sheet waits for them to come back.
            withStarted {
                startActivity(secondShareSheet)
                finish()
            }
        }
    }
}
