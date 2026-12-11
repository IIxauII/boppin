package de.boppin

import android.os.Build
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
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
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImagePainter
import coil3.compose.LocalPlatformContext
import coil3.compose.rememberAsyncImagePainter
import coil3.request.ImageRequest
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

/**
 * A bop's page, as boppin.de's: the cover with the record behind it, the title across, the artist and the album beside
 * Copy and Share, then the music apps with the Saved music app first, cut at `shown`, the rest behind More apps, and
 * the footer. `saved` is the Saved music app's id, null for Ask each time. From [TWO_COLUMNS_FROM] wide the cover and
 * the rest stand side by side.
 */
@Composable
fun BopPage(
    bop: Bop,
    maker: Boolean,
    saved: String?,
    openSettings: () -> Unit,
    openHowToShare: () -> Unit,
    opened: (MusicApp) -> Unit,
    bottom: @Composable () -> Unit,
) {
    val passOn = remember(bop) { PassOn(bop) }
    val order = remember(bop, saved) { MusicAppOrder(bop, saved) }
    Column(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing), horizontalAlignment = Alignment.CenterHorizontally) {
        BoxWithConstraints(Modifier.weight(1f)) {
            // The width inside the system bars and the cutout, as a browser's viewport is boppin.de's.
            val twoColumns = maxWidth >= TWO_COLUMNS_FROM
            BopPageLayout(twoColumns, Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).heightIn(min = maxHeight)) {
                CoverAndRecord(bop, passOn, twoColumns)
                BopPageInfo(bop, passOn, order, maker, twoColumns, opened)
                BopPageFooter(openSettings, openHowToShare)
            }
        }
        // Held under the page rather than over it, so the page above still scrolls to its end.
        bottom()
    }
}

/** boppin.de's `@media (min-width:880px)`: the width from which its Bop page is in two columns. */
val TWO_COLUMNS_FROM = 880.dp

/**
 * boppin.de's `.bop-page-wrap`, with the cover, the rest and the footer in this order: in one column 468 dp wide at most,
 * from the top; or in two columns 400 dp wide at most, 150 dp apart, centred above the footer. One layout for both, not
 * a composable each, so what the page remembers, such as More apps open, stays when a turn of the window switches them.
 */
@Composable
private fun BopPageLayout(twoColumns: Boolean, modifier: Modifier, content: @Composable () -> Unit) {
    Layout(content, modifier) { measurables, constraints ->
        val (cover, info, footer) = measurables
        val width = constraints.maxWidth
        if (!twoColumns) {
            val column = minOf(width, 468.dp.roundToPx()) - 2 * 20.dp.roundToPx()
            val left = (width - column) / 2
            val gap = 28.dp.roundToPx()
            val coverPlaced = cover.measure(Constraints.fixedWidth(column))
            val infoPlaced = info.measure(Constraints.fixedWidth(column))
            val footerPlaced = footer.measure(Constraints.fixedWidth(column))
            val infoTop = gap + coverPlaced.height + gap
            val footerTop = infoTop + infoPlaced.height + gap
            val height = maxOf(constraints.minHeight, footerTop + footerPlaced.height)
            return@Layout layout(width, height) {
                coverPlaced.place(left, gap)
                infoPlaced.place(left, infoTop)
                footerPlaced.place(left, footerTop)
            }
        }
        val gap = 150.dp.roundToPx()
        val column = minOf(400.dp.roundToPx(), (minOf(width, 1040.dp.roundToPx()) - 2 * 32.dp.roundToPx() - gap) / 2)
        val left = (width - 2 * column - gap) / 2
        val coverPlaced = cover.measure(Constraints.fixedWidth(column))
        val infoPlaced = info.measure(Constraints.fixedWidth(column))
        val footerPlaced = footer.measure(Constraints.fixedWidth(width))
        val row = maxOf(coverPlaced.height, infoPlaced.height)
        val top = 48.dp.roundToPx()
        val bottom = 16.dp.roundToPx()
        val height = maxOf(constraints.minHeight, top + row + bottom + footerPlaced.height)
        val rowTop = top + (height - footerPlaced.height - top - bottom - row) / 2
        layout(width, height) {
            coverPlaced.place(left, rowTop + (row - coverPlaced.height) / 2)
            infoPlaced.place(left + column + gap, rowTop + (row - infoPlaced.height) / 2)
            footerPlaced.place(0, height - footerPlaced.height)
        }
    }
}

