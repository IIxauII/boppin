package de.boppin

import android.net.Uri
import java.io.FileInputStream
import java.io.FileNotFoundException
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.runBlocking
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment

/** The cover a share sheet shows in its header, fetched within the wait and served from the boppin app's own address. */
@RunWith(RobolectricTestRunner::class)
class SharedCoverTest {
    private val app = RuntimeEnvironment.getApplication()
    private val server = MockWebServer()
    private val bop by lazy { Answers.bop("bop/answers/saved/v1/bops/new-song.json") }
    private val picture = "not really a jpeg"

    @Before
    fun start() = server.start()

    @After
    fun stop() = server.close()

    private fun cover(response: MockResponse): Uri? {
        server.enqueue(response)
        return runBlocking { SharedCover(app).of(bop.copy(cover = server.url("/cover").toString())) }
    }

    private fun image(type: String = "image/jpeg") =
        MockResponse.Builder().code(200).addHeader("Content-Type", type).body(picture)

    @Test
    fun aCoverThatComesInTimeIsServedFromTheBoppinAppsOwnAddress() {
        val address = checkNotNull(cover(image().build()))
        assertEquals("content://${app.packageName}.covers/Ab3dE9xZ.jpg", address.toString())
        val provider = Robolectric.setupContentProvider(CoverProvider::class.java, "${app.packageName}.covers")
        assertEquals("image/jpeg", provider.getType(address))
        val read = provider.openFile(address, "r").use { FileInputStream(it.fileDescriptor).readBytes() }
        assertArrayEquals(picture.toByteArray(), read)
    }

    @Test
    fun aCoverThatIsLateIsLeftOut() {
        assertNull(cover(image().headersDelay(2, TimeUnit.SECONDS).build()))
    }

    @Test
    fun aPageThatIsNoPictureIsLeftOut() {
        assertNull(cover(image(type = "text/html").build()))
        assertNull(cover(MockResponse.Builder().code(404).addHeader("Content-Type", "image/jpeg").build()))
    }

    @Test
    fun aBopWithNoCoverHasNone() {
        assertNull(runBlocking { SharedCover(app).of(bop.copy(cover = null)) })
    }

    /** Nothing else of the boppin app's files is reachable through the covers' address. */
    @Test(expected = FileNotFoundException::class)
    fun theProviderServesNoOtherFile() {
        val provider = Robolectric.setupContentProvider(CoverProvider::class.java, "${app.packageName}.covers")
        provider.openFile(Uri.parse("content://${app.packageName}.covers/..%2Fshared_prefs%2Ffirst-open.xml"), "r")
    }
}
