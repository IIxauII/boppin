package de.boppin

import android.content.res.Configuration
import androidx.activity.BackEventCompat
import androidx.activity.compose.BackHandler
import androidx.activity.compose.PredictiveBackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.AnimationSpec
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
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
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.MotionDurationScale
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.layout
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.hideFromAccessibility
import androidx.compose.ui.semantics.hintText
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTag
import androidx.compose.ui.semantics.traversalIndex
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.withContext

/**
 * The Paste box outlives the activity, so a paste under way survives turning the phone or switching to dark. Its text
 * is saved with the activity's state too, so it comes back after Android stopped boppin in the background.
 */
@OptIn(SavedStateHandleSaveableApi::class)
class PasteBoxModel(saved: SavedStateHandle) : ViewModel() {
    private val api = BoppinApi(BuildConfig.API_BASE)

    /** Whether boppin is on the screen: `MainActivity` says so as it starts and stops. */
    val inSight = MutableStateFlow(true)

    val box =
        PasteBox(
            viewModelScope,
            makeBop = api::makeBop,
            liveBop = { bop, askedAt -> liveBop(bop, { api.liveLinks(bop.id) }, askedAt, inSight) },
            suggest = api::suggestions,
            text = saved.saveable("text") { mutableStateOf("") },
            readBop = api::readBop
        )
}

