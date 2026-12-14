package de.boppin

import android.app.Application
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/**
 * The Saved music app, the first open's slides and question, and the Worker's music apps once read, outliving the
 * activity as the Paste box does.
 */
class SettingsModel(application: Application) : AndroidViewModel(application) {
    val saved = SavedMusicApp(application)
    val firstOpen = FirstOpen(application, saved)
    val musicApps = MusicAppsList(viewModelScope, BoppinApi(BuildConfig.API_BASE)::musicApps)
}

/** The Worker's music apps for the picker, read once it opens and again on Try again. */
class MusicAppsList(private val scope: CoroutineScope, private val ask: suspend () -> MusicAppsOutcome) {
    private val current = MutableStateFlow<MusicAppsOutcome?>(null)
    private var asking: Job? = null

    /** Null while they are being read. */
    val listed: StateFlow<MusicAppsOutcome?> = current.asStateFlow()

    fun loadOnce() {
        if (current.value == null) load()
    }

    fun load() {
        if (asking?.isActive == true) return
        current.value = null
        asking = scope.launch { current.value = ask() }
    }
}

/**
 * Where boppin links open, and everything else in one place. Links out open in the browser, never in a browser inside
 * the boppin app.
 */
@Composable
fun SettingsScreen(saved: SavedMusicApp, musicApps: MusicAppsList, openHowToShare: () -> Unit, onBack: () -> Unit) {
    var picking by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(Unit) { musicApps.loadOnce() }
    if (picking) {
        MusicAppPicker(saved, musicApps, onBack = { picking = false })
        return
    }
    BackHandler(onBack = onBack)
    val context = LocalContext.current
    val chosen by saved.musicApp.collectAsState()
    SettingsPage(stringResource(R.string.settings), onBack, titleShown = false) {
        SettingsRow(stringResource(R.string.changeMenuLabel), onClick = { picking = true }) {
            Text(chosen?.name ?: stringResource(R.string.askEachTime), color = BoppinColors.muted, fontSize = 17.sp)
        }
        HorizontalDivider(thickness = 1.dp, color = BoppinColors.line)
        SettingsRow(stringResource(R.string.howToShare), onClick = openHowToShare) {}
        LinkOutRow(stringResource(R.string.privacyLink)) { LinkOut.open(context, Boppin.PRIVACY) }
        LinkOutRow(stringResource(R.string.sourceCode)) { LinkOut.open(context, Boppin.SOURCE_CODE) }
        SettingsRow(stringResource(R.string.version), onClick = null) {
            Text(BuildConfig.VERSION_NAME, color = BoppinColors.muted, fontSize = 17.sp)
        }
    }
}

/**
 * boppin.de's Change menu: Ask each time, then every music app in the Worker's order for the person's country. A tap
 * saves it, or clears it for Ask each time, and goes back to Settings.
 */
@Composable
private fun MusicAppPicker(saved: SavedMusicApp, musicApps: MusicAppsList, onBack: () -> Unit) {
    BackHandler(onBack = onBack)
    val chosen by saved.musicApp.collectAsState()
    val listed by musicApps.listed.collectAsState()
    SettingsPage(stringResource(R.string.changeMenuLabel), onBack) {
        Column(Modifier.selectableGroup()) {
            Choice(chosen == null, onChoose = {
                saved.clear()
                onBack()
            }) {
                Text(stringResource(R.string.askEachTime), fontSize = 17.sp)
            }
            when (val outcome = listed) {
                is MusicAppsOutcome.Listed ->
                    for (musicApp in outcome.musicApps.musicApps) {
                        Choice(chosen?.id == musicApp.id, onChoose = {
                            saved.save(musicApp)
                            onBack()
                        }) {
                            MusicAppMark(musicApp.id, musicApp.name, 24.dp)
                            Text(musicApp.name, fontSize = 17.sp)
                        }
                    }
                is MusicAppsOutcome.Refused -> MusicAppsRefused(outcome.refusal, tryAgain = musicApps::load)
                null ->
                    Box(Modifier.fillMaxWidth().padding(vertical = 16.dp), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = MaterialTheme.colorScheme.onBackground, modifier = Modifier.size(28.dp))
                    }
            }
        }
        Text(
            stringResource(R.string.savedMusicAppKept),
            color = BoppinColors.muted,
            fontSize = 13.sp,
            modifier = Modifier.padding(horizontal = 20.dp, vertical = 12.dp),
        )
    }
}

