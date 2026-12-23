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
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp

@Composable
fun FirstOpenSlides(firstOpen: FirstOpen, musicApps: MusicAppsList, setUpCatching: () -> Unit, done: () -> Unit) {
    var onWhereLinksOpen by rememberSaveable { mutableStateOf(false) }
    var pickedName by rememberSaveable { mutableStateOf<String?>(null) }
    val listed by musicApps.listed.collectAsState()
    // Read while slide 1 is up, so slide 2 usually opens on the list.
    LaunchedEffect(Unit) { musicApps.loadOnce() }
    val skipped = FirstOpen.skipsWhereLinksOpen(listed)
    LaunchedEffect(skipped, onWhereLinksOpen, pickedName) {
        if (skipped && onWhereLinksOpen && pickedName == null) done()
    }
    if (!onWhereLinksOpen) {
        // No link here: it would leave the slides for good before slides 2 and 3 offer the same.
        HowToShareSlide(stringResource(R.string.next), openCatchingSetting = null) {
            if (skipped) done() else onWhereLinksOpen = true
        }
        return
    }
    pickedName?.let { musicAppName ->
        BackHandler { pickedName = null }
        SentASongSlide(musicAppName, setUpCatching, notNow = done)
        return
    }
    BackHandler { onWhereLinksOpen = false }
    WhereLinksOpenSlide(listed, notNow = done) { musicApp ->
        firstOpen.chose(musicApp)
        pickedName = musicApp.name
    }
}

@Composable
fun HowToShareAlone(openCatchingSetting: () -> Unit, done: () -> Unit) {
    BackHandler(onBack = done)
    HowToShareSlide(stringResource(R.string.done), openCatchingSetting, action = done)
}

@Composable
private fun HowToShareSlide(button: String, openCatchingSetting: (() -> Unit)?, action: () -> Unit) {
    Slide(stringResource(R.string.howToShare), bottom = { WideButton(button, filled = true, onClick = action) }) {
        Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
            Step(stringResource(R.string.howToShareTapShare)) { StepIcon(R.drawable.ic_share) }
            Step(stringResource(R.string.howToShareTapMore)) { StepIcon(R.drawable.ic_more) }
            Step(stringResource(R.string.howToShareTapBoppin)) {
                TurningRecord(tappable = false, modifier = Modifier.size(Look.Measures.slideStepMark))
            }
            Step(stringResource(R.string.howToShareOpenInBoppin, stringResource(R.string.openInBoppinTitle))) {
                StepIcon(R.drawable.ic_open)
            }
            Step(sentASong(openCatchingSetting)) { StepIcon(R.drawable.ic_play) }
        }
    }
}

@Composable
private fun sentASong(openCatchingSetting: (() -> Unit)?): AnnotatedString {
    val setting = stringResource(R.string.catchingTitle)
    val text = stringResource(R.string.howToShareSentASong, setting, stringResource(R.string.openInMyMusicAppTitle))
    if (openCatchingSetting == null) return AnnotatedString(text)
    val underlined = TextLinkStyles(SpanStyle(textDecoration = TextDecoration.Underline))
    val link = LinkAnnotation.Clickable("catching", underlined) { openCatchingSetting() }
    val start = text.lastIndexOf(setting)
    return buildAnnotatedString {
        append(text)
        addLink(link, start, start + setting.length)
    }
}

@Composable
private fun WhereLinksOpenSlide(listed: MusicAppsOutcome?, notNow: () -> Unit, choose: (MusicApp) -> Unit) {
    Slide(
        stringResource(R.string.whereLinksOpen),
        bottom = { WideButton(stringResource(R.string.notNow), filled = false, onClick = notNow) }
    ) {
        if (listed !is MusicAppsOutcome.Listed) {
            Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(
                    color = MaterialTheme.colorScheme.onBackground,
                    modifier = Modifier.size(28.dp)
                )
            }
            return@Slide
        }
        val name = stringResource(R.string.musicAppsListLabel)
        Column(
            Modifier.semantics { contentDescription = name },
            verticalArrangement = Arrangement.spacedBy(Look.Measures.musicAppsGap)
        ) {
            for (musicApp in listed.musicApps.musicApps) MusicAppRow(musicApp, onClick = { choose(musicApp) })
        }
    }
}

@Composable
private fun SentASongSlide(musicAppName: String, setUp: () -> Unit, notNow: () -> Unit) {
    Slide(
        stringResource(R.string.sentASongTitle),
        bottom = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                WideButton(stringResource(R.string.setUp), filled = true, onClick = setUp)
                WideButton(stringResource(R.string.notNow), filled = false, onClick = notNow)
            }
        }
    ) {
        val entry = stringResource(R.string.openInMyMusicAppTitle)
        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
            WayToOpen(entry, stringResource(R.string.sentASongShareIt, musicAppName)) { EntryInTheShareSheet(entry) }
            WayToOpen(
                stringResource(R.string.catchingTitle),
                stringResource(R.string.sentASongTapTheLink, musicAppName)
            )
        }
    }
}

