package de.boppin

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * The boppin app's screens, for the Android Screens workflow to compare with the references
 * `references.txt` names. A screen added to the boppin app gets a `capture` here.
 *
 * On a PR the workflow runs every test light, and once more dark for the pictures alone: a tap does
 * in dark what it does in light, so a test with steps after its last `capture` leaves them with
 * `if (picturesOnly) return`. Each test starts the boppin app as if newly installed (`app/build.gradle.kts`).
 */
@RunWith(AndroidJUnit4::class)
class ScreensTest {
    @get:Rule
    val compose = createAndroidComposeRule<MainActivity>()

    @Test
    fun theLaunchScreen() {
        compose.onNodeWithContentDescription(Boppin.NAME).assertIsDisplayed()
        compose.capture("launch")
    }
}