/**
 * The first screen: the Paste box at the bottom across the record's lower edge, in a thumb's reach, under the wordmark
 * and the Settings button. The box rides the keyboard, and the Suggestions, a Song search's note or a refusal's note
 * open above it; [PasteScreenLayout] says where each goes. A paste lands the Maker on the bop's Bop page, never
 * Auto-opened, and back returns to an empty box. The Settings button top-right opens Settings, as the Bop page's footer
 * does. On the first open the slides come first.
 *
 * The record is the wait and then the Bop page's record ([RecordFlight]): it rises to wait in the middle, and the Bop
 * page arrives around it as it lands half out of the sleeve, where the page's own record takes over. It is drawn once,
 * above the Bop page while the page arrives and under the Paste box, and the sleeve is cut out of it, so it ends behind
 * the sleeve. The predictive back gesture from the Bop page shows the first screen at rest under it.
 *
 * A Claimed link's screen ([ClaimedLinkScreen]) comes over the first screen while its bop is read, and the record rises
 * above it; the Receiver's Bop page arrives around the record as a paste's does. A refusal or Back takes the screen
 * away again, over the first screen as it was left.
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
    val goal = RecordGoal.of(state)
    // One record from the first screen into the sleeve, at one angle throughout, kept while Settings is open.
    val turntable = remember { Turntable() }
    val flight = remember { FlyingRecord(goal.place) }
    val claimed = (state as? PasteBox.State.Waiting)?.claimed
    val claimedScreen = remember { ClaimedLinkScreenMotion() }
    // A Claimed link or Open in boppin's text comes over whatever was open, as iOS rebuilds its stack: Settings, How to
    // share and the Bop page go.
    LaunchedEffect(box) {
        box.arrivals.collect {
            inSettings = false
            howToShare = false
            settings.firstOpen.leftBopPage()
        }
    }
    if (slides) {
        LaunchedEffect(Unit) { settings.firstOpen.slidesOpened() }
        FirstOpenSlides(settings.firstOpen, settings.musicApps, done = { slides = false })
        return
    }
    if (howToShare) {
        HowToShareAlone(done = { howToShare = false })
        return
    }
    if (inSettings) {
        SettingsScreen(settings.saved, settings.musicApps, onBack = { inSettings = false })
        return
    }
    val made = state as? PasteBox.State.Made
    val waiting = state is PasteBox.State.Waiting
    val context = LocalContext.current
    val flownIn by remember { derivedStateOf { flight.goal == RecordGoal.Place.Sleeve && flight.arrived } }
    // Not once the Bop page is left: the flight that takes the record back lives in the first screen.
    val landed = made != null && flownIn
    val recordStill by remember { derivedStateOf { flight.arrived } }
    var backGesture by remember { mutableStateOf<BackEventCompat?>(null) }
    if (made != null) {
        PredictiveBackHandler { gesture ->
            try {
                gesture.collect { backGesture = it }
                // With the page's going, not a frame later in the flight's effect: on a device that frame drew the
                // record in the sleeve's place and no wordmark or box.
                flight.restAfterTheBopPage()
                claimedScreen.goneWithTheBopPage()
                box.leftBopPage()
                settings.firstOpen.leftBopPage()
            } finally {
                backGesture = null
            }
        }
    }
    // A refusal or Back leaves the keyboard down: only a tap on the box brings it back.
    val focus = LocalFocusManager.current
    LaunchedEffect(waiting) { if (waiting) focus.clearFocus() }
    // The system's Back stops a paste's wait and stays in boppin, where it would leave the app.
    BackHandler(enabled = waiting) { box.back() }
    // Slides in from the right as on boppin.de, except in a Screens run. The system's animator scale shortens it,
    // to nothing when animations are off.
    val recordIn = remember { Animatable(if (BuildConfig.SCREENS_RUN) 1f else 0f) }
    LaunchedEffect(Unit) {
        recordIn.animateTo(
            1f,
            tween(durationMillis = Look.Times.launch, delayMillis = Look.Times.launchDelay, easing = Look.Curves.move)
        )
    }
    val density = LocalDensity.current
    val safe = WindowInsets.systemBars.union(WindowInsets.displayCutout)
    // The window keeps its size under the keyboard (edge to edge), so the keyboard's height is read, a frame at a time
    // as it rises, and only the box moves with it: the record stays where it rests.
    val keyboard =
        with(density) { (WindowInsets.ime.getBottom(density) - safe.getBottom(density)).coerceAtLeast(0).toDp() }
    val hardwareKeyboard = LocalConfiguration.current.hardKeyboardHidden == Configuration.HARDKEYBOARDHIDDEN_NO
    var safeArea by remember { mutableStateOf<LayoutCoordinates?>(null) }
    // The Bop page's sleeve, in the safe area, once the page is laid out.
    var sleeve by remember { mutableStateOf<SleeveSizes.Place?>(null) }
    val previewingBack = backGesture != null
    // Over the first screen from the Claimed link's opening until its Bop page has landed, or it is refused or left.
    val receiving = claimed != null || made?.maker == false
    LaunchedEffect(receiving) { claimedScreen.show(receiving, still = animationsOff(context)) }
    val covered by remember { derivedStateOf { claimedScreen.covers } }
    // The back gesture shows the first screen as it leads there, with no Claimed link's screen over it.
    val claimedLinkScreenShown = covered && !previewingBack
    Box(Modifier.fillMaxSize()) {
        if (made != null) {
            val saved by settings.saved.musicApp.collectAsState()
            val handover =
                RecordHandover(
                    turntable,
                    // With animations off the page comes over the still record with its own record half out.
                    shown = landed || flight.still,
                    sleeveAt = { placed ->
                        val area = safeArea ?: return@RecordHandover
                        if (!placed.isAttached || !area.isAttached) return@RecordHandover
                        val bounds = area.localBoundingBoxOf(placed, clipBounds = false)
                        sleeve =
                            with(density) {
                                SleeveSizes.Place(bounds.left.toDp(), bounds.top.toDp(), bounds.width.toDp())
                            }
                    }
                )
            Box(
                Modifier
                    // Under the flying record while it lands, over the first screen once it has.
                    .zIndex(if (landed) 2f else 0f)
                    .graphicsLayer {
                        alpha = flight.pageAlpha()
                        backGesture?.let { gesture ->
                            // Android's own look for going back within an app: the page shrinks towards the finger.
                            val shrunk = 1f - 0.1f * gesture.progress
                            scaleX = shrunk
                            scaleY = shrunk
                            val edge = if (gesture.swipeEdge == BackEventCompat.EDGE_LEFT) 1f else -1f
                            translationX = edge * gesture.progress * (size.width / 20 - 8.dp.toPx())
                            shape = RoundedCornerShape(32.dp * gesture.progress)
                            clip = true
                        }
                    }
            ) {
                bopPageState.SaveableStateProvider(made.bop.id) {
                    BopPage(
                        made.bop,
                        maker = made.maker,
                        saved = saved?.id,
                        openHowToShare = { howToShare = true },
                        opened = settings.firstOpen::opened,
                        handover = handover,
                        bottom = { NextTimeCard(settings.firstOpen) }
                    )
                }
            }
        }
        if (!landed || previewingBack) {
            BoxWithConstraints(
                Modifier
                    .zIndex(1f)
                    .fillMaxSize()
                    .windowInsetsPadding(safe)
                    .onGloballyPositioned { safeArea = it }
                    // Under the Bop page, shown only by the back gesture, it is no part of what a screen reader reads.
                    .then(
                        if (previewingBack) {
                            Modifier.clearAndSetSemantics {
                                testTag = "first-screen-behind"
                                hideFromAccessibility()
                            }
                        } else {
                            Modifier
                        }
                    )
            ) {
                val screen = PasteScreenLayout.Screen(maxWidth, maxHeight)
                // The back gesture shows the first screen as it leads there: at rest, with an empty box.
                val layout =
                    PasteScreenLayout(
                        screen,
                        if (previewingBack) 0.dp else keyboard,
                        waiting = !previewingBack && (waiting || made != null),
                        hardwareKeyboard = hardwareKeyboard
                    )
                val places = { place: RecordGoal.Place ->
                    when (place) {
                        RecordGoal.Place.Rest -> layout.record
                        RecordGoal.Place.Waiting -> RecordFlight.waiting(screen)
                        RecordGoal.Place.Sleeve -> RecordFlight.halfOut(sleeve ?: RecordFlight.sleeve(screen))
                    }
                }
                val placesNow by rememberUpdatedState(places)
                LaunchedEffect(goal.place) {
                    if (goal.place != RecordGoal.Place.Sleeve) sleeve = null
                    flight.fly(goal.place, placesNow, still = animationsOff(context))
                }
                val frame = { if (previewingBack) RecordFlight.Frame(layout.record, 1f) else flight.frame(placesNow) }
                val wordsShown = waiting && recordStill && flight.goal == RecordGoal.Place.Waiting
                FlyingRecordView(
                    // Above the Claimed link's screen, as iOS draws it above the push.
                    modifier = Modifier.zIndex(if (claimedLinkScreenShown) 2f else 0f),
                    frame = frame,
                    // A background, as boppin.de's fixed `.deck`: from the right on the first open.
                    slidIn = { recordIn.value },
                    width = maxWidth,
                    sleeve = { sleeve?.takeIf { made != null && !landed } },
                    cutOut = { flight.pageAlpha() }
                ) { modifier ->
                    TurningRecord(
                        waiting = waiting,
                        tellsTheWait = true,
                        says = (state as? PasteBox.State.Waiting)?.takeIf { wordsShown }?.said(LocalResources.current),
                        label = loadedCover(if (previewingBack) null else goal.label, goal.labelFrom),
                        turntable = turntable,
                        turns = !previewingBack,
                        modifier = modifier
                    )
                }
                FirstScreenForeground(
                    box,
                    state = if (previewingBack) PasteBox.State.Ready else state,
                    panel = if (previewingBack) PasteBox.Panel.None else panel,
                    text = if (previewingBack) "" else box.text,
                    layout = layout,
                    openSettings = { inSettings = true },
                    modifier =
                        Modifier
                            .graphicsLayer { alpha = if (previewingBack) 1f else 1f - flight.pageAlpha() }
                            // Under the Claimed link's screen, it is no part of what a screen reader reads.
                            .then(if (claimedLinkScreenShown) Modifier.clearAndSetSemantics {} else Modifier)
                )
                if (claimedLinkScreenShown) {
                    ClaimedLinkScreen(
                        claimedScreen,
                        safe = safe,
                        // The Receiver's Bop page comes through it as it arrives, as through the first screen.
                        pageAlpha = { flight.pageAlpha() },
                        modifier = Modifier.zIndex(1f)
                    )
                }
            }
        }
    }
}

/**
 * The first screen's record on its way, as [FlyingRecord] has it on each frame. Only its parent moves: the record itself
 * keeps its place in what a screen reader reads, and carries the wait's words only once it has arrived. While the Bop
 * page arrives, the sleeve is cut out of it as much as the page shows, so it goes in behind the sleeve.
 */
