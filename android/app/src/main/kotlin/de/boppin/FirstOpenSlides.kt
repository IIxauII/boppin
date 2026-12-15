package de.boppin

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp

/**
 * The two slides a new person sees once, on first open: how to share, then where boppin links should open. Back on
 * slide 2 returns to slide 1.
 */
@Composable
fun FirstOpenSlides(firstOpen: FirstOpen, musicApps: MusicAppsList, done: () -> Unit) {
    var onWhereLinksOpen by rememberSaveable { mutableStateOf(false) }
    val listed by musicApps.listed.collectAsState()
    // Read while slide 1 is up, so slide 2 usually opens on the list.
    LaunchedEffect(Unit) { musicApps.loadOnce() }
    val skipped = FirstOpen.skipsWhereLinksOpen(listed)
    LaunchedEffect(skipped, onWhereLinksOpen) { if (skipped && onWhereLinksOpen) done() }
    if (!onWhereLinksOpen) {
        HowToShareSlide(stringResource(R.string.next)) { if (skipped) done() else onWhereLinksOpen = true }
        return
    }
    BackHandler { onWhereLinksOpen = false }
    WhereLinksOpenSlide(listed, notNow = done) { musicApp ->
        firstOpen.chose(musicApp)
        done()
    }
}

/** Slide 1, also opened alone from Settings and the Bop page's footer. */
@Composable
fun HowToShareSlide(button: String, action: () -> Unit) {
    Slide(stringResource(R.string.howToShare), bottom = { WideButton(button, filled = true, onClick = action) }) {
        Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
            Step(stringResource(R.string.howToShareTapShare)) { StepIcon(R.drawable.ic_share) }
            Step(stringResource(R.string.howToShareTapMore)) { StepIcon(R.drawable.ic_more) }
            Step(stringResource(R.string.howToShareTapBoppin)) { TurningRecord(tappable = false, modifier = Modifier.size(Look.Measures.slideStepMark)) }
            Step(stringResource(R.string.howToShareOpenInBoppin, stringResource(R.string.openInBoppinTitle))) { StepIcon(R.drawable.ic_open) }
        }
    }
}

@Composable
private fun WhereLinksOpenSlide(listed: MusicAppsOutcome?, notNow: () -> Unit, choose: (MusicApp) -> Unit) {
    Slide(stringResource(R.string.whereLinksOpen), bottom = { WideButton(stringResource(R.string.notNow), filled = false, onClick = notNow) }) {
        if (listed !is MusicAppsOutcome.Listed) {
            Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = MaterialTheme.colorScheme.onBackground, modifier = Modifier.size(28.dp))
            }
            return@Slide
        }
        val edge = Look.Colours.current.musicAppEdge
        val name = stringResource(R.string.musicAppsListLabel)
        Column(Modifier.semantics { contentDescription = name }, verticalArrangement = Arrangement.spacedBy(Look.Measures.musicAppsGap)) {
            for (musicApp in listed.musicApps.musicApps) {
                val shape = RoundedCornerShape(Look.Measures.musicAppRadius)
                Row(
                    modifier =
                        Modifier
                            .fillMaxWidth()
                            .heightIn(min = Look.Measures.musicAppRow)
                            .border(BorderStroke(1.dp, edge), shape)
                            .tappableRow(shape) { choose(musicApp) }
                            .padding(start = Look.Measures.musicAppPaddingLeading, end = Look.Measures.musicAppPaddingTrailing),
                    horizontalArrangement = Arrangement.spacedBy(Look.Measures.musicAppGap),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    MusicAppMark(musicApp.id, musicApp.name, Look.Measures.musicAppMark)
                    Text(musicApp.name, fontSize = Look.Measures.musicAppText, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(vertical = 8.dp))
                }
            }
        }
    }
}

/**
 * A slide's column, as wide as a phone's at most: its title, what it holds scrolling under it, and its button held at
 * the bottom. It draws no ground of its own: the paper grain behind every screen shows through.
 */