/** The title, the artist and the album beside Copy and Share, and the music apps. */
@Composable
private fun BopPageInfo(bop: Bop, passOn: PassOn, order: MusicAppOrder, maker: Boolean, twoColumns: Boolean, opened: (MusicApp) -> Unit) {
    Column {
        Text(
            bop.title,
            fontSize = if (twoColumns) 42.sp else 34.sp,
            fontWeight = FontWeight.Bold,
            letterSpacing = if (twoColumns) (-1.5).sp else (-1.2).sp,
            lineHeight = if (twoColumns) 45.sp else 38.sp,
            modifier = Modifier.semantics { heading() },
        )
        Row(
            modifier = Modifier.padding(top = 8.dp, bottom = 20.dp),
            horizontalArrangement = Arrangement.spacedBy(14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                if (bop.artist.isNotEmpty()) Text(bop.artist, fontSize = 19.sp)
                bop.album?.let { Text(it, fontSize = 15.sp, color = BoppinColors.muted) }
            }
            PassOnButtons(passOn, copyFilled = maker)
        }
        HorizontalDivider(thickness = 1.dp, color = BoppinColors.line)
        Column(Modifier.padding(top = 20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (link in order.shown) MusicAppRow(link, opened)
            if (order.more.isNotEmpty()) MoreMusicApps(order.more, opened)
        }
    }
}

/**
 * boppin.de's `.cover`: the sleeve, with the record half out behind it and the cover as its label. A tap copies the link
 * and slides the record further out, turning fast, or back.
 */
@Composable
private fun CoverAndRecord(bop: Bop, passOn: PassOn, twoColumns: Boolean) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val cover = loadedCover(bop.cover)
    var spinning by remember { mutableStateOf(false) }
    var copies by remember { mutableIntStateOf(0) }
    // Slides out from behind the sleeve as on boppin.de, except in a Screens run. The system's animator scale shortens
    // it, to nothing when animations are off.
    val out = remember { Animatable(if (BuildConfig.SCREENS_RUN) RECORD_OUT else 0f) }
    LaunchedEffect(Unit) { out.animateTo(RECORD_OUT, tween(durationMillis = 900, delayMillis = 150, easing = slideEasing)) }
    val description =
        bop.album?.let { stringResource(R.string.coverOf, it) } ?: stringResource(R.string.coverArtFor, bop.title)
    val copyLink = stringResource(R.string.copyLink)
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        // boppin.de's `min(76%, 300px)` of the page's column, moved left by a tenth so the record has room; in two
        // columns the whole column, the record out in the gap.
        val side = if (twoColumns) minOf(maxWidth, 400.dp) else minOf(maxWidth * 0.76f, 300.dp)
        val record = side * 0.94f
        Box(Modifier.align(Alignment.TopCenter).offset(x = if (twoColumns) 0.dp else -side * 0.1f).size(side)) {
            TurningRecord(
                playing = spinning,
                label = cover,
                tappable = false,
                modifier =
                    Modifier
                        .offset { IntOffset(((side * 0.03f + record * out.value).toPx()).roundToInt(), (side * 0.03f).toPx().roundToInt()) }
                        .size(record),
            )
            Sleeve(
                cover,
                Modifier
                    .size(side)
                    // With no cover the drawn record says nothing to a screen reader, as on boppin.de.
                    .then(
                        if (bop.cover == null) {
                            Modifier.clearAndSetSemantics {}
                        } else {
                            Modifier.semantics {
                                contentDescription = description
                                role = Role.Image
                            }
                        },
                    )
                    .clickable(onClickLabel = copyLink) {
                        passOn.copy(context)
                        copies++
                        spinning = !spinning
                        scope.launch { out.animateTo(if (spinning) RECORD_SPINNING else RECORD_OUT, tween(durationMillis = 500, easing = slideEasing)) }
                    },
            )
            CopiedBubble(copies, Modifier.align(Alignment.BottomCenter).offset(y = (-14).dp).wrapContentSize(unbounded = true))
        }
    }
}

