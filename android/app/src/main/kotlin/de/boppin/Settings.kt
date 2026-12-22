package de.boppin

import android.app.Application
import android.content.Context
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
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
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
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
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.launch

class SettingsModel(
    application: Application,
    askMusicApps: suspend () -> MusicAppsOutcome = BoppinApi(BuildConfig.API_BASE)::musicApps
) : AndroidViewModel(application) {
    val saved = SavedMusicApp(application)
    val musicApps = MusicAppsList(viewModelScope, saved, askMusicApps)
    val firstOpen = FirstOpen(application, saved)

    private val pick = Channel<Unit>(Channel.CONFLATED)

    val picks: Flow<Unit> = pick.receiveAsFlow()

    fun pickAMusicApp() {
        pick.trySend(Unit)
    }
}

class MusicAppsList(
    private val scope: CoroutineScope,
    private val saved: SavedMusicApp,
    private val ask: suspend () -> MusicAppsOutcome
) {
    private val current = MutableStateFlow<MusicAppsOutcome?>(null)
    private var asking: Job? = null

    val listed: StateFlow<MusicAppsOutcome?> = current.asStateFlow()

    fun loadOnce() {
        if (current.value == null && asking?.isActive != true) load()
    }

    fun load() {
        asking?.cancel()
        current.value = null
        asking =
            scope.launch {
                val outcome = ask()
                if (outcome is MusicAppsOutcome.Listed) saved.listed(outcome.musicApps)
                current.value = outcome
            }
    }
}

enum class ListShown { BeingRead, TheList, TheReason, Nothing }

fun MusicAppsOutcome?.shown(): ListShown = when (this) {
    null -> ListShown.BeingRead
    is MusicAppsOutcome.Listed -> ListShown.TheList
    is MusicAppsOutcome.Refused -> if (refusal.isNoAnswer) ListShown.Nothing else ListShown.TheReason
}

val MusicAppsOutcome?.offersTryAgain: Boolean
    get() = this is MusicAppsOutcome.Refused && refusal.canRetry

@Composable
fun SettingsScreen(
    saved: SavedMusicApp,
    musicApps: MusicAppsList,
    onBack: () -> Unit,
    pickingAMusicApp: MutableState<Boolean> = rememberSaveable { mutableStateOf(false) },
    readOpenByDefault: (Context) -> OpenByDefault = OpenByDefault::read
) {
    var picking by pickingAMusicApp
    var howToShare by rememberSaveable { mutableStateOf(false) }
    var settingCatchingUp by rememberSaveable { mutableStateOf(false) }
    val chosen by saved.musicApp.collectAsState()
    val openByDefault = openByDefaultNow(readOpenByDefault)
    // Saved, so turning the phone doesn't read the list again.
    var read by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        if (read) musicApps.loadOnce() else musicApps.load()
        read = true
    }
    if (picking) {
        MusicAppPicker(saved, musicApps, onBack = { picking = false })
        return
    }
    // Held by Settings, or coming back would count as Settings opening and read the list again.
    if (howToShare) {
        HowToShareAlone(done = { howToShare = false })
        return
    }
    if (settingCatchingUp) {
        CatchingSetupPage(
            chosen,
            openByDefault,
            musicApps.listed.collectAsState().value,
            loadMusicApps = musicApps::load,
            pickAMusicApp = { picking = true },
            onBack = { settingCatchingUp = false }
        )
        return
    }
    BackHandler(onBack = onBack)
    val context = LocalContext.current
    SettingsPage(stringResource(R.string.settings), onBack, titleShown = false) {
        ValueRow(
            stringResource(R.string.changeMenuLabel),
            chosen?.name ?: stringResource(R.string.askEachTime),
            onClick = { picking = true }
        )
        ValueRow(
            stringResource(R.string.catchingTitle),
            stringResource(openByDefault.state.text),
            onClick = { settingCatchingUp = true }
        )
        HorizontalDivider(thickness = 1.dp, color = Look.Colours.current.line)
        SettingsRow(stringResource(R.string.howToShare), onClick = { howToShare = true }) {}
        LinkOutRow(stringResource(R.string.privacyLink)) { LinkOut.open(context, Boppin.PRIVACY) }
        LinkOutRow(stringResource(R.string.sourceCode)) { LinkOut.open(context, Boppin.SOURCE_CODE) }
        ValueRow(
            stringResource(R.string.version),
            versionShown(BuildConfig.VERSION_NAME, BuildConfig.VERSION_CODE),
            onClick = null
        )
    }
}

