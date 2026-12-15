package de.boppin

import android.app.Application
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.selected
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
    val musicApps = MusicAppsList(viewModelScope, BoppinApi(BuildConfig.API_BASE)::musicApps)
    val firstOpen = FirstOpen(application, saved, listed = { musicApps.lastListed })

    /** The Saved music app that counts now, null for Ask each time: what a Claimed link Auto-opens. */
    fun savedMusicApp(): MusicApp? = SavedMusicApp.counts(saved.musicApp.value, musicApps.lastListed)
}

/**
 * The Worker's music apps for Settings and the first open's slide 2, read anew each time Settings opens and again on
 * Try again (`../libs/catalog/cases/music-app-list.json`).
 */
class MusicAppsList(private val scope: CoroutineScope, private val ask: suspend () -> MusicAppsOutcome) {
    private val current = MutableStateFlow<MusicAppsOutcome?>(null)
    private var asking: Job? = null

    /** Null while they are being read. */
    val listed: StateFlow<MusicAppsOutcome?> = current.asStateFlow()

    /** The last list read, kept while the next is read and after one that couldn't be. */
    var lastListed: MusicApps? = null
        private set

    fun loadOnce() {
        if (current.value == null) load()
    }

    /** A read under way isn't asked again. */
    fun load() {
        if (asking?.isActive == true) return
        current.value = null
        asking =
            scope.launch {
                val outcome = ask()
                if (outcome is MusicAppsOutcome.Listed) lastListed = outcome.musicApps
                current.value = outcome
            }
    }
}

/** What Settings shows of the list (`../libs/catalog/cases/music-app-list.json`). */
enum class ListShown { BeingRead, TheList, TheReason, Nothing }

/** With no answer only Try again shows, with no sentence. */
fun MusicAppsOutcome?.shown(): ListShown =
    when (this) {
        null -> ListShown.BeingRead
        is MusicAppsOutcome.Listed -> ListShown.TheList
        is MusicAppsOutcome.Refused -> if (refusal.isNoAnswer) ListShown.Nothing else ListShown.TheReason
    }

/** Only where trying again can help. */
val MusicAppsOutcome?.offersTryAgain: Boolean
    get() = this is MusicAppsOutcome.Refused && refusal.canRetry

/**
 * Where boppin links open, and everything else in one place. Links out open in the browser, never in a browser inside
 * the boppin app.
 */
@Composable
fun SettingsScreen(saved: SavedMusicApp, musicApps: MusicAppsList, openHowToShare: () -> Unit, onBack: () -> Unit) {
    var picking by rememberSaveable { mutableStateOf(false) }
    // Read anew as Settings opens, not again as the phone turns.
    var read by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        if (read) musicApps.loadOnce() else musicApps.load()
        read = true
    }
    if (picking) {
        MusicAppPicker(saved, musicApps, onBack = { picking = false })
        return
    }
    BackHandler(onBack = onBack)
    val context = LocalContext.current
    val chosen = countedMusicApp(saved, musicApps)
    val muted = Look.Colours.current.muted
    SettingsPage(stringResource(R.string.settings), onBack, titleShown = false) {
        SettingsRow(stringResource(R.string.changeMenuLabel), onClick = { picking = true }) {
            Text(chosen?.name ?: stringResource(R.string.askEachTime), color = muted, fontSize = 17.sp)
        }
        HorizontalDivider(thickness = 1.dp, color = Look.Colours.current.line)
        SettingsRow(stringResource(R.string.howToShare), onClick = openHowToShare) {}
        LinkOutRow(stringResource(R.string.privacyLink)) { LinkOut.open(context, Boppin.PRIVACY) }
        LinkOutRow(stringResource(R.string.sourceCode)) { LinkOut.open(context, Boppin.SOURCE_CODE) }
        SettingsRow(stringResource(R.string.version), onClick = null) {
            Text("${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})", color = muted, fontSize = 17.sp)
        }
    }
}

