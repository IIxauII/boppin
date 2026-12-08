import org.gradle.api.tasks.testing.logging.TestExceptionFormat

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
}

android {
    namespace = "de.boppin"
    // The newest SDK with its newest minor release: Compose refuses to build against less than
    // 37.1. A target SDK has no minor part.
    compileSdk {
        version = release(37) {
            minorApiLevel = 2
        }
    }

    defaultConfig {
        applicationId = providers.gradleProperty("boppin.applicationId").get()
        minSdk = 26
        targetSdk = 37
        versionName = providers.gradleProperty("boppin.versionName").get()
        versionCode = providers.gradleProperty("boppin.versionCode").get().toInt()
    }

    buildFeatures {
        compose = true
    }
}

// Nothing here runs on the Linux machine, so a failing test is read in the Build run's log:
// the whole failure goes there, not only the line it failed on.
tasks.withType<Test>().configureEach {
    testLogging {
        exceptionFormat = TestExceptionFormat.FULL
    }
}

dependencies {
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.activity.compose)

    testImplementation(libs.junit)
}
