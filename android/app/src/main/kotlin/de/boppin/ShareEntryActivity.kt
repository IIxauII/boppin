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

/** Has a window because Android lets only an activity with one wait for the network. */
class ShareEntryActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val text = if (intent.action == Intent.ACTION_SEND) intent.sharedText else null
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
            // Android starts no activity for an app the person has left.
            withStarted {
                startActivity(secondShareSheet)
                finish()
            }
        }
    }
}
