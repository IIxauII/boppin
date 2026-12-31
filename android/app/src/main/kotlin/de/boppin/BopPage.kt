package de.boppin

import android.os.Build
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.layout
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import coil3.compose.AsyncImagePainter
import coil3.compose.LocalPlatformContext
import coil3.compose.rememberAsyncImagePainter
import coil3.request.ImageRequest
import kotlin.math.roundToInt
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

@Composable
fun BopPage(
    bop: Bop,
    maker: Boolean,
    saved: String?,
    openHowToShare: () -> Unit,
    opened: (MusicApp) -> Unit,
    handover: RecordHandover? = null,
    bottom: @Composable () -> Unit
) {
    val passOn = remember(bop) { PassOn(bop) }
    val order = remember(bop, saved) { MusicAppOrder(bop, saved) }
    // Opaque, so the first screen the predictive back gesture shows under it never shows through.
    Column(
        Modifier.fillMaxSize().paperGrain().windowInsetsPadding(WindowInsets.safeDrawing),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        BoxWithConstraints(Modifier.weight(1f)) {
            val twoColumns = maxWidth >= TWO_COLUMNS_FROM
            BopPageLayout(
                twoColumns,
                Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).heightIn(min = maxHeight)
            ) {
                CoverAndRecord(bop, passOn, twoColumns, handover)
                BopPageInfo(bop, passOn, order, maker, twoColumns, opened)
                BopPageFooter(openHowToShare)
            }
        }
        // Held under the page rather than over it, so the page above still scrolls to its end.
        CompositionLocalProvider(LocalBopPage provides bop.id, content = bottom)
    }
}

val LocalBopPage = compositionLocalOf<String?> { null }

/** The page's own record takes over the flying one's `turntable`, so it goes on at the same angle. */
class RecordHandover(val turntable: Turntable, val shown: Boolean, val sleeveAt: (LayoutCoordinates) -> Unit)

object SleeveSizes {
    data class Place(val left: Dp, val top: Dp, val side: Dp)

    fun side(column: Dp, twoColumns: Boolean): Dp = if (twoColumns) {
        minOf(column, Look.Measures.twoColumnsColumn)
    } else {
        minOf(
            column * Look.Measures.sleeveShare,
            Look.Measures.sleeveMost
        )
    }

    fun record(side: Dp): Dp = side * Look.Measures.recordInSleeve

    fun inset(side: Dp): Dp = side * Look.Measures.recordInSleeveInset

    val LEFT_OF_MIDDLE = Look.Measures.sleeveLeftOfMiddle

    /** In record widths. */
    val OUT = Look.Measures.recordOut
    val OUT_SPINNING = Look.Measures.recordOutTapped

    fun oneColumn(width: Dp): Dp = minOf(width, Look.Measures.bopPage) - Look.Measures.bopPagePaddingHorizontal * 2

    fun twoColumns(width: Dp): Dp = minOf(
        Look.Measures.twoColumnsColumn,
        (minOf(width, Look.Measures.twoColumns) - Look.Measures.twoColumnsPaddingHorizontal * 2 - TWO_COLUMNS_GAP) /
            2
    )

    val ONE_COLUMN_TOP = Look.Measures.bopPagePaddingTop
    val TWO_COLUMNS_GAP = Look.Measures.twoColumnsGap
    val TWO_COLUMNS_TOP = Look.Measures.twoColumnsPaddingTop
    val TWO_COLUMNS_BOTTOM = Look.Measures.twoColumnsPaddingBottom

    /** Right at the default text size only. */
    val FOOTER = Look.Measures.footerLink + Look.Measures.footerBottom
}

val TWO_COLUMNS_FROM = Look.Measures.twoColumnsFrom

/**
 * One layout for both, not a composable each, so what the page remembers, such as More apps open, stays when a turn of
 * the window switches them.
 */
