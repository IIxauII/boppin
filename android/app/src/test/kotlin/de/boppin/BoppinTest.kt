package de.boppin

import org.junit.Assert.assertEquals
import org.junit.Test

class BoppinTest {
    @Test
    fun theUserAgentNamesTheAndroidBoppinApp() {
        assertEquals("boppin-android", Boppin.USER_AGENT)
    }
}
