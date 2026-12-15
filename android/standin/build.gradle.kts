plugins {
    alias(libs.plugins.android.application)
}

android {
    namespace = "de.standin"
    compileSdk {
        version = release(37) {
            minorApiLevel = 2
        }
    }
    defaultConfig {
        applicationId = "de.standin"
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "1"
    }
}