@Composable
private fun FlyingRecordView(
    modifier: Modifier,
    frame: () -> RecordFlight.Frame,
    slidIn: () -> Float,
    width: Dp,
    sleeve: () -> SleeveSizes.Place?,
    cutOut: () -> Float,
    record: @Composable (Modifier) -> Unit
) {
    Box(
        modifier
            .offset {
                val place = frame().place
                IntOffset((width + (place.x - width) * slidIn()).roundToPx(), place.y.roundToPx())
            }
            .graphicsLayer {
                alpha = frame().alpha
                // The cut-out needs a layer of its own to cut from; otherwise the record runs past the screen's edge.
                if (sleeve() != null) compositingStrategy = CompositingStrategy.Offscreen
            }
            .drawWithContent {
                drawContent()
                val behind = sleeve() ?: return@drawWithContent
                val place = frame().place
                drawRoundRect(
                    Color.Black,
                    topLeft = Offset((behind.left - place.x).toPx(), (behind.top - place.y).toPx()),
                    size = Size(behind.side.toPx(), behind.side.toPx()),
                    cornerRadius = CornerRadius(Look.Measures.sleeveRadius.toPx()),
                    alpha = cutOut(),
                    blendMode = BlendMode.DstOut
                )
            }
            .wrapContentSize(Alignment.TopStart, unbounded = true)
    ) {
        record(
            Modifier.layout { measurable, _ ->
                val diameter = frame().place.diameter.roundToPx()
                val placeable = measurable.measure(Constraints.fixed(diameter, diameter))
                layout(diameter, diameter) { placeable.place(0, 0) }
            }
        )
    }
}

