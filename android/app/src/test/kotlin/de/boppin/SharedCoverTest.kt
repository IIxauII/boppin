package de.boppin

import android.net.Uri
import java.io.File
import java.io.FileInputStream
import java.io.FileNotFoundException
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.runBlocking
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import okhttp3.OkHttpClient
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment

@RunWith(RobolectricTestRunner::class)
class SharedCoverTest {
    private val app = RuntimeEnvironment.getApplication()
    private val server = MockWebServer()
    private val bop by lazy { Answers.bop("bop/answers/saved/v1/bops/new-song.json") }
    private val picture = "not really a jpeg"

    private val client by lazy {
        OkHttpClient.Builder()
            .addInterceptor { chain ->
                val target = server.url(chain.request().url.encodedPath)
                chain.proceed(chain.request().newBuilder().url(target).build())
            }
            .build()
    }

    @Before
    fun start() = server.start()

    @After
    fun stop() = server.close()

    private fun cover(response: MockResponse, id: String = bop.id, maxBytes: Long = SharedCover.MAX_BYTES): Uri? {
        server.enqueue(response)
        return runBlocking {
            SharedCover(app, client, maxBytes).of(bop.copy(id = id, cover = "https://i.scdn.co/cover"))
        }
    }

    private fun image(type: String = "image/jpeg", body: String = picture) =
        MockResponse.Builder().code(200).addHeader("Content-Type", type).body(body)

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
        assertNull(runBlocking { SharedCover(app, client).of(bop.copy(cover = null)) })
    }

    @Test
    fun nonHttpsCoverUrlsAreRejectedWithoutFetching() {
        val rejected = listOf(
            server.url("/cover").toString(),
            "http://i.scdn.co/cover",
            "file:///etc/passwd",
            "content://${app.packageName}.covers/Ab3dE9xZ.jpg",
            "data:image/jpeg;base64,AA=="
        )
        for (url in rejected) {
            assertNull(url, runBlocking { SharedCover(app, client).of(bop.copy(cover = url)) })
        }
        assertEquals(0, server.requestCount)
    }

    @Test
    fun aCoverLargerThanTheLimitIsLeftOutAndLeavesNoTempFiles() {
        val oversized = "x".repeat(101)
        assertNull(cover(image(body = oversized).build(), maxBytes = 100L))
        val chunked = MockResponse.Builder()
            .code(200)
            .addHeader("Content-Type", "image/jpeg")
            .chunkedBody(oversized, 32)
            .build()
        assertNull(cover(chunked, maxBytes = 100L))
        val folder = CoverProvider.folder(app)
        assertTrue(folder.listFiles().orEmpty().none { it.name.endsWith(".tmp") })
    }

    @Test
    fun aFailedFetchPreservesExistingCoversAndSuccessCleansUpOldOnesWithoutTouchingActiveTemps() {
        val folder = CoverProvider.folder(app)
        val firstUri = checkNotNull(cover(image().build(), id = "Ab3dE9xZ"))
        assertEquals("content://${app.packageName}.covers/Ab3dE9xZ.jpg", firstUri.toString())
        val first = File(folder, "Ab3dE9xZ.jpg")
        assertTrue(first.isFile)

        val missing = MockResponse.Builder().code(404).addHeader("Content-Type", "image/jpeg").build()
        assertNull(cover(missing, id = "Zz9yX8wV"))
        assertTrue("failed fetch wiped existing cover", first.isFile)

        val activeTemp = File.createTempFile("cover-", ".tmp", folder)
        val secondUri = checkNotNull(cover(image().build(), id = "Zz9yX8wV"))
        assertEquals("content://${app.packageName}.covers/Zz9yX8wV.jpg", secondUri.toString())
        assertTrue(File(folder, "Zz9yX8wV.jpg").isFile)
        assertFalse("old cover was not cleaned up", first.exists())
        assertTrue("active temp file was deleted", activeTemp.isFile)
        activeTemp.delete()
    }

    @Test(expected = FileNotFoundException::class)
    fun theProviderServesNoOtherFile() {
        val provider = Robolectric.setupContentProvider(CoverProvider::class.java, "${app.packageName}.covers")
        provider.openFile(Uri.parse("content://${app.packageName}.covers/..%2Fshared_prefs%2Ffirst-open.xml"), "r")
    }
}
