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
        buildConfigField("String", "API_BASE", "\"${providers.gradleProperty("boppin.apiBase").get()}\"")
        buildConfigField("boolean", "SCREENS_RUN", providers.gradleProperty("boppin.screensRun").get())

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        // Each test starts the boppin app as if newly installed: the orchestrator clears its data
        // before every test. The test storage service carries the pictures to
        // app/build/outputs/connected_android_test_additional_output/.
        testInstrumentationRunnerArguments["clearPackageData"] = "true"
        testInstrumentationRunnerArguments["useTestStorageService"] = "true"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    testOptions {
        execution = "ANDROIDX_TEST_ORCHESTRATOR"
        animationsDisabled = true
        // Robolectric reads the app's resources as the device would, so a unit test sees which language a
        // text comes in.
        unitTests {
            isIncludeAndroidResources = true
        }
    }
}

// A failing test is read in the Android Build run's log: the whole failure goes there, not only
// the line it failed on.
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
    testImplementation(libs.robolectric)

    androidTestImplementation(platform(libs.androidx.compose.bom))
    androidTestImplementation(libs.androidx.compose.ui.test.junit4)
    androidTestImplementation(libs.androidx.test.ext.junit)
    androidTestImplementation(libs.androidx.test.runner)
    androidTestImplementation(libs.androidx.test.services.storage)
    debugImplementation(libs.androidx.compose.ui.test.manifest)
    androidTestUtil(libs.androidx.test.orchestrator)
    androidTestUtil(libs.androidx.test.services)
}
