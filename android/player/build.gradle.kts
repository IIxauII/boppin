plugins {
    alias(libs.plugins.android.application)
}

android {
    namespace = "de.player"
    compileSdk {
        version = release(37) {
            minorApiLevel = 2
        }
    }
    defaultConfig {
        applicationId = "de.player"
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "1"
    }
    flavorDimensions += "player"
    productFlavors {
        // The app the sent link belongs to.
        create("sender") {
            dimension = "player"
            applicationId = "de.music"
            manifestPlaceholders += mapOf("name" to "Sender's music app", "host" to "music.example.com", "scheme" to "standinmusic")
        }
        // The Receiver's own.
        create("saved") {
            dimension = "player"
            applicationId = "de.saved"
            manifestPlaceholders += mapOf("name" to "Saved music app", "host" to "saved.example.com", "scheme" to "standinsaved")
        }
    }
}