@Composable
private fun BopPageLayout(twoColumns: Boolean, modifier: Modifier, content: @Composable () -> Unit) {
    Layout(content, modifier) { measurables, constraints ->
        val (cover, info, footer) = measurables
        val width = constraints.maxWidth
        if (!twoColumns) {
            val column = SleeveSizes.oneColumn(width.toDp()).roundToPx()
            val left = (width - column) / 2
            val gap = SleeveSizes.ONE_COLUMN_TOP.roundToPx()
            val coverPlaced = cover.measure(Constraints.fixedWidth(column))
            val infoPlaced = info.measure(Constraints.fixedWidth(column))
            val footerPlaced = footer.measure(Constraints.fixedWidth(column))
            val infoTop = gap + coverPlaced.height + gap
            val footerTop = infoTop + infoPlaced.height + gap
            val height = maxOf(constraints.minHeight, footerTop + footerPlaced.height)
            return@Layout layout(width, height) {
                coverPlaced.place(left, gap, zIndex = 1f)
                infoPlaced.place(left, infoTop)
                footerPlaced.place(left, footerTop)
            }
        }
        val gap = SleeveSizes.TWO_COLUMNS_GAP.roundToPx()
        val column = SleeveSizes.twoColumns(width.toDp()).roundToPx()
        val left = (width - 2 * column - gap) / 2
        val coverPlaced = cover.measure(Constraints.fixedWidth(column))
        val infoPlaced = info.measure(Constraints.fixedWidth(column))
        val footerPlaced = footer.measure(Constraints.fixedWidth(width))
        val row = maxOf(coverPlaced.height, infoPlaced.height)
        val top = SleeveSizes.TWO_COLUMNS_TOP.roundToPx()
        val bottom = SleeveSizes.TWO_COLUMNS_BOTTOM.roundToPx()
        val height = maxOf(constraints.minHeight, top + row + bottom + footerPlaced.height)
        val rowTop = top + (height - footerPlaced.height - top - bottom - row) / 2
        layout(width, height) {
            coverPlaced.place(left, rowTop + (row - coverPlaced.height) / 2, zIndex = 1f)
            infoPlaced.place(left + column + gap, rowTop + (row - infoPlaced.height) / 2)
            footerPlaced.place(0, height - footerPlaced.height)
        }
    }
}

@Composable
private fun BopPageInfo(
    bop: Bop,
    passOn: PassOn,
    order: MusicAppOrder,
    maker: Boolean,
    twoColumns: Boolean,
    opened: (MusicApp) -> Unit
) {
    val colours = Look.Colours.current
    Column {
        Text(
            bop.title,
            fontSize = if (twoColumns) Look.Measures.titleWide else Look.Measures.title,
            fontWeight = FontWeight.Bold,
            letterSpacing = Look.Measures.titleTracking.em,
            lineHeight = Look.Measures.titleLineHeight.em,
            modifier = Modifier.semantics { heading() }
        )
        Row(
            modifier = Modifier.padding(top = Look.Measures.artistGap, bottom = Look.Measures.metaRulePadding),
            horizontalArrangement = Arrangement.spacedBy(Look.Measures.roundButtonsLeading),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Look.Measures.albumGap)) {
                if (bop.artist.isNotEmpty()) Text(bop.artist, fontSize = Look.Measures.artist)
                bop.album?.let { Text(it, fontSize = Look.Measures.album, color = colours.muted) }
            }
            PassOnButtons(bop, passOn, copyFilled = maker)
        }
        HorizontalDivider(thickness = Look.Measures.metaRule, color = colours.metaRule)
        Column(
            Modifier.padding(top = Look.Measures.musicAppsTop),
            verticalArrangement = Arrangement.spacedBy(Look.Measures.musicAppsGap)
        ) {
            for (link in order.shown) MusicAppLinkRow(link, opened)
            if (order.more.isNotEmpty()) MoreMusicApps(order.more, order.marksOnMore, opened)
        }
    }
}

