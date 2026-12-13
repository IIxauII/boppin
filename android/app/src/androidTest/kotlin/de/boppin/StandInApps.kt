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
 * Taps [link] in the [ChatStandIn], which opens it the way a chat's link does, once the chat's window has focus: its
 * text shows before the window takes input, and a tap then is dropped (run 49042828691). Tapped once only, as a
 * second tap on a slow open would open the link twice.
 */
fun tapInAChat(link: String) {
    val instrumentation = InstrumentationRegistry.getInstrumentation()
    val device = UiDevice.getInstance(instrumentation)
    val chatPackage = instrumentation.context.packageName
    val chat = Intent().setClassName(chatPackage, ChatStandIn::class.java.name).putExtra(ChatStandIn.LINK, link)
    instrumentation.context.startActivity(chat.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    val shown = checkNotNull(device.wait(Until.findObject(By.text(link)), 10_000)) { "the chat didn't show $link" }
    val focused = (1..40).any {
        val has = instrumentation.uiAutomation.windows.any { it.isFocused && it.root?.packageName?.toString() == chatPackage }
        if (!has) Thread.sleep(250)
        has
    }
    check(focused) { "the chat's window took no focus in 10 s" }
    shown.click()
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
