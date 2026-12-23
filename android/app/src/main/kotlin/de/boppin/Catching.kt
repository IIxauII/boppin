package de.boppin

import android.content.Context
import android.content.SharedPreferences
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.edit
import androidx.lifecycle.compose.LifecycleResumeEffect

/** An app can't take its addresses back from Android, so switched off, boppin steps aside for every caught link. */
class CatchingSwitch(context: Context) {
    private val kept: SharedPreferences = context.getSharedPreferences("catching", Context.MODE_PRIVATE)

    var off: Boolean
        get() = kept.getBoolean(OFF, false)
        set(value) = kept.edit { putBoolean(OFF, value) }

    private companion object {
        const val OFF = "off"
    }
}

/** Read again each time the boppin app comes to the front, as a person adds the addresses in Android's settings. */
@Composable
private fun openByDefaultNow(read: (Context) -> OpenByDefault): OpenByDefault {
    val context = LocalContext.current
    var now by remember { mutableStateOf(read(context)) }
    LifecycleResumeEffect(context) {
        now = read(context)
        onPauseOrDispose {}
    }
    return now
}

@Composable
fun CatchingSetting(
    savedMusicApp: MusicApp?,
    readOpenByDefault: (Context) -> OpenByDefault,
    settingUpCatching: MutableState<Boolean>
) {
    val context = LocalContext.current
    val openByDefault = openByDefaultNow(readOpenByDefault)
    val switch = remember { CatchingSwitch(context) }
    var switchedOff by remember { mutableStateOf(switch.off) }
    // How many addresses were added when the card came up: it goes once Android's settings changed that.
    var askedWith by rememberSaveable { mutableStateOf<Int?>(null) }
    val added = openByDefault.added.size
    LaunchedEffect(added) { if (askedWith != added) askedWith = null }
    val on = savedMusicApp != null && added > 0 && !switchedOff
    val turn = { turnedOn: Boolean ->
        switch.off = !turnedOn
        switchedOff = !turnedOn
        askedWith = if (turnedOn && added == 0) 0 else null
    }
    LaunchedEffect(settingUpCatching.value) {
        if (settingUpCatching.value) turn(true)
        settingUpCatching.value = false
    }

    CatchingSwitchRow(savedMusicApp, on, turn)
    if (savedMusicApp == null) return
    if (askedWith == added) {
        AddTheAddressesCard(openByDefault.linkHandlingAllowed, notNow = { askedWith = null }) {
            OpenByDefault.openAndroidsPage(context)
        }
    } else if (on && openByDefault.someMissing) {
        SettingsRow(stringResource(R.string.catchingAddMissing), onClick = { askedWith = added }) {}
    }
}

@Composable
private fun CatchingSwitchRow(savedMusicApp: MusicApp?, on: Boolean, turn: (Boolean) -> Unit) {
    val colours = Look.Colours.current
    val enabled = savedMusicApp != null
    SettingsRow(Modifier.switchRow(on, enabled, turn)) {
        Column(Modifier.weight(1f).padding(vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(
                stringResource(R.string.catchingTitle),
                fontSize = 17.sp,
                color = if (enabled) MaterialTheme.colorScheme.onBackground else colours.muted
            )
            Text(
                if (savedMusicApp == null) {
                    stringResource(R.string.catchingPickFirst, stringResource(R.string.changeMenuLabel))
                } else {
                    stringResource(R.string.catchingWhat, savedMusicApp.name)
                },
                fontSize = 15.sp,
                color = colours.muted
            )
        }
        Switch(
            checked = on,
            onCheckedChange = null,
            enabled = enabled,
            colors = SwitchDefaults.colors(
                checkedThumbColor = colours.bg,
                checkedTrackColor = colours.fg,
                checkedBorderColor = colours.fg,
                uncheckedThumbColor = colours.muted,
                uncheckedTrackColor = Color.Transparent,
                uncheckedBorderColor = colours.muted,
                disabledUncheckedThumbColor = colours.lineStrong,
                disabledUncheckedTrackColor = Color.Transparent,
                disabledUncheckedBorderColor = colours.lineStrong
            )
        )
    }
}

@Composable
private fun AddTheAddressesCard(linkHandlingAllowed: Boolean, notNow: () -> Unit, openSettings: () -> Unit) {
    QuestionCard(
        stringResource(R.string.catchingAllowInSettings),
        stringResource(if (linkHandlingAllowed) R.string.catchingAddAll else R.string.catchingAllowThenAddAll),
        Modifier.padding(horizontal = 20.dp, vertical = 8.dp)
    ) {
        WideButton(stringResource(R.string.catchingOpenSettings), filled = true, onClick = openSettings)
        WideButton(stringResource(R.string.notNow), filled = false, onClick = notNow)
    }
}