/**
 * Where the record is on its way from one [RecordGoal.Place] to the next, by a clock of its own: a flight with
 * animations on, a fade out and in with them off, none in a Screens run or when Back leaves the Bop page.
 */
private class FlyingRecord(start: RecordGoal.Place) {
    var goal by mutableStateOf(start)
        private set

    /** Where the flight started, null once at rest where it was first drawn. */
    private var from by mutableStateOf<PasteScreenLayout.Record?>(null)
    private var kind by mutableStateOf<RecordFlight.Flight>(RecordFlight.Move)

    /** With animations off, a fade. */
    var still by mutableStateOf(false)
        private set
    private val elapsed = Animatable(0f)

    val arrived: Boolean get() = from == null || elapsed.value >= kind.millis(still)

    fun frame(places: (RecordGoal.Place) -> PasteScreenLayout.Record): RecordFlight.Frame {
        val to = places(goal)
        return from?.let { kind.at(it, to, elapsed.value.toInt(), still) } ?: RecordFlight.Frame(to, 1f)
    }

    /** How much of the Bop page shows: it arrives at the start of the landing, and it stays. */
    fun pageAlpha(): Float = when {
        goal != RecordGoal.Place.Sleeve -> 0f
        from == null -> 1f
        else -> (elapsed.value / if (still) PAGE_FADE_STILL else PAGE_FADE).coerceIn(0f, 1f)
    }

    /** Back from the Bop page: at rest at once, as the page goes. */
    fun restAfterTheBopPage() {
        goal = RecordGoal.Place.Rest
        from = null
    }

    suspend fun fly(to: RecordGoal.Place, places: (RecordGoal.Place) -> PasteScreenLayout.Record, still: Boolean) {
        if (to == goal) return
        from = frame(places).place
        kind = if (to == RecordGoal.Place.Sleeve) RecordFlight.Land else RecordFlight.Move
        this.still = still
        goal = to
        val total = kind.millis(still).toFloat()
        if (BuildConfig.SCREENS_RUN) return elapsed.snapTo(total)
        elapsed.snapTo(0f)
        val spec = tween<Float>(durationMillis = total.toInt(), easing = LinearEasing)
        elapsed.animate(total, spec, still)
    }

    private companion object {
        const val PAGE_FADE = 250f
        const val PAGE_FADE_STILL = 150f
    }
}

/**
 * Animates to [to]; with animations off ([still]) on real time, as Compose would otherwise end at once a fade, which is
 * no motion and takes its time.
 */