@Composable
private fun CoverAndRecord(bop: Bop, passOn: PassOn, twoColumns: Boolean, handover: RecordHandover?) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val coverUrl = bop.cover?.takeIf(::isCoverUrl)
    val cover = loadedCover(coverUrl)
    var spinning by remember { mutableStateOf(false) }
    var copies by remember { mutableIntStateOf(0) }
    val ownTurntable = remember { Turntable() }
    val out = remember { Animatable(if (isScreensRun || handover != null) SleeveSizes.OUT else 0f) }
    LaunchedEffect(Unit) {
        out.animateTo(
            SleeveSizes.OUT,
            tween(
                durationMillis = Look.Times.slideOut,
                delayMillis = Look.Times.slideOutDelay,
                easing = Look.Curves.move
            )
        )
    }
    val description =
        bop.album?.let { stringResource(R.string.coverOf, it) } ?: stringResource(R.string.coverArtFor, bop.title)
    val copyLink = stringResource(R.string.copyLink)
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val side = SleeveSizes.side(maxWidth, twoColumns)
        val record = SleeveSizes.record(side)
        val inset = SleeveSizes.inset(side)
        Box(
            Modifier
                .align(Alignment.TopCenter)
                .offset(x = if (twoColumns) 0.dp else -side * SleeveSizes.LEFT_OF_MIDDLE)
                .size(side)
        ) {
            if (handover?.shown != false) {
                TurningRecord(
                    playing = spinning,
                    label = cover,
                    tappable = false,
                    turntable = handover?.turntable ?: ownTurntable,
                    modifier =
                        Modifier
                            .offset {
                                IntOffset(((inset + record * out.value).toPx()).roundToInt(), inset.toPx().roundToInt())
                            }
                            .size(record)
                )
            }
            Sleeve(
                cover,
                Modifier
                    .size(side)
                    .then(if (handover != null) Modifier.onGloballyPositioned(handover.sleeveAt) else Modifier)
                    .then(
                        if (coverUrl == null) {
                            Modifier.clearAndSetSemantics {}
                        } else {
                            Modifier.semantics {
                                contentDescription = description
                                role = Role.Image
                            }
                        }
                    )
                    .clickable(onClickLabel = copyLink) {
                        passOn.copy(context)
                        copies++
                        spinning = !spinning
                        scope.launch {
                            out.animateTo(
                                if (spinning) SleeveSizes.OUT_SPINNING else SleeveSizes.OUT,
                                tween(durationMillis = Look.Times.tap, easing = Look.Curves.move)
                            )
                        }
                    }
            )
            CopiedBubble(
                copies,
                Modifier.align(Alignment.BottomCenter).wrapContentSize(unbounded = true).below(
                    Look.Measures.copiedBelowSleeve
                )
            )
        }
    }
}

enum class CoverShows { EmptySleeve, DrawnRecord, Cover }

/**
 * A load that fails, as when the server breaks off the TLS handshake, is asked again, or the cover would be missing
 * until the page opens again.
 */
class CoverTries(private val place: Place, private val address: Boolean) {
    enum class Place(val tries: Int, val whileLoading: CoverShows) {
        Suggestion(Look.Rules.suggestionCoverTries, CoverShows.EmptySleeve),
        Sleeve(Look.Rules.sleeveCoverTries, CoverShows.DrawnRecord)
    }

    var tries by mutableIntStateOf(if (address) 1 else 0)
        private set

    private var outcome by mutableStateOf<Boolean?>(null)

    fun loaded() {
        outcome = true
    }

    suspend fun failed() {
        outcome = false
        if (tries >= place.tries) return
        delay(Look.Rules.sleeveCoverApart.toLong())
        tries++
        outcome = null
    }

    fun shows(): CoverShows = when {
        !address || outcome == false -> CoverShows.DrawnRecord
        outcome == true -> CoverShows.Cover
        else -> place.whileLoading
    }
}

