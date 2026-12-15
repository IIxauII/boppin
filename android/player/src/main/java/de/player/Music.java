package de.player;

import android.app.Activity;
import android.os.Bundle;
import android.util.Log;
import android.view.Gravity;
import android.widget.TextView;

public class Music extends Activity {
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        TextView opened = new TextView(this);
        opened.setText(getApplicationInfo().loadLabel(getPackageManager()) + "\n\nopened " + getIntent().getDataString());
        opened.setTextSize(20);
        opened.setTextColor(0xFFFFFFFF);
        opened.setGravity(Gravity.CENTER);
        opened.setBackgroundColor(getPackageName().equals("de.saved") ? 0xFF1B5E3B : 0xFF7A2E1D);
        setContentView(opened);
        Log.i("Links389", "MUSIC " + getPackageName() + " opened " + getIntent().getDataString() + ", referrer " + getReferrer());
    }
}
