package de.boppin

import android.content.Context
import androidx.activity.compose.BackHandler
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.LifecycleResumeEffect

private val STEP_NUMBER = 15.sp

@get:StringRes
val OpenByDefault.State.text: Int
    get() = when (this) {
        OpenByDefault.State.Off -> R.string.catchingOff
        OpenByDefault.State.OneStepLeft -> R.string.catchingOneStepLeft
        OpenByDefault.State.On -> R.string.catchingOn
    }

/** Read again each time the boppin app comes to the front, as a person adds the addresses in Android's settings. */
@Composable
fun openByDefaultNow(read: (Context) -> OpenByDefault): OpenByDefault {
    val context = LocalContext.current
    var now by remember { mutableStateOf(read(context)) }
    LifecycleResumeEffect(context) {
        now = read(context)
        onPauseOrDispose {}
    }
    return now
}

@Composable
fun CatchingSetupPage(
    chosen: MusicApp?,
    openByDefault: OpenByDefault,
    listed: MusicAppsOutcome?,
    loadMusicApps: () -> Unit,
    pickAMusicApp: () -> Unit,
    onBack: () -> Unit
) {
    BackHandler(onBack = onBack)
    val context = LocalContext.current
    val allAdded = openByDefault.state == OpenByDefault.State.On
    SettingsPage(stringResource(R.string.catchingTitle), onBack) {
        Column(
            Modifier.padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(24.dp)
        ) {
            Text(
                if (chosen == null) {
                    stringResource(R.string.catchingWhatNoneSaved)
                } else {
                    stringResource(R.string.catchingWhat, chosen.name)
                },
                fontSize = 17.sp
            )
            var number = 1
            if (chosen == null) {
                SetupStep(
                    number++,
                    done = false,
                    stringResource(R.string.catchingPickMusicApp),
                    stringResource(R.string.catchingPickMusicAppWhy)
                ) { WideButton(stringResource(R.string.changeMenuLabel), filled = false, onClick = pickAMusicApp) }
            }
            SetupStep(
                number++,
                done = allAdded,
                stringResource(R.string.catchingAddLink),
                stringResource(R.string.catchingAddLinkWhere)
            ) {
                WideButton(stringResource(R.string.catchingOpenByDefault), filled = false) {
                    OpenByDefault.openAndroidsPage(context)
                }
            }
            SetupStep(
                number,
                done = allAdded,
                stringResource(R.string.catchingTickAddresses),
                stringResource(R.string.catchingGreyAddresses)
            )
        }
        LabelAndValue(
            stringResource(R.string.musicAppsListLabel),
            stringResource(openByDefault.state.text),
            Modifier
                .fillMaxWidth()
                .semantics(mergeDescendants = true) { heading() }
                .padding(start = 20.dp, end = 20.dp, top = 16.dp),
            labelWeight = FontWeight.SemiBold
        )
        MusicAppsListed(listed, loadMusicApps) { musicApp ->
            if (musicApp.id in MusicAppLinkHosts.BY_MUSIC_APP) AddedOrNot(musicApp, openByDefault.isAdded(musicApp.id))
        }
    }
}

/** The number and its words are one element for a screen reader, and the button follows them. */
@Composable
private fun SetupStep(number: Int, done: Boolean, title: String, detail: String, button: @Composable () -> Unit = {}) {
    // From the text's own size, so the circle grows with the number in it: Android enlarges small text more than large.
    val circle = with(LocalDensity.current) { STEP_NUMBER.toDp() } * 1.9f
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(
            Modifier.fillMaxWidth().semantics(mergeDescendants = true) {},
            horizontalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Ring(circle) {
                if (done) {
                    Icon(
                        painterResource(R.drawable.ic_check),
                        contentDescription = stringResource(R.string.done),
                        tint = MaterialTheme.colorScheme.onBackground,
                        modifier = Modifier.size(circle * 0.6f)
                    )
                } else {
                    Text("$number", fontSize = STEP_NUMBER, lineHeight = STEP_NUMBER, fontWeight = FontWeight.SemiBold)
                }
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(title, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
                Text(detail, fontSize = 15.sp, color = Look.Colours.current.muted)
            }
        }
        button()
    }
}

@Composable
private fun AddedOrNot(musicApp: MusicApp, added: Boolean) = SettingsRow(onClick = null) {
    MusicAppMark(musicApp.id, musicApp.name, 24.dp)
    LabelAndValue(
        musicApp.name,
        stringResource(if (added) R.string.catchingAdded else R.string.catchingNotAdded),
        Modifier.weight(1f)
    )
}