/** The Saved music app that counts by the list last read, as it changes ([SavedMusicApp.counts]). */
@Composable
private fun countedMusicApp(saved: SavedMusicApp, musicApps: MusicAppsList): MusicApp? {
    val kept by saved.musicApp.collectAsState()
    val listed by musicApps.listed.collectAsState()
    return SavedMusicApp.counts(kept, (listed as? MusicAppsOutcome.Listed)?.musicApps ?: musicApps.lastListed)
}

/**
 * boppin.de's Change menu: Ask each time, then every music app in the Worker's order for the person's country. A tap
 * saves it, or clears it for Ask each time, and goes back to Settings.
 */
@Composable
private fun MusicAppPicker(saved: SavedMusicApp, musicApps: MusicAppsList, onBack: () -> Unit) {
    BackHandler(onBack = onBack)
    val chosen = countedMusicApp(saved, musicApps)
    val listed by musicApps.listed.collectAsState()
    val name = stringResource(R.string.musicAppsListLabel)
    SettingsPage(stringResource(R.string.changeMenuLabel), onBack) {
        Column(Modifier.selectableGroup().semantics { contentDescription = name }) {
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
                is MusicAppsOutcome.Refused ->
                    MusicAppsRefused(outcome.refusal, saysWhy = outcome.shown() == ListShown.TheReason, tryAgain = if (outcome.offersTryAgain) musicApps::load else null)
                null ->
                    Box(Modifier.fillMaxWidth().padding(vertical = 16.dp), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = MaterialTheme.colorScheme.onBackground, modifier = Modifier.size(28.dp))
                    }
            }
        }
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
                .tappableRow(RectangleShape, role = Role.RadioButton, onClick = onChoose)
                .semantics { this.selected = selected }
                .padding(horizontal = 20.dp),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) { label() }
        RadioButton(
            selected = selected,
            onClick = null,
            colors = RadioButtonDefaults.colors(selectedColor = MaterialTheme.colorScheme.onBackground, unselectedColor = Look.Colours.current.lineStrong),
        )
    }
}

/** In place of the list after a refusal: its reason unless there was no answer, and Try again where trying again can help. */
@Composable
private fun MusicAppsRefused(refusal: Refusal, saysWhy: Boolean, tryAgain: (() -> Unit)?) {
    Column(
        Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = Look.Measures.notePaddingVertical),
        verticalArrangement = Arrangement.spacedBy(Look.Measures.tryAgainGap),
    ) {
        if (saysWhy) {
            Text(Texts.says(refusal, LocalResources.current), fontSize = Look.Measures.noteText, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        }
        if (tryAgain != null) {
            OutlinedButton(
                onClick = tryAgain,
                shape = RoundedCornerShape(Look.Measures.buttonRadius),
                border = BorderStroke(1.dp, Look.Colours.current.tryAgainEdge),
                contentPadding = PaddingValues(horizontal = 20.dp),
                modifier = Modifier.heightIn(min = Look.Measures.tryAgain),
            ) {
                Text(stringResource(R.string.tryAgain), color = MaterialTheme.colorScheme.onBackground, fontSize = Look.Measures.tryAgainText, fontWeight = FontWeight.Medium)
            }
        }
    }
}

/**
 * A page of Settings: back on top, beside the title where it is shown, then its rows, as wide as a phone's at most. A
 * page whose title isn't shown, as the one behind the Settings button, keeps it as its pane title, which TalkBack
 * announces as it opens. It draws no ground of its own: the paper grain behind every screen shows through.
 */
@Composable
private fun SettingsPage(title: String, onBack: () -> Unit, titleShown: Boolean = true, rows: @Composable ColumnScope.() -> Unit) {
    Box(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing), contentAlignment = Alignment.TopCenter) {
        Column(Modifier.widthIn(max = Look.Measures.column).fillMaxWidth().then(if (titleShown) Modifier else Modifier.semantics { paneTitle = title })) {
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
                .then(if (onClick != null) Modifier.tappableRow(RectangleShape, onClick = onClick) else Modifier)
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
        Icon(painterResource(R.drawable.ic_open), contentDescription = null, tint = Look.Colours.current.muted, modifier = Modifier.size(Look.Measures.endMark))
    }
}
