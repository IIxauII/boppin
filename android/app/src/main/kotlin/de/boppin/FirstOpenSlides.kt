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
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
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
            Step(stringResource(R.string.howToShareTapBoppin)) { TurningRecord(playing = false, tappable = false, modifier = Modifier.size(44.dp)) }
        }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(stringResource(R.string.favoritesHeading), fontSize = 19.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.semantics { heading() })
            Text(stringResource(R.string.pinSteps), fontSize = 17.sp)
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
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (musicApp in listed.musicApps.musicApps) {
                val shape = RoundedCornerShape(12.dp)
                Row(
                    modifier =
                        Modifier
                            .fillMaxWidth()
                            .heightIn(min = 56.dp)
                            .clip(shape)
                            .border(BorderStroke(1.dp, BoppinColors.lineStrong), shape)
                            .clickable(role = Role.Button) { choose(musicApp) }
                            .padding(horizontal = 14.dp),
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    MusicAppMark(musicApp.id, musicApp.name, 24.dp)
                    Text(musicApp.name, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(vertical = 8.dp))
                }
            }
        }
        Text(stringResource(R.string.savedMusicAppKept), color = BoppinColors.muted, fontSize = 13.sp)
    }
}

/** A slide's column, as wide as a phone's at most: its title, what it holds scrolling under it, and its button held at the bottom. */
@Composable
private fun Slide(title: String, bottom: @Composable () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing), horizontalAlignment = Alignment.CenterHorizontally) {
        Column(
            Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .widthIn(max = 600.dp)
                .fillMaxWidth()
                .padding(start = 20.dp, end = 20.dp, top = 40.dp, bottom = 12.dp),
            verticalArrangement = Arrangement.spacedBy(32.dp),
        ) {
            Text(
                title,
                fontSize = 34.sp,
                fontWeight = FontWeight.Bold,
                letterSpacing = (-1.2).sp,
                lineHeight = 38.sp,
                modifier = Modifier.semantics { heading() },
            )
            content()
        }
        Box(Modifier.widthIn(max = 600.dp).fillMaxWidth().padding(horizontal = 20.dp, vertical = 12.dp)) { bottom() }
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
    Box(Modifier.size(44.dp).border(BorderStroke(1.dp, BoppinColors.lineStrong), CircleShape), contentAlignment = Alignment.Center) {
        Icon(painterResource(icon), contentDescription = null, tint = MaterialTheme.colorScheme.onBackground, modifier = Modifier.size(20.dp))
    }
}

/** boppin.de's `.btn`: filled in the page's ink, or outlined. */
@Composable
private fun WideButton(label: String, filled: Boolean, onClick: () -> Unit) {
    val ink = MaterialTheme.colorScheme.onBackground
    val shape = RoundedCornerShape(12.dp)
    Box(
        modifier =
            Modifier
                .fillMaxWidth()
                .heightIn(min = 52.dp)
                .clip(shape)
                .background(if (filled) ink else MaterialTheme.colorScheme.background, shape)
                .border(BorderStroke(1.dp, if (filled) ink else BoppinColors.lineStrong), shape)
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
 * above it. TalkBack names it as a pane when it appears.
 */
@Composable
fun NextTimeCard(firstOpen: FirstOpen) {
    val musicApp = firstOpen.asking.collectAsState().value ?: return
    val question = stringResource(R.string.nextTimeQuestion, musicApp.name)
    val shape = RoundedCornerShape(12.dp)
    Column(
        modifier =
            Modifier
                .padding(start = 20.dp, end = 20.dp, bottom = 8.dp)
                .widthIn(max = 468.dp - 40.dp)
                .fillMaxWidth()
                .background(MaterialTheme.colorScheme.background, shape)
                .border(BorderStroke(1.dp, MaterialTheme.colorScheme.onBackground), shape)
                .semantics { paneTitle = question }
                .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(question, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
            Text(stringResource(R.string.nextTimeDetail), fontSize = 15.sp, color = BoppinColors.muted)
        }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            WideButton(stringResource(R.string.nextTimeYes), filled = true) { firstOpen.answer(yes = true) }
            WideButton(stringResource(R.string.notNow), filled = false) { firstOpen.answer(yes = false) }
        }
    }
}
