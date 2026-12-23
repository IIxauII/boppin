package de.boppin

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import android.util.Log
import androidx.activity.ComponentActivity
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.AndroidComposeTestRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performSemanticsAction
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice

fun shell(command: String): String =
    InstrumentationRegistry.getInstrumentation().uiAutomation.executeShellCommand(command).use { output ->
        // Reading the output to its end waits for the command to end.
        ParcelFileDescriptor.AutoCloseInputStream(output).readBytes().decodeToString()
    }

/**
 * An app that hangs as the emulator boots can raise its "isn't responding" dialog before the workflow hides them: the
 * launcher's in run 49045457400, System UI's in run 50263504793.
 */
fun closeADialogLeftFromTheBoot() {
    val device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
    device.findObject(By.res("android", "aerr_close"))?.let {
        it.click()
        device.waitForIdle()
    }
}

fun AndroidComposeTestRule<*, out ComponentActivity>.text(id: Int): String = activity.getString(id)

@OptIn(ExperimentalTestApi::class)
fun AndroidComposeTestRule<*, out ComponentActivity>.openSettings() {
    onNodeWithContentDescription(text(R.string.settings)).performClick()
    waitUntilAtLeastOneExists(hasText(text(R.string.sourceCode)), 5_000)
}

/** Typed, the link would arrive a character at a time and wait for Return, so it goes through the clipboard. */
fun AndroidComposeTestRule<*, out ComponentActivity>.paste(answer: String) {
    val instrumentation = InstrumentationRegistry.getInstrumentation()
    instrumentation.runOnMainSync {
        val clipboard = activity.getSystemService(ClipboardManager::class.java)
        clipboard.setPrimaryClip(ClipData.newPlainText("link", "https://stand-in.test/$answer"))
    }
    val box = onNodeWithTag("paste-box")
    box.performClick()
    waitForTheKeyboard()
    box.performSemanticsAction(SemanticsActions.PasteText)
    waitForTheKeyboardToGo()
}

/** A slow emulator can look at a wait only after its first 2 s, when the record has moved on to its second line. */
fun waitSaying(firstLine: String): SemanticsMatcher =
    hasContentDescription(firstLine) or hasContentDescription("A music app is taking a while.")

fun AndroidComposeTestRule<*, out ComponentActivity>.openClaimedLink(id: String) {
    activity.startActivity(
        Intent(Intent.ACTION_VIEW, Uri.parse("https://boppin.de/s/$id")).setPackage(activity.packageName)
    )
    waitForIdle()
}

/**
 * Gone for a whole second, as Android 12's keyboard can show once more after it went, and a Back or a tap sent then is
 * lost to it (Android Devices runs 50558037906 and 50559965162).
 */
fun AndroidComposeTestRule<*, out ComponentActivity>.waitForTheKeyboardToGo() {
    if (!waitForTheKeyboardTo(show = false, forMillis = 1_000)) {
        Log.w("Steps", "The keyboard didn't go in 10 s: going on with it up")
    }
}

/** A link pasted while the keyboard is still starting on the box is taken back by its start, leaving the box empty. */
fun AndroidComposeTestRule<*, out ComponentActivity>.waitForTheKeyboard() {
    if (!waitForTheKeyboardTo(show = true)) {
        Log.w(
            "Steps",
            "The keyboard didn't come up in 10 s: pasting anyway, and the box may lose the link"
        )
    }
}

private fun AndroidComposeTestRule<*, out ComponentActivity>.waitForTheKeyboardTo(
    show: Boolean,
    forMillis: Long = 0
): Boolean {
    val instrumentation = InstrumentationRegistry.getInstrumentation()
    val deadline = SystemClock.uptimeMillis() + 10_000
    var since: Long? = null
    while (SystemClock.uptimeMillis() < deadline) {
        // Compose moves on only while a test waits for it, and the keyboard goes once the box has lost its focus.
        waitForIdle()
        var shown = !show
        instrumentation.runOnMainSync {
            shown =
                ViewCompat.getRootWindowInsets(activity.window.decorView)?.isVisible(WindowInsetsCompat.Type.ime()) ==
                true
        }
        if (shown == show) {
            val now = SystemClock.uptimeMillis()
            val start = since ?: now
            if (now - start >= forMillis) return true
            since = start
        } else {
            since = null
        }
        Thread.sleep(100)
    }
    return false
}
