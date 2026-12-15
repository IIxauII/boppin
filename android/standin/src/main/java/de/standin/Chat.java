package de.standin;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.os.Bundle;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

public class Chat extends Noted {
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        String link = getIntent().getStringExtra("link");
        LinearLayout rows = new LinearLayout(this);
        rows.setOrientation(LinearLayout.VERTICAL);
        rows.setFitsSystemWindows(true);
        rows.setPadding(48, 48, 48, 48);
        rows.setBackgroundColor(0xFFF4F0E6);

        rows.addView(heading("A message as it comes"));
        TextView plain = new TextView(this);
        bubble(rows, plain, link, "plain");
        rows.addView(heading("A message whose text can be selected"));
        TextView selectable = new TextView(this);
        selectable.setTextIsSelectable(true);
        bubble(rows, selectable, link, "selectable");
        rows.addView(heading("A text field"));
        bubble(rows, new EditText(this), link, "field");

        Button copy = new Button(this);
        copy.setText("Copy link");
        copy.setOnClickListener(v -> {
            getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("link", link));
            note("copied " + link);
        });
        rows.addView(copy);
        Button share = new Button(this);
        share.setText("Share link");
        share.setOnClickListener(v -> {
            Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, link);
            startActivity(Intent.createChooser(send, null));
        });
        rows.addView(share);
        setContentView(rows);
    }

    private TextView heading(String text) {
        TextView heading = new TextView(this);
        heading.setText(text);
        heading.setTextSize(13);
        heading.setPadding(0, 40, 0, 8);
        return heading;
    }

    private void bubble(LinearLayout rows, TextView view, String text, String name) {
        view.setText(text);
        view.setTextSize(16);
        view.setTextColor(0xFF111111);
        // Android leaves the apps that take selected text out of the menu of a view with no ID.
        view.setId(TextView.generateViewId());
        LinearLayout.LayoutParams size = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        rows.addView(view, size);
    }
}
