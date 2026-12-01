// PROTOTYPE for #21. Version from outside, signing from the environment, nothing secret in the file.
plugins { id("com.android.application") version "9.5.3" }

val keystore: String? = System.getenv("UPLOAD_KEYSTORE")

android {
    namespace = "de.boppin"
    compileSdk = 36
    defaultConfig {
        applicationId = "de.boppin"
        minSdk = 26
        targetSdk = 36
        versionCode = providers.gradleProperty("versionCode").orNull?.toInt() ?: 1
        versionName = providers.gradleProperty("versionName").orNull ?: "0.0.0"
    }
    signingConfigs {
        if (keystore != null) create("upload") {
            storeFile = file(keystore)
            storePassword = System.getenv("UPLOAD_KEYSTORE_PASSWORD")
            keyAlias = "upload"
            keyPassword = System.getenv("UPLOAD_KEYSTORE_PASSWORD")
        }
    }
    buildTypes { release { if (keystore != null) signingConfig = signingConfigs.getByName("upload") } }
}
