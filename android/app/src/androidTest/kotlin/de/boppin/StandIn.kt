package de.boppin

import android.os.Build
import androidx.test.platform.app.InstrumentationRegistry

/** How long a link pasted or shared waits for its answer: the first request from an emulator just booted can be slow. */
const val ANSWER_TIMEOUT_MILLIS = 30_000L

/**
 * Lets the boppin app reach the stand-in, before each test: the permission is cleared with the app's data. Without it
 * Android 17 lets no connection reach the stand-in, and a paste ends with no answer, Try again alone
 * (app/src/debug/AndroidManifest.xml). Older Android has no such permission.
 */
fun letTheAppReachTheStandIn() {
    if (Build.VERSION.SDK_INT < ANDROID_17) return
    val instrumentation = InstrumentationRegistry.getInstrumentation()
    instrumentation.uiAutomation.grantRuntimePermission(
        instrumentation.targetContext.packageName,
        "android.permission.ACCESS_LOCAL_NETWORK"
    )
}
