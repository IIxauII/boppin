package de.boppin

import android.app.Activity
import android.os.Bundle
import android.text.method.LinkMovementMethod
import android.text.util.Linkify
import android.view.Gravity
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.TextView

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
