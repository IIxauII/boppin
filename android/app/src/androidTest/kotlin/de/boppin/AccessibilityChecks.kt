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
import com.google.android.apps.common.testing.accessibility.framework.AccessibilityViewCheckResult
import com.google.android.apps.common.testing.accessibility.framework.integrations.espresso.AccessibilityValidator
import com.google.android.apps.common.testing.accessibility.framework.uielement.ViewHierarchyElement
import java.util.Locale

/** Whether each screen's accessibility is checked, which a workflow passes as `accessibilityChecks` on the newest Android alone (#53). */
val accessibilityChecks: Boolean
    get() = InstrumentationRegistry.getArguments().getString("accessibilityChecks") == "YES"

/** The pass at the largest text size, which the workflow passes as `textSize`. */
val largestText: Boolean
    get() = InstrumentationRegistry.getArguments().getString("textSize") == "largest"

/**
 * A test the pass at the largest text size runs, which runs no other (`annotation` in the workflow): the Paste box,
 * the Bop page and the Share entry, as #53 asks.
 */
@Target(AnnotationTarget.FUNCTION)
@Retention(AnnotationRetention.RUNTIME)
annotation class LargestText

/**
 * Google's Accessibility Test Framework, the checks Android's Accessibility Scanner runs, failing on what it calls
 * an error: a missing label, failing contrast, a touch target under 48 dp, and the rest of its newest checks.
 */
object AccessibilityChecks {
    /**
     * Known false alarms. One goes in only with the run that showed it, and its reason says why a person using large
     * text or TalkBack is not let down.
     */
    val falseAlarms: List<FalseAlarm> = listOf()
}

/**
 * A result the checks report that isn't a fault: the check by its class's simple name, as a failure names it, the
 * element, and why. Matched by check and element, so the same check on another element still fails.
 */
class FalseAlarm(
    val check: String,
    /** The element's test tag, its content description or its text, as a failure names them. */
    val element: String,
    val why: String,
    /** For an alarm the largest text size causes: at the default size the check still holds. */
    val onlyAtLargestText: Boolean = false,
) {
    fun matches(result: AccessibilityViewCheckResult): Boolean {
        if (result.checkName != check || (onlyAtLargestText && !largestText)) return false
        val found = result.element ?: return false
        return element in listOfNotNull(found.testTag?.toString(), found.contentDescription?.toString(), found.text?.toString())
    }
}

/**
 * Checks the screen the boppin app shows, every window of it, and fails naming each check and element that isn't a
 * known false alarm. Run as each screen is taken, not before every tap as Compose would by itself: the screens are
 * what a run shows, and what the list of false alarms names.
 */
fun AndroidComposeTestRule<*, out ComponentActivity>.checkAccessibility(screen: String) {
    // Compose's checks need Android 14: below it, a run that asks for them fails rather than passes unchecked.
    check(Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) { "accessibility checks need Android 14 or newer" }
    val faults = mutableListOf<AccessibilityViewCheckResult>()
    val validator = AccessibilityValidator()
        .setRunChecksFromRootView(true)
        // The listener names the faults the framework's own exception would describe by view class alone.
        .setThrowExceptionFor(null)
        .addCheckListener(
            AccessibilityValidator.AccessibilityCheckListener { _, results ->
                faults += results.filterIsInstance<AccessibilityViewCheckResult>()
                    .filter { it.type == AccessibilityCheckResultType.ERROR && AccessibilityChecks.falseAlarms.none { alarm -> alarm.matches(it) } }
            },
        )
    enableAccessibilityChecks(validator)
    try {
        onRoot().tryPerformAccessibilityChecks()
    } finally {
        disableAccessibilityChecks()
    }
    if (faults.isNotEmpty()) {
        throw AssertionError(faults.joinToString("\n", "$screen fails ${faults.size} accessibility check(s):\n") { "${it.checkName} on ${it.element.described}: ${it.getMessage(Locale.ENGLISH)}" })
    }
}

private val AccessibilityViewCheckResult.checkName: String
    get() = accessibilityHierarchyCheck.simpleName

private val ViewHierarchyElement?.described: String
    get() {
        if (this == null) return "no element"
        val parts = listOfNotNull(
            testTag?.let { "test tag \"$it\"" },
            contentDescription?.let { "content description \"$it\"" },
            text?.let { "text \"$it\"" },
        )
        return (parts.ifEmpty { listOf("class ${className ?: "unknown"}") } + "at $boundsInScreen").joinToString(", ")
    }