private suspend fun Animatable<Float, *>.animate(to: Float, spec: AnimationSpec<Float>, still: Boolean) {
    if (still) withContext(RealTime) { animateTo(to, spec) } else animateTo(to, spec)
}

private object RealTime : MotionDurationScale {
    override val scaleFactor = 1f
}

/**
 * How much of the Claimed link's screen covers the first screen: it slides in from the right as a pushed screen does,
 * and out again on a refusal or Back; with animations off it fades. None of it in a Screens run, where it is there or
 * not.
 */
private class ClaimedLinkScreenMotion {
    private val shown = Animatable(0f)

    var still by mutableStateOf(false)
        private set

    val covers: Boolean get() = shown.value > 0f || shown.targetValue > 0f

    /** 0 off the screen's right edge, 1 over the first screen. */
    val fraction: Float get() = shown.value

    suspend fun show(on: Boolean, still: Boolean) {
        val to = if (on) 1f else 0f
        if (BuildConfig.SCREENS_RUN) return shown.snapTo(to)
        this.still = still
        shown.animate(
            to,
            tween(durationMillis = if (still) FADE else SLIDE, easing = if (still) LinearEasing else Look.Curves.move),
            still
        )
    }

    /** Back from the Receiver's Bop page: the first screen at rest at once, as the page goes. */
    suspend fun goneWithTheBopPage() = shown.snapTo(0f)

    private companion object {
        const val SLIDE = 350
        const val FADE = 150
    }
}

/**
 * The Claimed link's screen: the page's ground over the whole window, the system bars' too, empty while the record
 * waits. "Opening in …" is only told, by the record as the wait starts (#358).
 */
@Composable
private fun ClaimedLinkScreen(
    claimedScreen: ClaimedLinkScreenMotion,
    safe: WindowInsets,
    pageAlpha: () -> Float,
    modifier: Modifier
) {
    val density = LocalDensity.current
    val direction = LocalLayoutDirection.current
    val left = safe.getLeft(density, direction)
    val top = safe.getTop(density)
    val right = safe.getRight(density, direction)
    val bottom = safe.getBottom(density)
    Box(
        modifier
            // Past the safe area the first screen keeps to, so the first screen shows nowhere around it.
            .layout { measurable, constraints ->
                val placeable =
                    measurable.measure(
                        Constraints.fixed(constraints.maxWidth + left + right, constraints.maxHeight + top + bottom)
                    )
                layout(constraints.maxWidth, constraints.maxHeight) { placeable.place(-left, -top) }
            }
            .graphicsLayer {
                if (claimedScreen.still) {
                    alpha = claimedScreen.fraction
                } else {
                    translationX =
                        (1f - claimedScreen.fraction) * size.width
                }
                alpha *= 1f - pageAlpha()
            }
            .paperGrain()
            .testTag("claimed-link")
    )
}

