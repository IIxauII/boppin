plugins {
    alias(libs.plugins.android.application) apply false
    // The Android plugin compiles Kotlin itself, with the Kotlin it ships; naming Kotlin's Compose
    // plugin here is also what moves that Kotlin up to the version catalog's.
    alias(libs.plugins.kotlin.compose) apply false
}