@Composable
private fun MusicAppPicker(saved: SavedMusicApp, musicApps: MusicAppsList, onBack: () -> Unit) {
    BackHandler(onBack = onBack)
    val chosen by saved.musicApp.collectAsState()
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
            MusicAppsListed(listed, musicApps::load) { musicApp ->
                Choice(chosen?.id == musicApp.id, onChoose = {
                    saved.save(musicApp)
                    onBack()
                }) {
                    MusicAppMark(musicApp.id, musicApp.name, 24.dp)
                    Text(musicApp.name, fontSize = 17.sp)
                }
            }
        }
    }
}

/** The list, or the wait for it, or why there is none. */
@Composable
internal fun MusicAppsListed(listed: MusicAppsOutcome?, load: () -> Unit, row: @Composable (MusicApp) -> Unit) {
    when (listed) {
        is MusicAppsOutcome.Listed -> for (musicApp in listed.musicApps.musicApps) row(musicApp)

        is MusicAppsOutcome.Refused ->
            MusicAppsRefused(
                listed.refusal,
                saysWhy = listed.shown() == ListShown.TheReason,
                tryAgain = if (listed.offersTryAgain) load else null
            )

        null ->
            Box(Modifier.fillMaxWidth().padding(vertical = 16.dp), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(
                    color = MaterialTheme.colorScheme.onBackground,
                    modifier = Modifier.size(28.dp)
                )
            }
    }
}

internal fun versionShown(version: String, build: Int): String = "$version ($build)"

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
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            Modifier.weight(1f),
            horizontalArrangement = Arrangement.spacedBy(14.dp),
            verticalAlignment = Alignment.CenterVertically
        ) { label() }
        RadioButton(
            selected = selected,
            onClick = null,
            colors = RadioButtonDefaults.colors(
                selectedColor = MaterialTheme.colorScheme.onBackground,
                unselectedColor = Look.Colours.current.lineStrong
            )
        )
    }
}

@Composable
private fun MusicAppsRefused(refusal: Refusal, saysWhy: Boolean, tryAgain: (() -> Unit)?) {
    Column(
        Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = Look.Measures.notePaddingVertical),
        verticalArrangement = Arrangement.spacedBy(Look.Measures.tryAgainGap)
    ) {
        if (saysWhy) {
            Text(
                Texts.says(refusal, LocalResources.current),
                fontSize = Look.Measures.noteText,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }
            )
        }
        if (tryAgain != null) TryAgainButton(tryAgain)
    }
}

@Composable
internal fun SettingsPage(
    title: String,
    onBack: () -> Unit,
    titleShown: Boolean = true,
    rows: @Composable ColumnScope.() -> Unit
) {
    Box(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing), contentAlignment = Alignment.TopCenter) {
        Column(
            Modifier.widthIn(max = Look.Measures.column).fillMaxWidth().then(
                if (titleShown) Modifier else Modifier.semantics { paneTitle = title }
            )
        ) {
            Row(
                Modifier.fillMaxWidth().heightIn(min = 64.dp).padding(start = 4.dp, end = 20.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(onClick = onBack, modifier = Modifier.size(48.dp)) {
                    Icon(
                        painterResource(R.drawable.ic_back),
                        contentDescription = stringResource(R.string.back),
                        tint = MaterialTheme.colorScheme.onBackground
                    )
                }
                if (titleShown) {
                    Text(
                        title,
                        fontSize = 22.sp,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(start = 8.dp).semantics { heading() }
                    )
                }
            }
            Column(Modifier.verticalScroll(rememberScrollState()), content = rows)
        }
    }
}

@Composable
private fun SettingsRow(label: String, onClick: () -> Unit, end: @Composable () -> Unit) = SettingsRow(onClick) {
    Text(label, fontSize = 17.sp, modifier = Modifier.weight(1f).padding(vertical = 8.dp))
    end()
}

@Composable
private fun ValueRow(label: String, value: String, onClick: (() -> Unit)?) = SettingsRow(onClick) {
    LabelAndValue(label, value, Modifier.weight(1f))
}

/** The value goes under its label where the two don't fit side by side, as at a large text size. */
@Composable
internal fun LabelAndValue(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    labelWeight: FontWeight = FontWeight.Normal
) {
    FlowRow(
        modifier.padding(vertical = 8.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        itemVerticalAlignment = Alignment.CenterVertically
    ) {
        Text(label, fontSize = 17.sp, fontWeight = labelWeight, modifier = Modifier.padding(end = 14.dp))
        Text(value, fontSize = 17.sp, color = Look.Colours.current.muted)
    }
}

@Composable
private fun SettingsRow(onClick: (() -> Unit)?, content: @Composable RowScope.() -> Unit) {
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
        content = content
    )
}

@Composable
private fun LinkOutRow(label: String, open: () -> Unit) {
    SettingsRow(label, onClick = open) {
        Icon(
            painterResource(R.drawable.ic_open),
            contentDescription = null,
            tint = Look.Colours.current.muted,
            modifier = Modifier.size(Look.Measures.endMark)
        )
    }
}