/** A row of the picker, with the system's radio button, which TalkBack reads as selected or not. */
@Composable
private fun Choice(selected: Boolean, onChoose: () -> Unit, label: @Composable () -> Unit) {
    Row(
        modifier =
            Modifier
                .fillMaxWidth()
                .heightIn(min = 56.dp)
                .selectable(selected = selected, role = Role.RadioButton, onClick = onChoose)
                .padding(horizontal = 20.dp),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) { label() }
        RadioButton(
            selected = selected,
            onClick = null,
            colors = RadioButtonDefaults.colors(selectedColor = MaterialTheme.colorScheme.onBackground, unselectedColor = BoppinColors.lineStrong),
        )
    }
}

/** What the refusal says in place of the list, with Try again only where trying again can help. */
@Composable
private fun MusicAppsRefused(refusal: Refusal, tryAgain: () -> Unit) {
    Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(Texts.says(refusal, LocalResources.current), fontSize = 15.sp, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        if (refusal.canRetry) {
            OutlinedButton(
                onClick = tryAgain,
                shape = RoundedCornerShape(12.dp),
                border = BorderStroke(1.dp, BoppinColors.lineStrong),
                contentPadding = PaddingValues(horizontal = 20.dp),
                modifier = Modifier.heightIn(min = 48.dp),
            ) {
                Text(stringResource(R.string.tryAgain), color = MaterialTheme.colorScheme.onBackground, fontSize = 15.sp, fontWeight = FontWeight.Medium)
            }
        }
    }
}

/**
 * A page of Settings: back on top, beside the title where it is shown, then its rows, as wide as a phone's at most. A
 * page whose title isn't shown, as the one behind the Settings button, keeps it as its pane title, which TalkBack
 * announces as it opens.
 */
@Composable
private fun SettingsPage(title: String, onBack: () -> Unit, titleShown: Boolean = true, rows: @Composable ColumnScope.() -> Unit) {
    Box(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing), contentAlignment = Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 600.dp).fillMaxWidth().then(if (titleShown) Modifier else Modifier.semantics { paneTitle = title })) {
            Row(Modifier.fillMaxWidth().heightIn(min = 64.dp).padding(start = 4.dp, end = 20.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onBack, modifier = Modifier.size(48.dp)) {
                    Icon(painterResource(R.drawable.ic_back), contentDescription = stringResource(R.string.back), tint = MaterialTheme.colorScheme.onBackground)
                }
                if (titleShown) {
                    Text(title, fontSize = 22.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(start = 8.dp).semantics { heading() })
                }
            }
            Column(Modifier.verticalScroll(rememberScrollState()), content = rows)
        }
    }
}

/** A label, and what it is set to or where it leads at the end; read as one by TalkBack. */
@Composable
private fun SettingsRow(label: String, onClick: (() -> Unit)?, end: @Composable () -> Unit) {
    Row(
        modifier =
            Modifier
                .fillMaxWidth()
                .heightIn(min = 56.dp)
                .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
                .semantics(mergeDescendants = true) {}
                .padding(horizontal = 20.dp),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, fontSize = 17.sp, modifier = Modifier.weight(1f).padding(vertical = 8.dp))
        end()
    }
}

@Composable
private fun LinkOutRow(label: String, open: () -> Unit) {
    SettingsRow(label, onClick = open) {
        Icon(painterResource(R.drawable.ic_open), contentDescription = null, tint = BoppinColors.muted, modifier = Modifier.size(18.dp))
    }
}
