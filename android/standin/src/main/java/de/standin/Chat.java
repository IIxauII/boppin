package de.standin;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** A chat with a song link in a message: opened as a link, or in the app's own Custom Tab. */
public class Chat extends Noted {
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Uri link = Uri.parse(getIntent().getStringExtra("link"));
        LinearLayout rows = new LinearLayout(this);
        rows.setOrientation(LinearLayout.VERTICAL);
        rows.setFitsSystemWindows(true);
        rows.setPadding(48, 160, 48, 48);
        rows.setBackgroundColor(0xFFF4F0E6);
        TextView message = new TextView(this);
        message.setText("Listen to this: " + link.getScheme() + "://" + link.getAuthority() + link.getPath());
        message.setTextSize(17);
        message.setTextColor(0xFF111111);
        rows.addView(message);
        button(rows, "Open link", () -> new Intent(Intent.ACTION_VIEW, link).addCategory(Intent.CATEGORY_BROWSABLE));
        button(rows, "Open in a tab of this chat", () -> {
            Bundle session = new Bundle();
            session.putBinder("android.support.customtabs.extra.SESSION", null);
            return new Intent(Intent.ACTION_VIEW, link).putExtras(session);
        });
        setContentView(rows);
    }

    private interface Makes { Intent intent(); }

    private void button(LinearLayout rows, String text, Makes makes) {
        Button button = new Button(this);
        button.setText(text);
        button.setAllCaps(false);
        button.setOnClickListener(v -> {
            note("opens the link: " + text);
            startActivity(makes.intent());
        });
        rows.addView(button);
    }
}