/** How far the record is out from behind the sleeve, in record widths: at rest, and turning fast after a tap. */
private const val RECORD_OUT = 0.26f
private const val RECORD_SPINNING = 0.42f

/** boppin.de's `cubic-bezier(.2,.8,.2,1)` (`../website/src/styles.ts`), for the first screen's moves and the Bop page's. */
internal val slideEasing = CubicBezierEasing(0.2f, 0.8f, 0.2f, 1f)

/**
 * The cover from the music app's server, null until it lands. A load that fails, as when the server breaks off the TLS
 * handshake, is asked again a few times, a little apart, rather than leave the cover missing until the page opens
 * again. A Screens run shows the drawn record alone: covers come from the music apps' servers, not the stand-in.
 */
@Composable
internal fun loadedCover(url: String?, pixels: Int = COVER_PIXELS): Painter? {
    if (BuildConfig.SCREENS_RUN || url == null) return null
    val platform = LocalPlatformContext.current
    var attempt by remember(url) { mutableIntStateOf(0) }
    // A new painter is a new request: Coil keeps no failed load to answer it from.
    val painter =
        key(url, attempt) {
            // A size of its own, as the painter is drawn only once loaded: left to the draw size, it would never load.
            rememberAsyncImagePainter(ImageRequest.Builder(platform).data(url).size(pixels).build())
        }
    val state by painter.state.collectAsState()
    val failed = state is AsyncImagePainter.State.Error
    LaunchedEffect(failed, attempt) {
        if (!failed || attempt >= COVER_ATTEMPTS - 1) return@LaunchedEffect
        delay(2000)
        attempt++
    }
    return (state as? AsyncImagePainter.State.Success)?.painter
}

private const val COVER_ATTEMPTS = 4

// The widest sleeve boppin.de draws, 400 px in its two columns (#210), at a phone's densest screens: a music app's
// 3000-pixel cover is cut down to it.
private const val COVER_PIXELS = 1200

