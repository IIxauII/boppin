package de.boppin

import android.app.Application
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import androidx.lifecycle.withResumed
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch

class OpenInMyMusicAppActivity : ComponentActivity() {
    private val model: SendingOnModel by viewModels {
        viewModelFactory { initializer { SendingOnModel(application, intent.sharedText.orEmpty()) } }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val sendingOn = model.sendingOn
        setContent {
            val state by sendingOn.state.collectAsState()
            BoppinTheme { ShareCard(state, tryAgain = sendingOn::tryAgain, close = sendingOn::stop) }
        }
        lifecycleScope.launch { sendingOn.state.collectLatest(::follow) }
    }

    private suspend fun follow(state: SendingOn.State) {
        when (state) {
            is SendingOn.State.Waiting, is SendingOn.State.Refused -> Unit

            is SendingOn.State.OpensTheLinkAsItIs -> leave { LinkOut.open(this, state.url, ownTask = true) }

            is SendingOn.State.OpensTheBopsLink -> leave {
                if (!LinkOut.open(this, state.url, ownTask = true)) showTheBopPage(state.bopId)
            }

            is SendingOn.State.ShowsTheBopPage -> leave { showTheBopPage(state.bopId) }

            SendingOn.State.PicksAMusicApp -> leave { startActivity(MainActivity.pickingAMusicApp(this)) }

            SendingOn.State.EndsWithNothing -> finish()
        }
    }

    private fun showTheBopPage(id: String) = startActivity(MainActivity.showingTheBopPage(this, id))

    /** Between Home and `onStop` this screen is paused, and nothing may open then. */
    private suspend fun leave(open: () -> Unit) = withResumed {
        open()
        finish()
    }

    override fun onStop() {
        super.onStop()
        if (!isFinishing && !isChangingConfigurations) model.sendingOn.stop()
    }
}

class SendingOnModel(app: Application, handedIn: String) : ViewModel() {
    private val api = BoppinApi(BuildConfig.API_BASE)

    val sendingOn =
        SendingOn(
            viewModelScope,
            handedIn,
            SavedMusicApp(app).musicApp.value,
            makeBop = api::makeBop,
            liveBop = { bop, gotAt -> liveBop(bop, { api.liveLinks(bop.id) }, gotAt) }
        )
}
