package de.boppin

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.withStarted
import kotlinx.coroutines.launch

/**
 * The Share entry's window, see-through over the music app: Android lets only an activity with a window wait for the
 * network. It ends as the Second share sheet opens, so closing that sheet lands back in the music app, and the full
 * app never opens.
 */
class ShareEntryActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()
        if (text.isNullOrBlank()) {
            finish()
            return
        }
        val sharing = ViewModelProvider(this)[ShareEntryModel::class.java].shareOnce(text)
        lifecycleScope.launch {
            val outcome = sharing.await()
            // Android starts no activity for an app the person has left: the sheet waits for them to come back.
            withStarted {
                if (outcome is ShareEntry.Outcome.HandOver) startActivity(outcome.secondShareSheet)
                finish()
            }
        }
    }
}
