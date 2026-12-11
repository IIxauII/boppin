package de.boppin

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.BoxWithConstraintsScope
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.traversalIndex
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import androidx.lifecycle.viewModelScope

/**
 * The Paste box outlives the activity, so a paste under way survives turning the phone or switching to dark. Its text
 * is saved with the activity's state too, so it comes back after Android stopped boppin in the background.
 */
@OptIn(SavedStateHandleSaveableApi::class)
class PasteBoxModel(saved: SavedStateHandle) : ViewModel() {
    private val api = BoppinApi(BuildConfig.API_BASE)
    val box =
        PasteBox(
            viewModelScope,
            makeBop = api::makeBop,
            liveBop = { bop -> liveBop(bop, api.liveLinks(bop.id)) },
            suggest = api::suggestions,
            text = saved.saveable("text") { mutableStateOf("") },
        )
}

/**
 * The first screen: the Paste box at the bottom across the record's lower edge, in a thumb's reach, under the wordmark
 * and the Settings gear. The box rides the keyboard, and the Suggestions, a Song search's note or a refusal's note open
 * above it; [PasteScreenLayout] says where each goes. A paste lands the Maker on the bop's Bop page, never
 * Auto-opened, and back returns to an empty box. The gear top-right opens Settings, as the Bop page's footer does. On
 * the first open the slides come first.
 */
@Composable
fun PasteScreen(box: PasteBox, settings: SettingsModel) {
    val state by box.state.collectAsState()
    val panel by box.panel.collectAsState()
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
    val waiting = state is PasteBox.State.Waiting
    // A refusal or Back leaves the keyboard down: only a tap on the box brings it back.
    val focus = LocalFocusManager.current
    LaunchedEffect(waiting) { if (waiting) focus.clearFocus() }
    // The system's Back stops a paste's wait and stays in boppin, where it would leave the app.
    BackHandler(enabled = waiting) { box.back() }
    // Slides in from the right as on boppin.de, except in a Screens run. The system's animator scale shortens it,
    // to nothing when animations are off.
    val recordIn = remember { Animatable(if (BuildConfig.SCREENS_RUN) 1f else 0f) }
    LaunchedEffect(Unit) { recordIn.animateTo(1f, tween(durationMillis = 1000, delayMillis = 100, easing = slideEasing)) }
    val density = LocalDensity.current
    val safe = WindowInsets.systemBars.union(WindowInsets.displayCutout)
    // The window keeps its size under the keyboard (edge to edge), so the keyboard's height is read, a frame at a time
    // as it rises, and only the box moves with it: the record stays where it rests.
    val keyboard = with(density) { (WindowInsets.ime.getBottom(density) - safe.getBottom(density)).coerceAtLeast(0).toDp() }
    BoxWithConstraints(Modifier.fillMaxSize().windowInsetsPadding(safe)) {
        val layout = PasteScreenLayout(PasteScreenLayout.Screen(maxWidth, maxHeight), keyboard)
        val record = layout.record
        // A background, as boppin.de's fixed `.deck`, so the record, wider than the screen, never widens the column.
        TurningRecord(
            waiting = waiting,
            tellsTheWait = true,
            says = (state as? PasteBox.State.Waiting)?.let { stringResource(it.says) },
            modifier =
                Modifier
                    .offset(x = maxWidth + (record.x - maxWidth) * recordIn.value, y = record.y)
                    .wrapContentSize(Alignment.TopStart, unbounded = true)
                    .size(record.diameter),
        )
        if (layout.topRowShown) {
            Wordmark(layout)
            // Over the corner, as on iOS, so Settings is there before the first paste.
            IconButton(onClick = { inSettings = true }, modifier = Modifier.align(Alignment.TopEnd).padding(end = 8.dp).size(PasteScreenLayout.GEAR)) {
                Icon(painterResource(R.drawable.ic_settings), contentDescription = stringResource(R.string.settings), tint = MaterialTheme.colorScheme.onBackground)
            }
        }
        Column(
            modifier =
                Modifier
                    .align(Alignment.TopCenter)
                    .widthIn(max = 600.dp)
                    .fillMaxSize()
                    .padding(start = 20.dp, end = 20.dp, top = layout.suggestionsTop, bottom = layout.boxPadding)
                    // Read after the wordmark and the gear, though it starts above the resting wordmark.
                    .semantics {
                        isTraversalGroup = true
                        traversalIndex = 1f
                    },
            verticalArrangement = Arrangement.spacedBy(PasteScreenLayout.SUGGESTIONS_GAP, Alignment.Bottom),
        ) {
            val refused = state as? PasteBox.State.Refused
            if (refused != null) {
                // Scrolls where it doesn't fit, its end next to the box.
                Box(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState(), reverseScrolling = true)) {
                    RefusalNote(refused.refusal, canTryAgain = box.canTryAgain, tryAgain = box::tryAgain)
                }
            } else {
                SuggestionsPanel(panel, pick = box::pick, modifier = Modifier.weight(1f, fill = false))
            }
            PasteField(
                text = box.text,
                held = waiting,
                onChange = box::changed,
                onGo = box::submit,
                // TalkBack reads the box, then the best match next to it, going up.
                modifier =
                    Modifier.semantics {
                        isTraversalGroup = true
                        traversalIndex = -1f
                    },
            )
        }
    }
}

/** The wordmark, at its rest above the record or small in the top row beside the gear while the keyboard is up. */
@Composable
private fun BoxWithConstraintsScope.Wordmark(layout: PasteScreenLayout) {
    val motion = tween<Dp>(durationMillis = 450, easing = slideEasing)
    val width by animateDpAsState(layout.wordmark.width, motion, label = "wordmark width")
    val center by animateDpAsState(layout.wordmarkCenter, motion, label = "wordmark centre")
    Image(
        painter = painterResource(R.drawable.wordmark),
        contentDescription = Boppin.NAME,
        modifier =
            Modifier
                .align(Alignment.TopCenter)
                .width(width)
                .centredAt(center)
                .testTag("wordmark")
                .semantics { heading() },
        colorFilter = ColorFilter.tint(MaterialTheme.colorScheme.onBackground),
    )
}

/** Places what it modifies with its middle [y] below the top it would otherwise have. */
private fun Modifier.centredAt(y: Dp): Modifier =
    layout { measurable, constraints ->
        val placeable = measurable.measure(constraints)
        layout(placeable.width, placeable.height) { placeable.place(0, y.roundToPx() - placeable.height / 2) }
    }

/** boppin.de's `.field`: the box. While a wait `held` it, it holds the paste or the typed words, greyed, and takes no edit. */
@Composable
private fun PasteField(text: String, held: Boolean, onChange: (String) -> Unit, onGo: () -> Unit, modifier: Modifier = Modifier) {
    val ink = MaterialTheme.colorScheme.onBackground
    val shape = RoundedCornerShape(16.dp)
    Row(
        modifier =
            modifier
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
            readOnly = held,
            modifier = Modifier.weight(1f).heightIn(min = 52.dp).padding(start = 14.dp).testTag("paste-box"),
            textStyle = TextStyle(color = if (held) BoppinColors.muted else ink, fontSize = 17.sp),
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
    }
}

/** boppin.de's `.error`, just above the box at its width, with Try again only where trying again can help. */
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