@Composable
private fun Slide(title: String, bottom: @Composable () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing), horizontalAlignment = Alignment.CenterHorizontally) {
        Column(
            Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .widthIn(max = Look.Measures.column)
                .fillMaxWidth()
                .padding(start = Look.Measures.columnPadding, end = Look.Measures.columnPadding, top = 40.dp, bottom = 12.dp),
            verticalArrangement = Arrangement.spacedBy(32.dp),
        ) {
            Text(
                title,
                fontSize = Look.Measures.title,
                fontWeight = FontWeight.Bold,
                letterSpacing = Look.Measures.titleTracking.em,
                lineHeight = Look.Measures.titleLineHeight.em,
                modifier = Modifier.semantics { heading() },
            )
            content()
        }
        Box(Modifier.widthIn(max = Look.Measures.column).fillMaxWidth().padding(horizontal = Look.Measures.columnPadding, vertical = 12.dp)) { bottom() }
    }
}

@Composable
private fun Step(text: String, icon: @Composable () -> Unit) {
    Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.clearAndSetSemantics {}) { icon() }
        Text(text, fontSize = 17.sp, modifier = Modifier.weight(1f))
    }
}

/** Drawn as a share screen draws its button, in a ring, so the person knows it when they see it. */
@Composable
private fun StepIcon(icon: Int) {
    Box(Modifier.size(Look.Measures.slideStepMark).border(BorderStroke(1.dp, Look.Colours.current.lineStrong), CircleShape), contentAlignment = Alignment.Center) {
        Icon(painterResource(icon), contentDescription = null, tint = MaterialTheme.colorScheme.onBackground, modifier = Modifier.size(20.dp))
    }
}

/** boppin.de's `.btn`: filled in the page's ink, or outlined. */
@Composable
private fun WideButton(label: String, filled: Boolean, onClick: () -> Unit) {
    val ink = MaterialTheme.colorScheme.onBackground
    val shape = RoundedCornerShape(Look.Measures.buttonRadius)
    Box(
        modifier =
            Modifier
                .fillMaxWidth()
                .heightIn(min = 52.dp)
                .clip(shape)
                .background(if (filled) ink else Color.Transparent, shape)
                .border(BorderStroke(1.dp, if (filled) ink else Look.Colours.current.lineStrong), shape)
                .clickable(role = Role.Button, onClick = onClick)
                .padding(horizontal = 12.dp, vertical = 8.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            label,
            color = if (filled) MaterialTheme.colorScheme.background else ink,
            fontSize = 17.sp,
            fontWeight = FontWeight.SemiBold,
            textAlign = TextAlign.Center,
        )
    }
}

/**
 * "Go straight to … next time?" held at the bottom of the Bop page the person came back to, as boppin.de's save
 * offer. A card in the page, not a dialog, so its text grows with the person's text size and the page stays readable
 * above it. TalkBack names it as a pane when it appears. Left unanswered, it goes with its Bop page
 * (`../libs/catalog/cases/next-time.json`): it tells [FirstOpen] which page it is held on.
 */
@Composable
fun NextTimeCard(firstOpen: FirstOpen) {
    val bopPage = LocalBopPage.current
    LaunchedEffect(bopPage) { firstOpen.showing(bopPage) }
    val musicApp = firstOpen.asking.collectAsState().value ?: return
    val question = stringResource(R.string.nextTimeQuestion, musicApp.name)
    val shape = RoundedCornerShape(Look.Measures.buttonRadius)
    Column(
        modifier =
            Modifier
                .padding(start = Look.Measures.bopPagePaddingHorizontal, end = Look.Measures.bopPagePaddingHorizontal, bottom = 8.dp)
                .widthIn(max = Look.Measures.bopPage - Look.Measures.bopPagePaddingHorizontal * 2)
                .fillMaxWidth()
                .paperGrain(shape = shape)
                .border(BorderStroke(1.dp, MaterialTheme.colorScheme.onBackground), shape)
                .semantics { paneTitle = question }
                .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(question, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
            Text(stringResource(R.string.nextTimeDetail), fontSize = 15.sp, color = Look.Colours.current.muted)
        }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            WideButton(stringResource(R.string.nextTimeYes), filled = true) { firstOpen.answer(yes = true) }
            WideButton(stringResource(R.string.notNow), filled = false) { firstOpen.answer(yes = false) }
        }
    }
}
