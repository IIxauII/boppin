package de.boppin

import android.os.Build

/**
 * Approves [host]'s links for [packageName] by command, as Android's own check of `/.well-known/assetlinks.json` can't
 * approve a debug build (#227). Android 12 brought `pm set-app-links`; before it, as on the Android Devices
 * workflow's Android 8, `pm set-app-link ... always` opens all of a package's claimed links without asking.
 */
fun approveClaim(packageName: String, host: String) {
    if (Build.VERSION.SDK_INT >=
        Build.VERSION_CODES.S
    ) {
        shell("pm set-app-links --package $packageName 2 $host")
    } else {
        shell("pm set-app-link $packageName always")
    }
}

fun withdrawClaims(packageName: String) {
    if (Build.VERSION.SDK_INT >=
        Build.VERSION_CODES.S
    ) {
        shell("pm set-app-links --package $packageName 0 all")
    } else {
        shell("pm set-app-link $packageName undefined")
    }
}