sealed interface CoverLoad {
    data object Loading : CoverLoad

    class Loaded(val painter: Painter) : CoverLoad

    data object Missing : CoverLoad
}

@Composable
internal fun coverLoad(url: String?, place: CoverTries.Place, pixels: Int = COVER_PIXELS): CoverLoad {
    if (url == null || !isCoverUrl(url)) return CoverLoad.Missing
    // Covers come from the music apps' servers, not the stand-in: a Screens run draws its own, so its pictures compare.
    if (isScreensRun) {
        return if (screensRunShowsNoCover) {
            CoverLoad.Missing
        } else {
            CoverLoad.Loaded(
                painterResource(R.drawable.stand_in_cover)
            )
        }
    }
    val platform = LocalPlatformContext.current
    val cover = remember(url, place) { CoverTries(place, address = true) }
    // A new painter is a new request: Coil keeps no failed load to answer it from.
    val painter =
        key(url, cover.tries) {
            // A size of its own, as the painter is drawn only once loaded: left to the draw size, it would never load.
            rememberAsyncImagePainter(ImageRequest.Builder(platform).data(url).size(pixels).build())
        }
    val state by painter.state.collectAsState()
    LaunchedEffect(painter, state) {
        when (state) {
            is AsyncImagePainter.State.Success -> cover.loaded()
            is AsyncImagePainter.State.Error -> cover.failed()
            else -> Unit
        }
    }
    val loaded = (state as? AsyncImagePainter.State.Success)?.painter
    val shows = cover.shows().takeUnless { it == CoverShows.Cover && loaded == null } ?: place.whileLoading
    return when (shows) {
        CoverShows.Cover -> CoverLoad.Loaded(checkNotNull(loaded))
        CoverShows.DrawnRecord -> CoverLoad.Missing
        CoverShows.EmptySleeve -> CoverLoad.Loading
    }
}

@Composable
internal fun loadedCover(url: String?, place: CoverTries.Place = CoverTries.Place.Sleeve): Painter? =
    (coverLoad(url, place) as? CoverLoad.Loaded)?.painter

/** For the store listing's screens, which may show no album cover, not even a made-up one (#54). */
internal var screensRunShowsNoCover = false

// The widest sleeve, 400 px in two columns, at a phone's densest screens: a music app's cover can have 3000 pixels.
private const val COVER_PIXELS = 1200

private val LOOPBACK_COVER_HOSTS = setOf("localhost", "127.0.0.1", "10.0.2.2")

private fun isCoverUrl(url: String): Boolean {
    if (LinkOut.isWebUrl(url)) return true
    if (!BuildConfig.DEBUG) return false
    val parsed = url.toHttpUrlOrNull() ?: return false
    return parsed.scheme == "http" && parsed.host in LOOPBACK_COVER_HOSTS
}

@Composable
internal fun Sleeve(cover: Painter?, modifier: Modifier) {
    Sleeve(if (cover != null) CoverLoad.Loaded(cover) else CoverLoad.Missing, modifier)
}

@Composable
internal fun Sleeve(load: CoverLoad, modifier: Modifier) {
    val shape = RoundedCornerShape(Look.Measures.sleeveRadius)
    val colours = Look.Colours.current
    Box(modifier.clip(shape).background(colours.emptySleeveGround, shape)) {
        when (load) {
            is CoverLoad.Loaded -> Image(
                load.painter,
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize()
            )

            CoverLoad.Missing ->
                Canvas(Modifier.fillMaxSize()) {
                    val side = minOf(size.width, size.height)
                    drawCircle(colours.emptySleeveRecord, side * Look.EmptySleeve.record / 2)
                    drawCircle(colours.emptySleeveLabel, side * Look.EmptySleeve.label / 2)
                    drawCircle(colours.emptySleeveRecord, side * Look.EmptySleeve.spindle / 2)
                }

            CoverLoad.Loading -> Unit
        }
    }
}

