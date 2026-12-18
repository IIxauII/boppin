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

// The stand-ins run in the test APK's own process, which holds no Kotlin standard library: no lateinit, `!!` or Kotlin
// extension on a platform value here, since each adds a null check that calls into it (run 49044363378).

/** A chat with one message, the Claimed link in [LINK]: a tap on it starts it as a URLSpan does, from the chat's screen. */
class ChatStandIn : Activity() {
    private var message: TextView? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val message = TextView(this).apply {
            textSize = 18f
            movementMethod = LinkMovementMethod.getInstance()
        }
        // As big as the message alone, in the middle of the screen: UiAutomator taps a view's middle, which must be on
        // the link, and clear of the status bar the window is drawn under.
        setContentView(
            message,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
            )
        )
        this.message = message
    }

    /**
     * The message shows once the window has focus, which reaches it through its input channel: a test that taps it as
     * soon as it shows is never dropped as the window opens (run 49042828691).
     */
    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        val message = message ?: return
        if (hasFocus && message.text.length == 0) {
            message.text = intent.getStringExtra(LINK)
            Linkify.addLinks(message, Linkify.WEB_URLS)
        }
    }

    companion object {
        const val LINK = "link"
    }
}

/** Taps [link] in the [ChatStandIn], which opens it the way a chat's link does. */
fun tapInAChat(link: String) {
    val instrumentation = InstrumentationRegistry.getInstrumentation()
    val chat =
        Intent().setClassName(instrumentation.context.packageName, ChatStandIn::class.java.name).putExtra(
            ChatStandIn.LINK,
            link
        )
    instrumentation.context.startActivity(chat.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    val shown =
        checkNotNull(UiDevice.getInstance(instrumentation).wait(Until.findObject(By.text(link)), 10_000)) {
            "the chat didn't show $link"
        }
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