/** boppin.de's `.art`, or `.noart`'s drawn record when the bop has no cover or it hasn't loaded. */
@Composable
internal fun Sleeve(cover: Painter?, modifier: Modifier) {
    val shape = RoundedCornerShape(4.dp)
    val sleeve = BoppinColors.sleeve
    Box(modifier.clip(shape).background(sleeve, shape)) {
        if (cover != null) {
            Image(cover, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
        } else {
            Canvas(Modifier.fillMaxSize()) {
                val side = minOf(size.width, size.height)
                drawCircle(BoppinColors.vinyl, side * 0.42f)
                drawCircle(Color.White, side * 0.3f)
                drawCircle(BoppinColors.vinyl, side * 0.026f)
            }
        }
    }
}

/** A music app's row: its mark and name, and an arrow for a real link or a magnifier for a search link. A tap opens the link. */
@Composable
private fun MusicAppRow(link: MusicAppLink, opened: (MusicApp) -> Unit) {
    val context = LocalContext.current
    val shape = RoundedCornerShape(12.dp)
    val said = stringResource(if (link.real) R.string.openIn else R.string.searchIn, link.name)
    Row(
        modifier =
            Modifier
                .fillMaxWidth()
                .heightIn(min = 56.dp)
                .clip(shape)
                .border(BorderStroke(1.dp, BoppinColors.lineStrong), shape)
                .clickable {
                    opened(MusicApp(link.id, link.name))
                    LinkOut.open(context, link.url)
                }
                .semantics(mergeDescendants = true) { contentDescription = said }
                .padding(start = 14.dp, end = 16.dp),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        MusicAppMark(link.id, link.name, 24.dp)
        Text(
            link.name,
            fontSize = 17.sp,
            fontWeight = FontWeight.SemiBold,
            // The row says "Open in Spotify"; the name alone would be read after it again.
            modifier = Modifier.weight(1f).padding(vertical = 8.dp).clearAndSetSemantics {},
        )
        // Both marks in one box, as boppin.de's `.end`, so a real link found while the page is open swaps in without
        // anything moving.
        Box(Modifier.size(18.dp)) {
            EndMark(R.drawable.ic_open, shown = link.real)
            EndMark(R.drawable.ic_search, shown = !link.real)
        }
    }
}

@Composable
private fun EndMark(icon: Int, shown: Boolean) {
    val spec = tween<Float>(durationMillis = 300, easing = slideEasing)
    val alpha by animateFloatAsState(if (shown) 1f else 0f, spec, label = "alpha")
    val scale by animateFloatAsState(if (shown) 1f else 0.6f, spec, label = "scale")
    Icon(
        painterResource(icon),
        contentDescription = null,
        tint = BoppinColors.muted,
        modifier =
            Modifier.fillMaxSize().graphicsLayer {
                this.alpha = alpha
                scaleX = scale
                scaleY = scale
            },
    )
}

/**
 * The music app's mark that `mise run //libs/catalog:marks` writes, or for a music app this build has none for, such as
 * one a newer Worker added, a neutral round mark with its initial: the music app shows with no app release.
 */
@Composable
internal fun MusicAppMark(id: String, name: String, size: Dp, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val mark = remember(id) { MusicAppMarks.drawable(context, id) }
    if (mark != null) {
        Image(painterResource(mark), contentDescription = null, modifier = modifier.size(size))
        return
    }
    Box(modifier.size(size).background(MaterialTheme.colorScheme.onBackground.copy(alpha = 0.08f), CircleShape), contentAlignment = Alignment.Center) {
        Text(
            remember(name) { MusicAppMarks.initial(name) },
            // Sized by the mark, not the person's text size, as the drawn marks are: the line too, which at the largest
            // text size pushed the letter out through the mark's foot.
            fontSize = with(LocalDensity.current) { (size * 0.5f).toSp() },
            lineHeight = with(LocalDensity.current) { size.toSp() },
            fontWeight = FontWeight.Medium,
            modifier = Modifier.clearAndSetSemantics {},
        )
    }
}

/**
 * boppin.de's `.more`: a dashed row, not a button of the list, with the marks of what it holds and how many, that opens
 * in place.
 */
@Composable
private fun MoreMusicApps(links: List<MusicAppLink>, opened: (MusicApp) -> Unit) {
    var open by rememberSaveable { mutableStateOf(false) }
    val chevron by animateFloatAsState(if (open) 180f else 0f, tween(200), label = "chevron")
    val line = BoppinColors.lineStrong
    val background = MaterialTheme.colorScheme.background
    val state = stringResource(if (open) R.string.expanded else R.string.collapsed)
    // TIDAL's Design Guidelines forbid overlapping its diamond, so the next music app's mark takes its place.
    val stacked = links.filter { it.id !in neverStacked }.take(MARKS_STACKED)
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .heightIn(min = 52.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .drawBehind {
                        val stroke = 1.dp.toPx()
                        drawRoundRect(
                            line,
                            topLeft = Offset(stroke / 2, stroke / 2),
                            size = Size(size.width - stroke, size.height - stroke),
                            cornerRadius = CornerRadius(12.dp.toPx() - stroke / 2),
                            style = Stroke(stroke, pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 3.dp.toPx()))),
                        )
                    }
                    .clickable(role = Role.Button) { open = !open }
                    // A <details> on boppin.de, which says whether it is open; a row doesn't on its own.
                    .semantics(mergeDescendants = true) { stateDescription = state }
                    .padding(start = 14.dp, end = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (stacked.isNotEmpty()) {
                // Each mark in a ring of the page's colour, over the one before it, as boppin.de's `.stack`.
                Box(Modifier.padding(start = 4.dp).width(MARK_RINGED + MARK_STEP * (stacked.size - 1))) {
                    stacked.forEachIndexed { index, link ->
                        MusicAppMark(
                            link.id,
                            link.name,
                            22.dp,
                            Modifier.offset(x = MARK_STEP * index).background(background, CircleShape).padding(2.dp),
                        )
                    }
                }
            }
            Text(stringResource(R.string.moreMusicApps), fontSize = 16.sp, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f))
            Text("${links.size}", fontSize = 14.sp, color = BoppinColors.muted)
            Icon(painterResource(R.drawable.ic_chevron), contentDescription = null, tint = BoppinColors.muted, modifier = Modifier.size(18.dp).rotate(chevron))
        }
        AnimatedVisibility(visible = open, enter = expandVertically() + fadeIn(), exit = shrinkVertically() + fadeOut()) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                for (link in links) MusicAppRow(link, opened)
            }
        }
    }
}