@Composable
internal fun MusicAppRow(
    musicApp: MusicApp,
    onClick: () -> Unit,
    said: String? = null,
    end: @Composable () -> Unit = {}
) {
    val shape = RoundedCornerShape(Look.Measures.musicAppRadius)
    Row(
        modifier =
            Modifier
                .fillMaxWidth()
                .heightIn(min = Look.Measures.musicAppRow)
                .border(BorderStroke(1.dp, Look.Colours.current.musicAppEdge), shape)
                .tappableRow(shape, onClick = onClick)
                .then(
                    if (said !=
                        null
                    ) {
                        Modifier.semantics(mergeDescendants = true) { contentDescription = said }
                    } else {
                        Modifier
                    }
                )
                .padding(start = Look.Measures.musicAppPaddingLeading, end = Look.Measures.musicAppPaddingTrailing),
        horizontalArrangement = Arrangement.spacedBy(Look.Measures.musicAppGap),
        verticalAlignment = Alignment.CenterVertically
    ) {
        MusicAppMark(musicApp.id, musicApp.name, Look.Measures.musicAppMark)
        Text(
            musicApp.name,
            fontSize = Look.Measures.musicAppText,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.weight(1f).padding(vertical = 8.dp).then(
                if (said != null) Modifier.clearAndSetSemantics {} else Modifier
            )
        )
        end()
    }
}

@Composable
private fun MusicAppLinkRow(link: MusicAppLink, opened: (MusicApp) -> Unit) {
    val context = LocalContext.current
    val musicApp = MusicApp(link.id, link.name)
    MusicAppRow(
        musicApp,
        onClick = {
            opened(musicApp)
            LinkOut.open(context, link.url)
        },
        said = stringResource(if (link.real) R.string.openIn else R.string.searchIn, link.name)
    ) {
        // Both marks in one box, so a real link found while the page is open swaps in without anything moving.
        Box(Modifier.size(Look.Measures.endMark)) {
            EndMark(R.drawable.ic_open, shown = link.real)
            EndMark(R.drawable.ic_search, shown = !link.real)
        }
    }
}

@Composable
private fun EndMark(icon: Int, shown: Boolean) {
    val spec = tween<Float>(durationMillis = Look.Times.realLinkFade, easing = Look.Curves.move)
    val alpha by animateFloatAsState(if (shown) 1f else 0f, spec, label = "alpha")
    val scale by animateFloatAsState(if (shown) 1f else Look.Measures.endMarkFadeScale, spec, label = "scale")
    Icon(
        painterResource(icon),
        contentDescription = null,
        tint = Look.Colours.current.muted,
        modifier =
            Modifier.fillMaxSize().graphicsLayer {
                this.alpha = alpha
                scaleX = scale
                scaleY = scale
            }
    )
}

/** A music app a newer Worker added has no drawn mark in this build, so it shows its initial. */
@Composable
internal fun MusicAppMark(id: String, name: String, size: Dp, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val mark = remember(id) { MusicAppMarks.drawable(context, id) }
    if (mark != null) {
        Image(painterResource(mark), contentDescription = null, modifier = modifier.size(size).testTag("mark"))
        return
    }
    Box(
        modifier.size(size).testTag("mark").background(Look.Colours.current.unknownMark, CircleShape),
        contentAlignment = Alignment.Center
    ) {
        Text(
            remember(name) { MusicAppMarks.initial(name) },
            // Sized by the mark, not the person's text size, the line too: at the largest text size it pushed the
            // letter out through the mark's foot.
            fontSize = with(LocalDensity.current) { (size * 0.5f).toSp() },
            lineHeight = with(LocalDensity.current) { size.toSp() },
            fontWeight = FontWeight.Medium,
            modifier = Modifier.clearAndSetSemantics {}
        )
    }
}

