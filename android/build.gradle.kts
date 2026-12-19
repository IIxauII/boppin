plugins {
    alias(libs.plugins.android.application) apply false
    // The Android plugin compiles with the Kotlin it ships, and naming Kotlin's Compose plugin here is what moves that
    // Kotlin up to the version catalog's.
    alias(libs.plugins.kotlin.compose) apply false
    alias(libs.plugins.kotlin.serialization) apply false
}
