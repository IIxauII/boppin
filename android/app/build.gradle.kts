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

    lint {
        warningsAsErrors = true
        // Each fails on what was released since, not on what a change did: a newer library, Gradle or Android plugin, or
        // a newer Android SDK on GitHub's runner.
        disable += setOf("GradleDependency", "NewerVersionAvailable", "AndroidGradlePluginVersion", "OldTargetApi")
    }

    testOptions {
        execution = "ANDROIDX_TEST_ORCHESTRATOR"
        animationsDisabled = !providers.gradleProperty("boppin.recording").get().toBoolean()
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
    // The unit tests read the Worker's saved answers and the rule cases where they live, in the repo's libs/
    // (root CLAUDE.md, "Saved answers"): a changed one runs them again.
    val repoLibs = rootProject.layout.projectDirectory.dir("../libs")
    inputs.files(fileTree(repoLibs) { include("*/answers/**", "*/cases/**") }).withPathSensitivity(
        PathSensitivity.RELATIVE
    )
    systemProperty("boppin.libs", repoLibs.asFile.absolutePath)
}

// Android's test runner, its Unified Test Platform, fetches libraries of its own when the UI tests start, after the
// workflows' build step and its tries: Maven Central turned them away there with 429 Too Many Requests (Android
// Screens runs 49772490865 and 49839763048). Building the UI tests fetches them too, so the build step's tries cover
// them, and the Gradle cache Android Build saves on main holds them.
val testRunner = files(configurations.matching { it.name.contains("unified-test-platform") && it.isCanBeResolved })
val downloadTestRunner = tasks.register("downloadTestRunner") {
    doLast {
        val fetched = testRunner.files
        check(fetched.isNotEmpty()) {
            "No configuration of the test runner's libraries: the Android plugin renamed them"
        }
        logger.lifecycle("The test runner's libraries: ${fetched.size} files")
    }
}
tasks.matching { it.name == "assembleDebugAndroidTest" }.configureEach { dependsOn(downloadTestRunner) }

// The accessibility checks bring Guava, which carries ListenableFuture itself and asks for the empty
// listenablefuture 9999.0 in place of the separate one. The UI tests' classpath is held to the app's versions,
// listenablefuture 1.0, and the two can't both be had: the UI tests take ListenableFuture from Guava alone.
configurations.matching { it.name.contains("AndroidTest") }.configureEach {
    exclude(group = "com.google.guava", module = "listenablefuture")
}

dependencies {
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.okhttp)
    implementation(libs.coil.compose)
    implementation(libs.coil.network.okhttp)

    testImplementation(libs.junit)
    testImplementation(libs.robolectric)
    testImplementation(libs.kotlinx.coroutines.test)
    testImplementation(libs.okhttp.mockwebserver)
    // Compose's test rule under Robolectric, so a screen's layout is checked on every PR, not only in Screens.
    testImplementation(platform(libs.androidx.compose.bom))
    testImplementation(libs.androidx.compose.ui.test.junit4)

    androidTestImplementation(platform(libs.androidx.compose.bom))
    androidTestImplementation(libs.androidx.compose.ui.test.junit4)
    androidTestImplementation(libs.androidx.compose.ui.test.junit4.accessibility)
    androidTestImplementation(libs.androidx.test.ext.junit)
    androidTestImplementation(libs.androidx.test.runner)
    androidTestImplementation(libs.androidx.test.services.storage)
    androidTestImplementation(libs.androidx.test.uiautomator)
    debugImplementation(libs.androidx.compose.ui.test.manifest)
    androidTestUtil(libs.androidx.test.orchestrator)
    androidTestUtil(libs.androidx.test.services)

    constraints {
        // The UI tests' classpath is held to the app's versions, and androidx.test holds concurrent-futures to 1.2.0
        // in its atomic group, where the app's libraries ask for 1.1.0. Once the accessibility checks joined the UI
        // tests, Gradle no longer settled the two by itself: the app takes 1.2.0 too.
        implementation(libs.androidx.concurrent.futures)
    }
}
