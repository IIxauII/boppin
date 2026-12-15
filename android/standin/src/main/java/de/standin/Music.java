package de.standin;

import android.os.Bundle;
import android.view.Gravity;
import android.widget.TextView;

public class Music extends Noted {
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        TextView opened = new TextView(this);
        opened.setText("Stand-in music app\n\nopened " + getIntent().getDataString());
        opened.setTextSize(20);
        opened.setTextColor(0xFFFFFFFF);
        opened.setGravity(Gravity.CENTER);
        opened.setBackgroundColor(0xFF1B5E3B);
        setContentView(opened);
        note("opened " + getIntent().getDataString() + ", referrer " + getReferrer());
    }
}
