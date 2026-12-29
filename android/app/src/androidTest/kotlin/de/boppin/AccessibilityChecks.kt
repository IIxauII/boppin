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

val accessibilityChecks: Boolean
    get() = InstrumentationRegistry.getArguments().getString("accessibilityChecks") == "YES"

object AccessibilityChecks {
    /**
     * The framework can't read a Compose colour, so it judges contrast from a screenshot and calls every shortfall a
     * warning: with errors alone, a placeholder at 1.14:1 passed.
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

    /** One goes in only with the run that showed it and why a person using large text or TalkBack is not let down. */
    val falseAlarms: List<FalseAlarm> =
        listOf(
            FalseAlarm(
                TextContrastCheck::class,
                "paste-box",
                "A wait's greyed words are drawn at --muted, #9A9A9A on the box's #0F0F0F in dark: 6.9:1. The check " +
                    "averages their letters' edges into #787878 (4.34:1), and whether that lands under 4.5 depends " +
                    "on the letters: android-paste-box-wait-pick-dark, run 48793936614, while the plain wait's words " +
                    "pass."
            ),
            FalseAlarm(
                TextContrastCheck::class,
                "Bandcamp",
                "On slide 2 at the largest text the list's edge cuts this row to 10 px above its letters, so the " +
                    "check compares the paper with itself: 1.01:1 (run 51168328187). The list scrolls, and the rows " +
                    "above it, drawn the same, pass.",
                onlyAtLargestText = true
            ),
            FalseAlarm(
                TextContrastCheck::class,
                "QQ Music",
                "On slide 2 the list's edge cuts this row to 2 px above its letters, so the check compares the " +
                    "paper with itself: 1.03:1 (run 52410286764). The list scrolls, and the rows above it, drawn " +
                    "the same, pass."
            )
        )
}

class FalseAlarm(
    val check: KClass<out AccessibilityHierarchyCheck>,
    val element: String,
    val why: String,
    val onlyAtLargestText: Boolean = false
) {
    fun matches(result: AccessibilityViewCheckResult): Boolean =
        result.accessibilityHierarchyCheck == check.java && result.element?.name == element &&
            (largestText || !onlyAtLargestText)
}

fun AndroidComposeTestRule<*, out ComponentActivity>.checkAccessibility(screen: String) {
    check(Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        "accessibility checks need Android 14 or newer"
    }
    val faults = mutableListOf<AccessibilityViewCheckResult>()
    val validator = AccessibilityValidator()
        .setRunChecksFromRootView(true)
        // The framework's own exception describes a fault by its view class alone.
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
        // Left enabled, Compose would check before every tap too.
        disableAccessibilityChecks()
    }
    if (faults.isEmpty()) return
    throw AssertionError(
        faults.joinToString("\n", "$screen fails ${faults.size} accessibility check(s):\n") {
            "${it.accessibilityHierarchyCheck.simpleName} on ${it.element.described}: ${it.getMessage(Locale.ENGLISH)}"
        }
    )
}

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
