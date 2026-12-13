package de.boppin

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.text.method.LinkMovementMethod
import android.text.util.Linkify
import android.view.Gravity
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.TextView
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until

/** A chat with one message, the Claimed link in [LINK]: a tap on it starts it as a URLSpan does, from the chat's screen. */
class ChatStandIn : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // As big as the message alone, in the middle of the screen: UiAutomator taps a view's middle, which must be on
        // the link, and clear of the status bar the window is drawn under.
        setContentView(
            TextView(this).apply {
                text = intent.getStringExtra(LINK)
                textSize = 18f
                Linkify.addLinks(this, Linkify.WEB_URLS)
                movementMethod = LinkMovementMethod.getInstance()
            },
            FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER),
        )
    }

    companion object {
        const val LINK = "link"
    }
}

/**
 * Taps [link] in the [ChatStandIn], which opens it the way a chat's link does, until something covers the chat: a
 * tap as the chat's window opens is dropped, its text shown before its window takes input (run 49042828691).
 */
fun tapInAChat(link: String) {
    val instrumentation = InstrumentationRegistry.getInstrumentation()
    val device = UiDevice.getInstance(instrumentation)
    val chat = Intent().setClassName(instrumentation.context.packageName, ChatStandIn::class.java.name).putExtra(ChatStandIn.LINK, link)
    instrumentation.context.startActivity(chat.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    checkNotNull(device.wait(Until.findObject(By.text(link)), 10_000)) { "the chat didn't show $link" }
    repeat(3) {
        val shown = device.findObject(By.text(link)) ?: return
        shown.click()
        if (device.wait(Until.gone(By.text(link)), 10_000) == true) return
    }
}

/** A music app, showing the link it was opened with. */
class MusicAppStandIn : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(TextView(this).apply { text = "${OPENED}${intent.dataString}" })
    }

    companion object {
        const val OPENED = "Deezer opened "
    }
}
