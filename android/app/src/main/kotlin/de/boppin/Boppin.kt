package de.boppin

object Boppin {
    const val NAME = "boppin"

    const val USER_AGENT = "boppin-android"

    const val PRIVACY = "https://boppin.de/privacy"

    const val SOURCE_CODE = "https://github.com/IIxauII/boppin"
}

/** Lets JVM snapshot tests hold screens still without changing `BuildConfig` and invalidating Gradle caches. */
internal var screensRunOverride: Boolean? = null

internal val isScreensRun: Boolean
    get() = screensRunOverride ?: BuildConfig.SCREENS_RUN
