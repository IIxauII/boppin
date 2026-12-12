package de.boppin

import android.content.Intent
import android.os.Build
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until

/**
 * Approves [host]'s links for [packageName] by command, as Android's own check of `/.well-known/assetlinks.json` can't
 * approve a debug build (#227). Android 12 brought `pm set-app-links`; before it, as on the Android Devices
 * workflow's Android 8, `pm set-app-link ... always` opens all of a package's claimed links without asking.
 */
fun approveClaim(packageName: String, host: String) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) shell("pm set-app-links --package $packageName 2 $host") else shell("pm set-app-link $packageName always")
}

/** Takes back what [approveClaim] approved for [packageName]. */
fun withdrawClaims(packageName: String) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) shell("pm set-app-links --package $packageName 0 all") else shell("pm set-app-link $packageName undefined")
}

/** Taps [link] in the test APK's chat stand-in ([ChatStandIn]), which opens it the way a chat's link does. */
fun tapInAChat(link: String) {
    val instrumentation = InstrumentationRegistry.getInstrumentation()
    val chat = Intent().setClassName(instrumentation.context.packageName, ChatStandIn::class.java.name).putExtra(ChatStandIn.LINK, link)
    instrumentation.context.startActivity(chat.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    val shown = checkNotNull(UiDevice.getInstance(instrumentation).wait(Until.findObject(By.text(link)), 10_000)) { "the chat didn't show $link" }
    shown.click()
}
