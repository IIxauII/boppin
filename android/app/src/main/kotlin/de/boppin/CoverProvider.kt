package de.boppin

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import java.io.File
import java.io.FileNotFoundException

/**
 * Serves the cover [SharedCover] saved, read-only, to the share sheet the boppin app granted it to
 * (`app/src/main/AndroidManifest.xml`): nothing else of the boppin app's files is reachable through it.
 */
class CoverProvider : ContentProvider() {
    override fun onCreate(): Boolean = true

    override fun getType(uri: Uri): String? = file(uri)?.let { EXTENSIONS[it.extension] }

    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor {
        val file = file(uri) ?: throw FileNotFoundException(uri.toString())
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
    }

    override fun query(
        uri: Uri,
        projection: Array<out String>?,
        selection: String?,
        selectionArgs: Array<out String>?,
        sortOrder: String?
    ): Cursor? {
        val file = file(uri) ?: return null
        val columns = projection ?: arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)
        val row =
            columns.map { column ->
                when (column) {
                    OpenableColumns.DISPLAY_NAME -> file.name
                    OpenableColumns.SIZE -> file.length()
                    else -> null
                }
            }
        return MatrixCursor(columns, 1).apply { addRow(row) }
    }

    override fun insert(uri: Uri, values: ContentValues?): Uri? = null

    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = 0

    override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?): Int =
        0

    /** Only a file of the covers' folder, by a name [SharedCover] could have given it. */
    private fun file(uri: Uri): File? {
        val context = context ?: return null
        val name = uri.pathSegments.singleOrNull() ?: return null
        if (!NAME.matches(name)) return null
        return File(folder(context), name).takeIf { it.isFile }
    }

    companion object {
        /** The picture types a cover is passed on in, by the extension it is saved with. */
        val EXTENSIONS = mapOf("jpg" to "image/jpeg", "png" to "image/png", "webp" to "image/webp")

        private val NAME = Regex("""[A-Za-z0-9]*\.(${EXTENSIONS.keys.joinToString("|")})""")

        fun folder(context: Context): File = File(context.cacheDir, "shared-covers").apply { mkdirs() }

        fun address(context: Context, name: String): Uri =
            Uri.Builder().scheme("content").authority("${context.packageName}.covers").appendPath(name).build()
    }
}
