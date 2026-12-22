package de.boppin

import android.app.Activity
import android.app.LocaleManager
import android.os.Build
import android.os.LocaleList
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assume.assumeTrue
import org.junit.rules.TestRule
import org.junit.runner.Description
import org.junit.runners.model.Statement

@Retention(AnnotationRetention.RUNTIME)
@Target(AnnotationTarget.FUNCTION)
annotation class InGerman

/** A rule, as a `@Before` would run only once the activity rule has started the boppin app. */
class TheTestsLanguage : TestRule {
    var language = "en"
        private set

    override fun apply(base: Statement, description: Description): Statement = object : Statement() {
        override fun evaluate() {
            if (description.getAnnotation(InGerman::class.java) == null) return base.evaluate()
            language = "de"
            showBoppinIn(language)
            try {
                base.evaluate()
            } finally {
                showBoppinInTheSystemsLanguage()
            }
        }
    }
}

fun showBoppinIn(language: String) {
    assumeTrue(
        "Android 13 brought a language of the app's own",
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
    )
    localeManager().applicationLocales = LocaleList.forLanguageTags(language)
}

fun checkShownIn(language: String, activity: Activity) {
    val shown = activity.resources.configuration.locales[0].language
    check(shown == language) { "the boppin app started in $shown, not $language" }
}

fun showBoppinInTheSystemsLanguage() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        localeManager().applicationLocales = LocaleList.getEmptyLocaleList()
    }
}

private fun localeManager(): LocaleManager =
    InstrumentationRegistry.getInstrumentation().targetContext.getSystemService(LocaleManager::class.java)
