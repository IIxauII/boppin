package de.boppin

import android.os.Build
import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.AndroidComposeTestRule
import androidx.compose.ui.test.junit4.accessibility.disableAccessibilityChecks
import androidx.compose.ui.test.junit4.accessibility.enableAccessibilityChecks
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.tryPerformAccessibilityChecks
import androidx.test.platform.app.InstrumentationRegistry
import com.google.android.apps.common.testing.accessibility.framework.AccessibilityCheckResult.AccessibilityCheckResultType
import com.google.android.apps.common.testing.accessibility.framework.AccessibilityHierarchyCheck
import com.google.android.apps.common.testing.accessibility.framework.AccessibilityViewCheckResult
import com.google.android.apps.common.testing.accessibility.framework.checks.ImageContrastCheck
import com.google.android.apps.common.testing.accessibility.framework.checks.TextContrastCheck
import com.google.android.apps.common.testing.accessibility.framework.integrations.espresso.AccessibilityValidator
import com.google.android.apps.common.testing.accessibility.framework.uielement.ViewHierarchyElement
import java.util.Locale
import kotlin.reflect.KClass

/** Whether each screen's accessibility is checked, which a workflow passes as `accessibilityChecks` on the newest Android alone (#53). */
val accessibilityChecks: Boolean
    get() = InstrumentationRegistry.getArguments().getString("accessibilityChecks") == "YES"

/**
 * Google's Accessibility Test Framework, the checks Android's Accessibility Scanner runs, failing on what it calls
 * an error, a missing label or a touch target under 48 dp among its newest checks, and on contrast it calls too low.
 */
object AccessibilityChecks {
    /**
     * A Compose text or icon has no colour the framework can read, so it judges contrast from a screenshot and calls
     * every shortfall a warning: as an error alone, a placeholder at 1.14:1 passed.
     */
    private val contrastChecks = setOf(TextContrastCheck::class.java, ImageContrastCheck::class.java)

    fun isFault(result: AccessibilityViewCheckResult): Boolean {
        val severe = when (result.type) {
            AccessibilityCheckResultType.ERROR -> true
            AccessibilityCheckResultType.WARNING -> result.accessibilityHierarchyCheck in contrastChecks
            else -> false
        }
        return severe && falseAlarms.none { it.matches(result) }
    }

    /**
     * Known false alarms. One goes in only with the run that showed it, and its reason says why a person using large
     * text or TalkBack is not let down.
     */
    val falseAlarms: List<FalseAlarm> =
        listOf(
            FalseAlarm(
                TextContrastCheck::class,
                "paste-box",
                "A wait's greyed words are drawn at --muted, #9A9A9A on the box's #0F0F0F in dark: 6.9:1. The check " +
                    "averages their letters' edges into #787878 (4.34:1), and whether that lands under 4.5 depends " +
                    "on the letters: android-paste-box-wait-pick-dark, run 48793936614, while the plain wait's words " +
                    "pass."
            )
        )
}

/**
 * A result the checks report that isn't a fault: the check, the element as a failure names it, and why. Matched by
 * check and element, so the same check on another element still fails.
 */
class FalseAlarm(
    val check: KClass<out AccessibilityHierarchyCheck>,
    val element: String,
    val why: String,
    /** For an alarm the largest text size causes: at the default size the check still holds. */
    val onlyAtLargestText: Boolean = false
) {
    fun matches(result: AccessibilityViewCheckResult): Boolean =
        result.accessibilityHierarchyCheck == check.java && result.element?.name == element &&
            (largestText || !onlyAtLargestText)
}

/**
 * Checks the screen the boppin app shows, each of its Compose windows, and fails naming each check and element that
 * isn't a known false alarm. Run as each screen is taken, not before every tap as Compose would by itself: the
 * screens are what a run shows, and what the list of false alarms names.
 */
fun AndroidComposeTestRule<*, out ComponentActivity>.checkAccessibility(screen: String) {
    // Compose's checks need Android 14: below it, a run that asks for them fails rather than passes unchecked.
    check(Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        "accessibility checks need Android 14 or newer"
    }
    val faults = mutableListOf<AccessibilityViewCheckResult>()
    val validator = AccessibilityValidator()
        .setRunChecksFromRootView(true)
        // The listener names the faults the framework's own exception would describe by view class alone.
        .setThrowExceptionFor(null)
        .addCheckListener(
            AccessibilityValidator.AccessibilityCheckListener { _, results ->
                faults += results.filter(AccessibilityChecks::isFault)
            }
        )
    enableAccessibilityChecks(validator)
    try {
        onRoot().tryPerformAccessibilityChecks()
    } finally {
        disableAccessibilityChecks()
    }
    if (faults.isEmpty()) return
    throw AssertionError(
        faults.joinToString("\n", "$screen fails ${faults.size} accessibility check(s):\n") {
            "${it.accessibilityHierarchyCheck.simpleName} on ${it.element.described}: ${it.getMessage(Locale.ENGLISH)}"
        }
    )
}

/** What a false alarm names an element by: its test tag, else its content description, else its text. */
private val ViewHierarchyElement.name: String?
    get() = listOf(testTag, contentDescription, text).firstNotNullOfOrNull {
        it?.toString()?.takeIf(String::isNotEmpty)
    }

private val ViewHierarchyElement?.described: String
    get() {
        val element = this ?: return "no element"
        val name =
            element.name
                ?: return "an element of class ${element.className} with no test tag, content description or text, " +
                    "at ${element.boundsInScreen}"
        return "\"$name\" at ${element.boundsInScreen}"
    }
