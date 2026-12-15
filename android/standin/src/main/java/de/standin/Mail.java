package de.standin;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import java.io.FileOutputStream;
import java.io.OutputStream;

/** A mail saved as a file, for a mail app with no account to open. */
public class Mail extends ContentProvider {
    private static final String MAIL = "From: A friend <friend@example.com>\r\nTo: you@example.com\r\nSubject: Listen to this\r\nDate: Tue, 15 Dec 2026 07:00:00 +0000\r\nMIME-Version: 1.0\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<p><a href='https://music.example.com/track/1'>https://music.example.com/track/1</a></p><p>An ordinary mail.</p>\r\n";

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) {
        try {
            java.io.File file = new java.io.File(getContext().getCacheDir(), "song.eml");
            try (OutputStream out = new FileOutputStream(file)) {
                out.write(MAIL.getBytes("UTF-8"));
            }
            return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
        } catch (Exception wrong) {
            throw new RuntimeException(wrong);
        }
    }

    @Override public Cursor query(Uri uri, String[] columns, String where, String[] with, String order) {
        MatrixCursor rows = new MatrixCursor(new String[] {"_display_name", "_size"});
        rows.addRow(new Object[] {"song.eml", MAIL.length()});
        return rows;
    }

    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri uri) { return "message/rfc822"; }
    @Override public Uri insert(Uri uri, ContentValues values) { return null; }
    @Override public int delete(Uri uri, String where, String[] with) { return 0; }
    @Override public int update(Uri uri, ContentValues values, String where, String[] with) { return 0; }
}