/** Silent to a screen reader, which hears the same name from the heading above. */
@Composable
private fun EntryInTheShareSheet(name: String) {
    Row(
        Modifier.clearAndSetSemantics {},
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        TurningRecord(tappable = false, modifier = Modifier.size(Look.Measures.slideStepMark))
        Text(name, fontSize = 15.sp)
    }
}

@Composable
private fun WayToOpen(name: String, how: String, picture: @Composable () -> Unit = {}) {
    Column(
        Modifier
            .fillMaxWidth()
            .border(
                BorderStroke(1.dp, Look.Colours.current.lineStrong),
                RoundedCornerShape(Look.Measures.buttonRadius)
            )
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Text(name, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
        Text(how, fontSize = 17.sp)
        picture()
    }
}

@Composable
private fun Slide(title: String, bottom: @Composable () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Column(
            Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .widthIn(max = Look.Measures.column)
                .fillMaxWidth()
                .padding(
                    start = Look.Measures.columnPadding,
                    end = Look.Measures.columnPadding,
                    top = 40.dp,
                    bottom = 12.dp
                ),
            verticalArrangement = Arrangement.spacedBy(32.dp)
        ) {
            Text(
                title,
                fontSize = Look.Measures.title,
                fontWeight = FontWeight.Bold,
                letterSpacing = Look.Measures.titleTracking.em,
                lineHeight = Look.Measures.titleLineHeight.em,
                modifier = Modifier.semantics { heading() }
            )
            content()
        }
        Box(
            Modifier.widthIn(max = Look.Measures.column).fillMaxWidth().padding(
                horizontal = Look.Measures.columnPadding,
                vertical = 12.dp
            )
        ) { bottom() }
    }
}

@Composable
private fun Step(text: String, icon: @Composable () -> Unit) = Step(AnnotatedString(text), icon)

@Composable
private fun Step(text: AnnotatedString, icon: @Composable () -> Unit) {
    Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.clearAndSetSemantics {}) { icon() }
        Text(text, fontSize = 17.sp, modifier = Modifier.weight(1f))
    }
}

@Composable
private fun StepIcon(icon: Int) {
    Box(
        Modifier.size(Look.Measures.slideStepMark).border(
            BorderStroke(1.dp, Look.Colours.current.lineStrong),
            CircleShape
        ),
        contentAlignment = Alignment.Center
    ) {
        Icon(
            painterResource(icon),
            contentDescription = null,
            tint = MaterialTheme.colorScheme.onBackground,
            modifier = Modifier.size(20.dp)
        )
    }
}

@Composable
internal fun WideButton(label: String, filled: Boolean, onClick: () -> Unit) {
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
        contentAlignment = Alignment.Center
    ) {
        Text(
            label,
            color = if (filled) MaterialTheme.colorScheme.background else ink,
            fontSize = 17.sp,
            fontWeight = FontWeight.SemiBold,
            textAlign = TextAlign.Center
        )
    }
}

@Composable
fun NextTimeCard(firstOpen: FirstOpen) {
    val bopPage = LocalBopPage.current
    LaunchedEffect(bopPage) { firstOpen.showing(bopPage) }
    val musicApp = firstOpen.asking.collectAsState().value ?: return
    QuestionCard(
        stringResource(R.string.nextTimeQuestion, musicApp.name),
        stringResource(R.string.nextTimeDetail),
        Modifier
            .padding(
                start = Look.Measures.bopPagePaddingHorizontal,
                end = Look.Measures.bopPagePaddingHorizontal,
                bottom = 8.dp
            )
            .widthIn(max = Look.Measures.bopPage - Look.Measures.bopPagePaddingHorizontal * 2)
    ) {
        WideButton(stringResource(R.string.nextTimeYes), filled = true) { firstOpen.answer(yes = true) }
        WideButton(stringResource(R.string.notNow), filled = false) { firstOpen.answer(yes = false) }
    }
}

/**
 * A card in the page, not a dialog, so its text grows with the person's text size and the page stays readable above it.
 */
@Composable
internal fun QuestionCard(
    question: String,
    detail: String,
    modifier: Modifier,
    answers: @Composable ColumnScope.() -> Unit
) {
    val shape = RoundedCornerShape(Look.Measures.buttonRadius)
    Column(
        modifier =
            modifier
                .fillMaxWidth()
                .paperGrain(shape = shape)
                .border(BorderStroke(1.dp, MaterialTheme.colorScheme.onBackground), shape)
                .semantics { paneTitle = question }
                .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(question, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
            Text(detail, fontSize = 15.sp, color = Look.Colours.current.muted)
        }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp), content = answers)
    }
}