@Composable
private fun MoreMusicApps(links: List<MusicAppLink>, marks: List<MusicAppLink>, opened: (MusicApp) -> Unit) {
    var open by rememberSaveable { mutableStateOf(false) }
    val chevron by animateFloatAsState(if (open) 180f else 0f, tween(Look.Times.moreAppsChevron), label = "chevron")
    val colours = Look.Colours.current
    val line = colours.lineStrong
    val state = stringResource(if (open) R.string.expanded else R.string.collapsed)
    val shape = RoundedCornerShape(Look.Measures.musicAppRadius)
    val step = Look.Measures.moreAppsMark - Look.Measures.moreAppsMarkOverlap
    Column(verticalArrangement = Arrangement.spacedBy(Look.Measures.musicAppsGap)) {
        Row(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .heightIn(min = Look.Measures.moreApps)
                    .drawBehind {
                        val stroke = 1.dp.toPx()
                        drawRoundRect(
                            line,
                            topLeft = Offset(stroke / 2, stroke / 2),
                            size = Size(size.width - stroke, size.height - stroke),
                            cornerRadius = CornerRadius(Look.Measures.musicAppRadius.toPx() - stroke / 2),
                            style =
                                Stroke(
                                    stroke,
                                    pathEffect = PathEffect.dashPathEffect(
                                        floatArrayOf(
                                            Look.Measures.moreAppsDash.toPx(),
                                            Look.Measures.moreAppsDashGap.toPx()
                                        )
                                    )
                                )
                        )
                    }
                    .tappableRow(shape) { open = !open }
                    .semantics(mergeDescendants = true) { stateDescription = state }
                    .padding(start = Look.Measures.musicAppPaddingLeading, end = Look.Measures.musicAppPaddingTrailing),
            horizontalArrangement = Arrangement.spacedBy(Look.Measures.moreAppsGap),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (marks.isNotEmpty()) {
                Box(
                    Modifier.padding(start = Look.Measures.moreAppsStackInset).width(
                        Look.Measures.moreAppsMark + step * (marks.size - 1)
                    )
                ) {
                    marks.forEachIndexed { index, link ->
                        MusicAppMark(
                            link.id,
                            link.name,
                            Look.Measures.moreAppsMark,
                            Modifier.offset(x = step * index).drawBehind {
                                drawCircle(
                                    colours.bg,
                                    radius = size.minDimension / 2 + Look.Measures.moreAppsMarkRing.toPx()
                                )
                            }
                        )
                    }
                }
            }
            Text(
                stringResource(R.string.moreMusicApps),
                fontSize = Look.Measures.moreAppsText,
                fontWeight = FontWeight.Medium,
                modifier = Modifier.weight(1f)
            )
            Text("${links.size}", fontSize = Look.Measures.moreAppsCount, color = colours.muted)
            Icon(
                painterResource(R.drawable.ic_chevron),
                contentDescription = null,
                tint = colours.muted,
                modifier = Modifier.size(Look.Measures.moreAppsChevron).rotate(chevron)
            )
        }
        AnimatedVisibility(
            visible = open,
            enter = expandVertically() + fadeIn(),
            exit = shrinkVertically() + fadeOut()
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(Look.Measures.musicAppsGap)) {
                for (link in links) MusicAppLinkRow(link, opened)
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun BopPageFooter(openHowToShare: () -> Unit, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    FlowRow(
        modifier.fillMaxWidth().padding(bottom = Look.Measures.footerBottom),
        horizontalArrangement = Arrangement.Center
    ) {
        FooterLink(stringResource(R.string.howToShare), openHowToShare)
        FooterLink(stringResource(R.string.privacyLink)) { LinkOut.open(context, Boppin.PRIVACY) }
    }
}

@Composable
private fun FooterLink(text: String, onClick: () -> Unit) {
    Text(
        text,
        fontSize = Look.Measures.footerText,
        color = Look.Colours.current.muted,
        textDecoration = TextDecoration.Underline,
        modifier =
            Modifier
                .clickable(onClick = onClick)
                .heightIn(min = Look.Measures.footerLink)
                .wrapContentSize()
                .padding(horizontal = Look.Measures.footerLinkPadding)
    )
}

@Composable
private fun PassOnButtons(bop: Bop, passOn: PassOn, copyFilled: Boolean) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val sharedCover = remember { SharedCover(context) }
    var copies by remember { mutableIntStateOf(0) }
    var sharing by remember { mutableStateOf(false) }
    Row(horizontalArrangement = Arrangement.spacedBy(Look.Measures.roundButtonGap)) {
        Box {
            RoundButton(R.drawable.ic_copy, stringResource(R.string.copyLink), filled = copyFilled) {
                passOn.copy(context)
                copies++
            }
            CopiedBubble(
                copies,
                Modifier.align(Alignment.TopCenter).wrapContentSize(unbounded = true).above(
                    Look.Measures.copiedAboveCopy
                )
            )
        }
        RoundButton(R.drawable.ic_share, stringResource(R.string.share), filled = false) {
            if (sharing) return@RoundButton
            sharing = true
            scope.launch {
                try {
                    context.startActivity(passOn.shareIntent(sharedCover.of(bop)))
                } finally {
                    sharing = false
                }
            }
        }
    }
}

private fun Modifier.above(gap: Dp): Modifier = layout { measurable, constraints ->
    val placeable = measurable.measure(constraints)
    layout(placeable.width, placeable.height) { placeable.place(0, -placeable.height - gap.roundToPx()) }
}

private fun Modifier.below(gap: Dp): Modifier = layout { measurable, constraints ->
    val placeable = measurable.measure(constraints)
    layout(placeable.width, placeable.height) { placeable.place(0, placeable.height + gap.roundToPx()) }
}

/** From Android 13 the system itself shows what was copied, and the bubble would say it twice. */
@Composable
private fun CopiedBubble(copies: Int, modifier: Modifier) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) return
    var shown by remember { mutableStateOf(false) }
    LaunchedEffect(copies) {
        if (copies == 0) return@LaunchedEffect
        shown = true
        delay(Look.Times.copied.toLong())
        shown = false
    }
    val rise = with(LocalDensity.current) { Look.Measures.copiedRise.roundToPx() }
    AnimatedVisibility(
        visible = shown,
        enter = fadeIn(tween(Look.Times.copiedIn)) + slideInVertically(tween(Look.Times.copiedIn)) { rise },
        exit = fadeOut(),
        modifier = modifier
    ) {
        Text(
            stringResource(R.string.copied),
            color = MaterialTheme.colorScheme.background,
            fontSize = Look.Measures.copiedText,
            fontWeight = FontWeight.SemiBold,
            modifier =
                Modifier
                    .background(MaterialTheme.colorScheme.onBackground, CircleShape)
                    .padding(
                        horizontal = Look.Measures.copiedPaddingHorizontal,
                        vertical = Look.Measures.copiedPaddingVertical
                    )
                    .semantics { liveRegion = LiveRegionMode.Polite }
        )
    }
}

@Composable
private fun RoundButton(icon: Int, label: String, filled: Boolean, onClick: () -> Unit) {
    val ink = MaterialTheme.colorScheme.onBackground
    IconButton(
        onClick = onClick,
        modifier =
            Modifier
                .size(Look.Measures.roundButton)
                .background(if (filled) ink else MaterialTheme.colorScheme.background, CircleShape)
                .border(
                    BorderStroke(
                        Look.Measures.roundButtonEdge,
                        if (filled) ink else Look.Colours.current.roundButtonEdge
                    ),
                    CircleShape
                )
    ) {
        Icon(
            painterResource(icon),
            contentDescription = label,
            tint = if (filled) MaterialTheme.colorScheme.background else ink,
            modifier = Modifier.size(Look.Measures.roundButtonIcon)
        )
    }
}
