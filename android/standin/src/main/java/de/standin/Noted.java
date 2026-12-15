package de.standin;

import android.app.Activity;
import android.os.Bundle;
import android.util.Log;

/** Says in the log what becomes of its screen. */
abstract class Noted extends Activity {
    void note(String text) {
        Log.i("WaysIn390", getClass().getSimpleName().toUpperCase() + " " + text);
    }

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        note("created, task " + getTaskId() + ", root " + isTaskRoot());
    }

    @Override protected void onResume() { super.onResume(); note("resumed"); }
    @Override protected void onPause() { super.onPause(); note("paused"); }
    @Override protected void onStop() { super.onStop(); note("stopped"); }
    @Override protected void onDestroy() { super.onDestroy(); note("destroyed"); }
    @Override public void onWindowFocusChanged(boolean has) { super.onWindowFocusChanged(has); note("focus " + has); }
}
