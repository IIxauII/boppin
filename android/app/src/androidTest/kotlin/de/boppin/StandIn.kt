package de.boppin

import android.os.Build
import androidx.test.platform.app.InstrumentationRegistry

/** The first request from an emulator just booted can be slow. */
const val ANSWER_TIMEOUT_MILLIS = 30_000L

/** Each test needs the grant anew, as it is cleared with the app's data. */
fun letTheAppReachTheStandIn() {
    if (Build.VERSION.SDK_INT < ANDROID_17) return
    val instrumentation = InstrumentationRegistry.getInstrumentation()
    instrumentation.uiAutomation.grantRuntimePermission(
        instrumentation.targetContext.packageName,
        "android.permission.ACCESS_LOCAL_NETWORK"
    )
}
