plugins {
    alias(libs.plugins.android.application)
}

android {
    namespace = "de.eyes"
    compileSdk {
        version = release(37) {
            minorApiLevel = 2
        }
    }
    defaultConfig {
        applicationId = "de.eyes"
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "1"
    }
}