private const val MARKS_STACKED = 4
private val neverStacked = setOf("tidal")
private val MARK_RINGED = 26.dp
private val MARK_STEP = 16.dp

/** boppin.de's `.foot`, with Settings and How to share. A link out opens in the browser, never inside the boppin app. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun BopPageFooter(openSettings: () -> Unit, openHowToShare: () -> Unit, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    FlowRow(modifier.fillMaxWidth().padding(bottom = 14.dp), horizontalArrangement = Arrangement.Center) {
        FooterLink(stringResource(R.string.settings), openSettings)
        FooterLink(stringResource(R.string.howToShare), openHowToShare)
        FooterLink(stringResource(R.string.privacyLink)) { LinkOut.open(context, Boppin.PRIVACY) }
    }
}

@Composable
private fun FooterLink(text: String, onClick: () -> Unit) {
    Text(
        text,
        fontSize = 13.sp,
        color = BoppinColors.muted,
        textDecoration = TextDecoration.Underline,
        modifier =
            Modifier
                .clickable(onClick = onClick)
                .heightIn(min = 44.dp)
                .wrapContentSize()
                .padding(horizontal = 8.dp),
    )
}

/** Copy puts the short link on the clipboard; Share hands the system share sheet the short link alone. Copy is filled for the Maker, who came to copy the link. */
@Composable
private fun PassOnButtons(passOn: PassOn, copyFilled: Boolean) {
    val context = LocalContext.current
    var copies by remember { mutableIntStateOf(0) }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Box {
            RoundButton(R.drawable.ic_copy, stringResource(R.string.copyLink), filled = copyFilled) {
                passOn.copy(context)
                copies++
            }
            CopiedBubble(copies, Modifier.align(Alignment.TopCenter).offset(y = (-40).dp).wrapContentSize(unbounded = true))
        }
        RoundButton(R.drawable.ic_share, stringResource(R.string.share), filled = false) {
            context.startActivity(passOn.shareIntent())
        }
    }
}

/**
 * "Copied" for a moment after each copy, as boppin.de says it. From Android 13 the system shows what was copied
 * itself, and an app's own word beside it says it twice, so there the bubble stays away.
 */
@Composable
private fun CopiedBubble(copies: Int, modifier: Modifier) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) return
    var shown by remember { mutableStateOf(false) }
    LaunchedEffect(copies) {
        if (copies == 0) return@LaunchedEffect
        shown = true
        delay(1600)
        shown = false
    }
    AnimatedVisibility(visible = shown, enter = fadeIn(), exit = fadeOut(), modifier = modifier) {
        Text(
            stringResource(R.string.copied),
            color = MaterialTheme.colorScheme.background,
            fontSize = 14.sp,
            fontWeight = FontWeight.SemiBold,
            modifier =
                Modifier
                    .background(MaterialTheme.colorScheme.onBackground, CircleShape)
                    .padding(horizontal = 14.dp, vertical = 7.dp)
                    .semantics { liveRegion = LiveRegionMode.Polite },
        )
    }
}

/** boppin.de's `.round` button, and `.round.filled`. */
@Composable
private fun RoundButton(icon: Int, label: String, filled: Boolean, onClick: () -> Unit) {
    val ink = MaterialTheme.colorScheme.onBackground
    IconButton(
        onClick = onClick,
        modifier =
            Modifier
                .size(48.dp)
                .background(if (filled) ink else MaterialTheme.colorScheme.background, CircleShape)
                .border(BorderStroke(1.dp, if (filled) ink else BoppinColors.lineStrong), CircleShape),
    ) {
        Icon(painterResource(icon), contentDescription = label, tint = if (filled) MaterialTheme.colorScheme.background else ink, modifier = Modifier.size(20.dp))
    }
}
