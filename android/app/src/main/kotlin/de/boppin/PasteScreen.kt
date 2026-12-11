package de.boppin

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.displayCutout
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBars
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope

/** The Paste box outlives the activity, so a paste under way survives turning the phone or switching to dark. */
class PasteBoxModel : ViewModel() {
    private val api = BoppinApi(BuildConfig.API_BASE)
    val box =
        PasteBox(
            viewModelScope,
            makeBop = api::makeBop,
            liveBop = { bop -> liveBop(bop, api.liveLinks(bop.id)) },
            suggest = api::suggestions,
        )
}

/**
 * The first screen, as boppin.de's landing page: the wordmark and the Paste box sitting on the record's top edge. A
 * paste lands the Maker on the bop's Bop page, never Auto-opened, and back returns to an empty box. The gear top-right
 * opens Settings, as the Bop page's footer does. On the first open the slides come first.
 */
@Composable
fun PasteScreen(box: PasteBox, settings: SettingsModel) {
    val state by box.state.collectAsState()
    val panel by box.panel.collectAsState()
    var text by rememberSaveable { mutableStateOf("") }
    var inSettings by rememberSaveable { mutableStateOf(false) }
    var howToShare by rememberSaveable { mutableStateOf(false) }
    var slides by rememberSaveable { mutableStateOf(!settings.firstOpen.slidesShown) }
    // Settings takes the place of the screen it was opened from, and back returns to it as it was left: the Bop page
    // scrolled to the footer, More apps open or not.
    val bopPageState = rememberSaveableStateHolder()
    if (slides) {
        LaunchedEffect(Unit) { settings.firstOpen.slidesOpened() }
        FirstOpenSlides(settings.firstOpen, settings.musicApps, done = { slides = false })
        return
    }
    // Slide 1 alone, over Settings or the Bop page, which back and Done return to.
    if (howToShare) {
        BackHandler { howToShare = false }
        HowToShareSlide(stringResource(R.string.done)) { howToShare = false }
        return
    }
    if (inSettings) {
        SettingsScreen(settings.saved, settings.musicApps, openHowToShare = { howToShare = true }, onBack = { inSettings = false })
        return
    }
    val made = state as? PasteBox.State.Made
    if (made != null) {
        BackHandler {
            text = ""
            box.leftBopPage()
            // "next time?" belongs to the Bop page it was asked on: left unanswered, it was dismissed.
            settings.firstOpen.answer(yes = false)
        }
        val saved by settings.saved.musicApp.collectAsState()
        bopPageState.SaveableStateProvider(made.bop.id) {
            BopPage(
                made.bop,
                maker = true,
                saved = saved?.id,
                openSettings = { inSettings = true },
                openHowToShare = { howToShare = true },
                opened = settings.firstOpen::opened,
                bottom = { NextTimeCard(settings.firstOpen) },
            )
        }
        return
    }
    // Slides in from the right as on boppin.de, except in a Screens run. The system's animator scale shortens it,
    // to nothing when animations are off.
    val recordIn = remember { Animatable(if (BuildConfig.SCREENS_RUN) 1f else 0f) }
    LaunchedEffect(Unit) { recordIn.animateTo(1f, tween(durationMillis = 1000, delayMillis = 100, easing = CubicBezierEasing(0.2f, 0.8f, 0.2f, 1f))) }
    BoxWithConstraints(
        // The keyboard covers the record rather than moving it.
        Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.systemBars.union(WindowInsets.displayCutout)),
    ) {
        val deck = Deck(maxWidth, maxHeight)
        // A background, as boppin.de's fixed `.deck`, so the record, wider than the screen, never widens the column.
        TurningRecord(
            playing = state == PasteBox.State.Bopping,
            modifier =
                Modifier
                    .offset(x = maxWidth + (deck.x - maxWidth) * recordIn.value, y = deck.y)
                    .wrapContentSize(Alignment.TopStart, unbounded = true)
                    .size(deck.diameter),
        )
        Column(
            modifier =
                Modifier
                    .align(Alignment.TopCenter)
                    .widthIn(max = 600.dp)
                    .fillMaxWidth()
                    // The Suggestions stop above the keyboard, with a gap, as on boppin.de; the column stays put.
                    .windowInsetsPadding(WindowInsets.ime)
                    .padding(start = 20.dp, end = 20.dp, top = deck.contentTop, bottom = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(32.dp),
        ) {
            Image(
                painter = painterResource(R.drawable.wordmark),
                contentDescription = Boppin.NAME,
                modifier = Modifier.widthIn(max = 220.dp).semantics { heading() },
                colorFilter = ColorFilter.tint(MaterialTheme.colorScheme.onBackground),
            )
            Column(Modifier.weight(1f, fill = false), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                PasteField(
                    text = text,
                    bopping = state == PasteBox.State.Bopping,
                    onChange = { new ->
                        val old = text
                        text = new
                        box.changed(old, new)
                    },
                    onGo = { box.submit(text) },
                )
                SuggestionsPanel(panel, pick = box::pick, modifier = Modifier.weight(1f, fill = false))
                (state as? PasteBox.State.Refused)?.let { RefusalNote(it.refusal, canTryAgain = box.canTryAgain, tryAgain = box::tryAgain) }
            }
        }
        // Over the corner, as on iOS, so Settings is there before the first paste.
        IconButton(onClick = { inSettings = true }, modifier = Modifier.align(Alignment.TopEnd).padding(end = 8.dp).size(48.dp)) {
            Icon(painterResource(R.drawable.ic_settings), contentDescription = stringResource(R.string.settings), tint = MaterialTheme.colorScheme.onBackground)
        }
    }
}