/** The wordmark, the Settings button, and the Paste box with what opens above it. */
@Composable
private fun FirstScreenForeground(
    box: PasteBox,
    state: PasteBox.State,
    panel: PasteBox.Panel,
    text: String,
    layout: PasteScreenLayout,
    openSettings: () -> Unit,
    modifier: Modifier
) {
    Box(modifier.fillMaxSize()) {
        if (layout.topRowShown) {
            Wordmark(layout)
            // Over the corner, as on iOS, so Settings is there before the first paste.
            IconButton(
                onClick = openSettings,
                modifier = Modifier.align(Alignment.TopEnd).padding(end = 8.dp).size(PasteScreenLayout.SETTINGS_BUTTON)
            ) {
                Icon(
                    painterResource(R.drawable.ic_faders),
                    contentDescription = stringResource(R.string.settings),
                    tint = Look.Colours.current.fg
                )
            }
        }
        Column(
            modifier =
                Modifier
                    .align(Alignment.TopCenter)
                    .widthIn(max = Look.Measures.column)
                    .fillMaxSize()
                    .padding(
                        start = Look.Measures.columnPadding,
                        end = Look.Measures.columnPadding,
                        top = layout.suggestionsTop,
                        bottom = layout.boxPadding
                    )
                    // Read after the wordmark and the Settings button, though it starts above the resting wordmark.
                    .semantics {
                        isTraversalGroup = true
                        traversalIndex = 1f
                    },
            verticalArrangement = Arrangement.spacedBy(PasteScreenLayout.SUGGESTIONS_GAP, Alignment.Bottom)
        ) {
            val refused = state as? PasteBox.State.Refused
            if (refused != null) {
                val context = LocalContext.current
                // #305: it fades in, after a Claimed link's refusal once the record flying back is out of its way.
                val noteIn = remember(refused) { Animatable(if (BuildConfig.SCREENS_RUN) 1f else 0f) }
                LaunchedEffect(noteIn) {
                    noteIn.animate(
                        1f,
                        tween(
                            durationMillis = Look.Times.noteFadeIn,
                            delayMillis = if (refused.claimedLink) Look.Times.noteAfterClaimedLink else 0,
                            easing = EaseOut
                        ),
                        still = animationsOff(context)
                    )
                }
                // Scrolls where it doesn't fit, its end next to the box.
                Box(
                    Modifier.weight(1f, fill = false).graphicsLayer {
                        alpha = noteIn.value
                    }.verticalScroll(rememberScrollState(), reverseScrolling = true)
                ) {
                    RefusalNote(refused.refusal, canTryAgain = box.canTryAgain, tryAgain = box::tryAgain)
                }
            } else {
                SuggestionsPanel(
                    panel,
                    pick = box::pick,
                    pickLink = box::pick,
                    modifier = Modifier.weight(1f, fill = false)
                )
            }
            PasteField(
                text = text,
                held = state.holdsBox,
                onChange = box::changed,
                onGo = box::submit,
                onClear = box::clear,
                // TalkBack reads the box, then the best match next to it, going up.
                modifier =
                    Modifier.semantics {
                        isTraversalGroup = true
                        traversalIndex = -1f
                    }
            )
        }
    }
}

/** The wordmark, at its rest above the record or small in the top row beside the Settings button while the keyboard is up or a wait runs. */
@Composable
private fun BoxScope.Wordmark(layout: PasteScreenLayout) {
    val motion = tween<Dp>(durationMillis = Look.Times.wordmarkMove, easing = Look.Curves.move)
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
        colorFilter = ColorFilter.tint(Look.Colours.current.fg)
    )
}

/** Places what it modifies with its middle [y] below the top it would otherwise have. */
private fun Modifier.centredAt(y: Dp): Modifier = layout { measurable, constraints ->
    val placeable = measurable.measure(constraints)
    layout(placeable.width, placeable.height) { placeable.place(0, y.roundToPx() - placeable.height / 2) }
}

/**
 * boppin.de's `.field`: the box, its edge in full ink while it has the focus, and the clear button (×) once it holds
 * text. While a wait `held` it, it holds the paste or the typed words, greyed, and takes no tap, focus or edit.
 */
@Composable
private fun PasteField(
    text: String,
    held: Boolean,
    onChange: (String) -> Unit,
    onGo: () -> Unit,
    onClear: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colours = Look.Colours.current
    val ink = colours.fg
    val shape = RoundedCornerShape(Look.Measures.pasteBoxRadius)
    val name = stringResource(R.string.pasteBoxPlaceholder)
    var focused by remember { mutableStateOf(false) }
    Row(
        modifier =
            modifier
                .fillMaxWidth()
                // Opaque, as boppin.de's `--fill-solid`, so the black record never shows through under the text.
                .paperGrain(ground = colours.pasteBoxFill, shape = shape)
                .border(
                    BorderStroke(
                        Look.Measures.pasteBoxEdge,
                        if (focused) colours.pasteBoxFocusedEdge else colours.pasteBoxEdge
                    ),
                    shape
                )
                .padding(Look.Measures.pasteBoxPadding),
        verticalAlignment = Alignment.CenterVertically
    ) {
        BasicTextField(
            value = text,
            onValueChange = onChange,
            // Not `readOnly`, which still takes a tap's focus.
            enabled = !held,
            modifier =
                Modifier
                    .weight(1f)
                    .heightIn(min = Look.Measures.pasteBoxField)
                    .padding(start = Look.Measures.pasteBoxTextInset)
                    .onFocusChanged { focused = it.isFocused }
                    .testTag("paste-box")
                    // The placeholder names the box while it is empty; once it holds text, the hint keeps the name.
                    .semantics { if (text.isNotEmpty()) hintText = name },
            textStyle = TextStyle(color = if (held) colours.muted else ink, fontSize = Look.Measures.pasteBoxText),
            singleLine = true,
            // A Screens run hides the cursor: its blink caught at a different moment fails the comparison.
            cursorBrush = SolidColor(if (BuildConfig.SCREENS_RUN) Color.Transparent else ink),
            keyboardOptions =
                KeyboardOptions(
                    capitalization = KeyboardCapitalization.None,
                    autoCorrectEnabled = false,
                    keyboardType = KeyboardType.Uri,
                    imeAction = ImeAction.Go
                ),
            keyboardActions = KeyboardActions(onGo = { onGo() }),
            decorationBox = { field ->
                Box(contentAlignment = Alignment.CenterStart) {
                    if (text.isEmpty()) Text(name, color = colours.muted, fontSize = Look.Measures.pasteBoxText)
                    field()
                }
            }
        )
        if (PasteBoxRules.showsClearButton(text, held)) {
            val clear = stringResource(R.string.pasteBoxClear)
            IconButton(
                onClick = onClear,
                modifier = Modifier.size(Look.Measures.clearButton).testTag("clear").semantics {
                    contentDescription = clear
                }
            ) {
                ClearCross()
            }
        }
    }
}

