package de.boppin

import android.content.Context
import android.content.Intent
import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.AndroidComposeTestRule
import androidx.lifecycle.Lifecycle
import androidx.test.core.app.ActivityScenario
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.runner.lifecycle.ActivityLifecycleMonitorRegistry
import androidx.test.runner.lifecycle.Stage
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.rules.TestRule

/** One of boppin's see-through screens, started with the `ACTION_SEND` a chat sends. */
class SharedInto<A : ComponentActivity>(private val screen: Class<A>) {
    private var scenario: ActivityScenario<A>? = null

    val compose =
        AndroidComposeTestRule<TestRule, A>(
            activityRule = TestRule { base, _ -> base },
            activityProvider = {
                var activity: A? = null
                checkNotNull(scenario) { "nothing shared yet" }.onActivity { activity = it }
                checkNotNull(activity)
            }
        )

    fun share(answer: String) {
        if (largestText) {
            val fontScale = InstrumentationRegistry.getInstrumentation().targetContext.resources.configuration.fontScale
            check(fontScale >= 2f) { "the pass at the largest text size runs at font scale $fontScale, not 2" }
        }
        scenario = ActivityScenario.launch(sending("https://stand-in.test/$answer"))
    }

    /** For a share that ends at once, which `ActivityScenario` would wait to see on screen. */
    fun shareFrom(context: Context, text: String) =
        context.startActivity(sending(text).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))

    private fun sending(text: String): Intent = Intent(Intent.ACTION_SEND)
        .setClass(InstrumentationRegistry.getInstrumentation().targetContext, screen)
        .setType("text/plain")
        .putExtra(Intent.EXTRA_TEXT, text)

    fun assertItEnded() {
        val ended = checkNotNull(scenario)
        val deadline = System.currentTimeMillis() + 5_000
        while (ended.state != Lifecycle.State.DESTROYED && System.currentTimeMillis() < deadline) Thread.sleep(100)
        assertEquals(Lifecycle.State.DESTROYED, ended.state)
        var resumed = emptyList<String>()
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            resumed =
                ActivityLifecycleMonitorRegistry.getInstance().getActivitiesInStage(Stage.RESUMED).map {
                    it.javaClass.name
                }
        }
        assertTrue("boppin opened $resumed", resumed.none { it.startsWith("de.boppin.") })
    }

    fun close() {
        scenario?.close()
    }
}
