import org.gradle.api.tasks.testing.logging.TestExceptionFormat
import org.gradle.process.CommandLineArgumentProvider

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

android {
    namespace = "de.boppin"
    // Compose refuses to build against less than 37.1.
    compileSdk {
        version = release(37) {
            minorApiLevel = 2
        }
    }

    defaultConfig {
        applicationId = providers.gradleProperty("boppin.applicationId").get()
        // Any lower, and claiming the music apps' addresses too would cost boppin.de's claim its verification (#389).
        // Android Devices runs on this Android: change them together.
        minSdk = 31
        targetSdk = 37
        versionName = providers.gradleProperty("boppin.versionName").get()
        versionCode = providers.gradleProperty("boppin.versionCode").get().toInt()
        buildConfigField("String", "API_BASE", "\"${providers.gradleProperty("boppin.apiBase").get()}\"")
        buildConfigField("boolean", "SCREENS_RUN", providers.gradleProperty("boppin.screensRun").get())

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        testInstrumentationRunnerArguments["clearPackageData"] = "true"
        testInstrumentationRunnerArguments["useTestStorageService"] = "true"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    lint {
        warningsAsErrors = true
    }

    testOptions {
        execution = "ANDROIDX_TEST_ORCHESTRATOR"
        animationsDisabled = !providers.gradleProperty("boppin.recording").get().toBoolean()
        unitTests {
            isIncludeAndroidResources = true
        }
    }
}

class LibsPathArgumentProvider(@get:Internal val libsDir: Directory) : CommandLineArgumentProvider {
    override fun asArguments() = listOf("-Dboppin.libs=${libsDir.asFile.absolutePath}")
}

class SnapshotsDirArgumentProvider(@get:OutputDirectory val snapshotsDir: Provider<Directory>) :
    CommandLineArgumentProvider {
    override fun asArguments() = listOf("-Dboppin.snapshotsDir=${snapshotsDir.get().asFile.absolutePath}")
}

abstract class DownloadTestRunnerTask : DefaultTask() {
    @get:InputFiles
    @get:PathSensitive(PathSensitivity.NONE)
    abstract val runnerFiles: ConfigurableFileCollection

    @TaskAction
    fun download() {
        val fetched = runnerFiles.files
        check(fetched.isNotEmpty()) {
            "No configuration of the test runner's libraries: the Android plugin renamed them"
        }
        logger.lifecycle("The test runner's libraries: ${fetched.size} files")
    }
}

tasks.withType<Test>().configureEach {
    testLogging {
        exceptionFormat = TestExceptionFormat.FULL
    }
    val repoLibs = rootProject.layout.projectDirectory.dir("../libs")
    inputs.files(fileTree(repoLibs) { include("*/answers/**", "*/cases/**") }).withPathSensitivity(
        PathSensitivity.RELATIVE
    )
    jvmArgumentProviders.add(LibsPathArgumentProvider(repoLibs))
    val snapshotsDir =
        layout.projectDirectory.dir(providers.gradleProperty("boppin.snapshotsDir"))
            .orElse(layout.buildDirectory.dir("outputs/snapshots"))
    jvmArgumentProviders.add(SnapshotsDirArgumentProvider(snapshotsDir))
}

// Android's test runner fetches these only when the UI tests start, after the build step and its tries, where Maven
// Central answered 429 Too Many Requests (Android Screens runs 49772490865 and 49839763048).
val downloadTestRunner = tasks.register<DownloadTestRunnerTask>("downloadTestRunner") {
    runnerFiles.from(configurations.matching { it.name.contains("unified-test-platform") && it.isCanBeResolved })
}
tasks.matching { it.name == "assembleDebugAndroidTest" }.configureEach { dependsOn(downloadTestRunner) }

// The accessibility checks' Guava carries ListenableFuture itself and asks for the empty listenablefuture 9999.0, which
// clashes with the app's 1.0 that the UI tests' classpath is held to.
configurations.matching { it.name.contains("AndroidTest") }.configureEach {
    exclude(group = "com.google.guava", module = "listenablefuture")
}

dependencies {
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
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
        // The app's libraries ask for 1.1.0, androidx.test holds it to 1.2.0, and the UI tests' classpath is held to
        // the app's versions, so Gradle finds no version for both unless the app takes 1.2.0 too.
        implementation(libs.androidx.concurrent.futures)
    }
}
