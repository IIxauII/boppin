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
import androidx.compose.ui.test.junit4.AndroidComposeTestRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performSemanticsAction
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice

/** Runs [command] as the shell user and waits for it to end. */
fun shell(command: String) {
    InstrumentationRegistry.getInstrumentation().uiAutomation.executeShellCommand(command).use { output ->
        ParcelFileDescriptor.AutoCloseInputStream(output).readBytes()
    }
}

/**
 * An app that hung as the emulator booted raised its "isn't responding" dialog before the workflow could hide them: the
 * launcher's stood over the share sheet in run 49045457400, System UI's over the tablet's scenes in run 50263504793.
 * Closed, the system starts the app again.
 */
fun closeADialogLeftFromTheBoot() {
    val device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
    device.findObject(By.res("android", "aerr_close"))?.let {
        it.click()
        device.waitForIdle()
    }
}

/**
 * Pastes into the Paste box a link that names the stand-in's saved answer for `POST /api/v1/bops`
 * (`../tools/stand-in/`), from the clipboard, as the text field's own Paste does: typed, the link
 * would arrive a character at a time and wait for Return.
 */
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
}

/**
 * Hands the running boppin app a Claimed link to the share ID [id] as Android does once boppin.de is approved for it: a
 * new intent to its screen. The stand-in answers the read for the ID (`../tools/stand-in/`). [ClaimedLinksTest] taps
 * one in a chat instead.
 */
fun AndroidComposeTestRule<*, out ComponentActivity>.openClaimedLink(id: String) {
    activity.startActivity(
        Intent(Intent.ACTION_VIEW, Uri.parse("https://boppin.de/s/$id")).setPackage(activity.packageName)
    )
    waitForIdle()
}

/** The wait drops the keyboard as it starts. A pass where it stays captures it up. */
fun AndroidComposeTestRule<*, out ComponentActivity>.waitForTheKeyboardToGo() {
    if (!waitForTheKeyboardTo(show = false)) Log.w("Steps", "The keyboard didn't go in 10 s: capturing with it up")
}

/**
 * A person pastes once the keyboard is up. Pasted while it was still starting on the box, the
 * link was taken back by its start: the box stood empty while the paste bopped. A pass where it
 * never comes up goes on after 10 s.
 */
fun AndroidComposeTestRule<*, out ComponentActivity>.waitForTheKeyboard() {
    if (!waitForTheKeyboardTo(show = true)) {
        Log.w(
            "Steps",
            "The keyboard didn't come up in 10 s: pasting anyway, and the box may lose the link"
        )
    }
}

/** Whether the keyboard came up or went, as [show] says, within 10 s. */
private fun AndroidComposeTestRule<*, out ComponentActivity>.waitForTheKeyboardTo(show: Boolean): Boolean {
    val instrumentation = InstrumentationRegistry.getInstrumentation()
    val deadline = SystemClock.uptimeMillis() + 10_000
    while (SystemClock.uptimeMillis() < deadline) {
        var shown = !show
        instrumentation.runOnMainSync {
            shown =
                ViewCompat.getRootWindowInsets(activity.window.decorView)?.isVisible(WindowInsetsCompat.Type.ime()) ==
                true
        }
        if (shown == show) {
            waitForIdle()
            return true
        }
        Thread.sleep(100)
    }
    return false
}