/**
 * Where boppin.de puts its record on a phone (`.deck` in ../website/src/styles.ts): under the Paste box, a third of
 * it past the right edge, its foot clear of the bottom, and the box lifted to sit on its top edge.
 */
private class Deck(screenWidth: Dp, screenHeight: Dp) {
    val diameter: Dp = maxOf(280.dp, minOf(screenWidth * 1.3f, 760.dp, screenHeight - 340.dp))
    val x: Dp = screenWidth - diameter * 0.7f
    val y: Dp = screenHeight - 64.dp - diameter
    val contentTop: Dp = maxOf(24.dp, y - 170.dp)
}

/** boppin.de's `.field`: the box, with "bopping" in it while a paste converts. */
@Composable
private fun PasteField(text: String, bopping: Boolean, onChange: (String) -> Unit, onGo: () -> Unit) {
    val ink = MaterialTheme.colorScheme.onBackground
    val shape = RoundedCornerShape(16.dp)
    Row(
        modifier =
            Modifier
                .fillMaxWidth()
                // Opaque, as boppin.de's `--fill-solid`, so the black record never shows through under the text.
                .background(MaterialTheme.colorScheme.background, shape)
                .background(BoppinColors.fill, shape)
                .border(BorderStroke(1.dp, BoppinColors.line), shape)
                .padding(6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        BasicTextField(
            value = text,
            onValueChange = onChange,
            modifier = Modifier.weight(1f).heightIn(min = 52.dp).padding(start = 14.dp).testTag("paste-box"),
            textStyle = TextStyle(color = ink, fontSize = 17.sp),
            singleLine = true,
            // A Screens run hides the cursor: its blink caught at a different moment fails the comparison.
            cursorBrush = SolidColor(if (BuildConfig.SCREENS_RUN) Color.Transparent else ink),
            keyboardOptions =
                KeyboardOptions(
                    capitalization = KeyboardCapitalization.None,
                    autoCorrectEnabled = false,
                    keyboardType = KeyboardType.Uri,
                    imeAction = ImeAction.Go,
                ),
            keyboardActions = KeyboardActions(onGo = { onGo() }),
            decorationBox = { field ->
                Box(contentAlignment = Alignment.CenterStart) {
                    if (text.isEmpty()) Text(stringResource(R.string.pasteBoxPlaceholder), color = BoppinColors.muted, fontSize = 17.sp)
                    field()
                }
            },
        )
        if (bopping) {
            Text(
                stringResource(R.string.pasteBoxBopping),
                color = BoppinColors.muted,
                fontSize = 16.sp,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.padding(start = 8.dp, end = 14.dp).semantics { liveRegion = LiveRegionMode.Polite },
            )
        }
    }
}

/** boppin.de's `.error` under the box, with Try again only where trying again can help. */
@Composable
private fun RefusalNote(refusal: Refusal, canTryAgain: Boolean, tryAgain: () -> Unit) {
    val ink = MaterialTheme.colorScheme.onBackground
    val shape = RoundedCornerShape(12.dp)
    Column(
        modifier =
            Modifier
                .fillMaxWidth()
                .background(MaterialTheme.colorScheme.background, shape)
                .border(BorderStroke(1.dp, ink), shape)
                .padding(horizontal = 16.dp, vertical = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(
            Texts.says(refusal, LocalResources.current),
            color = ink,
            fontSize = 15.sp,
            textAlign = TextAlign.Center,
            modifier = Modifier.testTag("refusal").semantics { liveRegion = LiveRegionMode.Polite },
        )
        if (canTryAgain) {
            OutlinedButton(
                onClick = tryAgain,
                shape = shape,
                border = BorderStroke(1.dp, BoppinColors.lineStrong),
                contentPadding = PaddingValues(horizontal = 20.dp),
                modifier = Modifier.heightIn(min = 48.dp),
            ) {
                Text(stringResource(R.string.tryAgain), color = ink, fontSize = 15.sp, fontWeight = FontWeight.Medium)
            }
        }
    }
}
