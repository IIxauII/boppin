package de.boppin

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import androidx.lifecycle.viewmodel.compose.viewModel

class MainActivity : ComponentActivity() {
    private val settings: SettingsModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Android 15 and up draw edge to edge by themselves; this does the same on Android 8 to 14.
        enableEdgeToEdge()
        setContent {
            BoppinTheme {
                Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                    PasteScreen(viewModel<PasteBoxModel>().box, settings)
                }
            }
        }
    }

    // When boppin comes back from a music app opened on a Bop page, "next time?" may be asked (`FirstOpen`).
    override fun onStart() {
        super.onStart()
        settings.firstOpen.cameBack()
    }

    // A turn of the phone stops the activity too, but boppin never left the screen.
    override fun onStop() {
        super.onStop()
        if (!isChangingConfigurations) settings.firstOpen.wentAway()
    }
}