/** The clear button's cross as the look draws it. */
@Composable
private fun ClearCross() {
    val ink = Look.Colours.current.clearGlyph
    Canvas(Modifier.size(Look.Measures.clearGlyph)) {
        val near = Look.Measures.clearGlyphInset.toPx()
        val far = size.width - near
        val stroke = Look.Measures.clearGlyphStroke.toPx()
        drawLine(ink, Offset(near, near), Offset(far, far), stroke, StrokeCap.Round)
        drawLine(ink, Offset(far, near), Offset(near, far), stroke, StrokeCap.Round)
    }
}

/**
 * boppin.de's `.error`, just above the box at its width, with Try again only where trying again can help. With no
 * answer there is no sentence: Try again shows alone, and a screen reader is told it as it shows.
 */
@Composable
private fun RefusalNote(refusal: Refusal, canTryAgain: Boolean, tryAgain: () -> Unit) {
    val colours = Look.Colours.current
    if (refusal.isNoAnswer) {
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            TryAgainButton(tryAgain, Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        }
        return
    }
    val shape = RoundedCornerShape(Look.Measures.noteRadius)
    Column(
        modifier =
            Modifier
                .fillMaxWidth()
                .background(colours.bg, shape)
                .border(BorderStroke(Look.Measures.noteEdge, colours.refusalNoteEdge), shape)
                .padding(
                    horizontal = Look.Measures.notePaddingHorizontal,
                    vertical = Look.Measures.notePaddingVertical
                ),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(Look.Measures.tryAgainGap)
    ) {
        Text(
            Texts.says(refusal, LocalResources.current),
            color = colours.fg,
            fontSize = Look.Measures.noteText,
            textAlign = TextAlign.Center,
            modifier = Modifier.testTag("refusal").semantics { liveRegion = LiveRegionMode.Polite }
        )
        if (canTryAgain) TryAgainButton(tryAgain)
    }
}

/** Filled with the page's colour: alone, with no note around it, it may lie over the record. */
@Composable
fun TryAgainButton(tryAgain: () -> Unit, modifier: Modifier = Modifier) {
    val colours = Look.Colours.current
    OutlinedButton(
        onClick = tryAgain,
        shape = RoundedCornerShape(Look.Measures.buttonRadius),
        colors = ButtonDefaults.outlinedButtonColors(containerColor = colours.bg),
        border = BorderStroke(Look.Measures.tryAgainEdge, colours.tryAgainEdge),
        contentPadding = PaddingValues(horizontal = Look.Measures.tryAgainPaddingHorizontal),
        modifier = modifier.heightIn(min = Look.Measures.tryAgain).testTag("try-again")
    ) {
        Text(
            stringResource(R.string.tryAgain),
            color = colours.fg,
            fontSize = Look.Measures.tryAgainText,
            fontWeight = FontWeight.Medium
        )
    }
}
