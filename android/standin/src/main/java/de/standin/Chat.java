package de.standin;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Bundle;
import android.text.SpannableString;
import android.text.method.LinkMovementMethod;
import android.text.style.URLSpan;
import android.util.Log;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** A message with a link in it, as Android's own text view opens one, and two buttons that open it in a browser tab. */
public class Chat extends Activity {
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        String link = getIntent().getStringExtra("link");
        LinearLayout rows = new LinearLayout(this);
        rows.setOrientation(LinearLayout.VERTICAL);
        rows.setFitsSystemWindows(true);
        rows.setPadding(48, 48, 48, 48);
        rows.setBackgroundColor(0xFFF4F0E6);

        TextView heading = new TextView(this);
        heading.setText("A friend wrote");
        heading.setPadding(0, 40, 0, 24);
        rows.addView(heading);
        SpannableString text = new SpannableString(link);
        text.setSpan(new URLSpan(link), 0, link.length(), 0);
        TextView bubble = new TextView(this);
        bubble.setText(text);
        bubble.setTextSize(17);
        bubble.setPadding(0, 24, 0, 24);
        bubble.setMovementMethod(LinkMovementMethod.getInstance());
        rows.addView(bubble);

        rows.addView(button("Tab in the browser", () -> tab(link, true)));
        rows.addView(button("Tab with no browser named", () -> tab(link, false)));
        setContentView(rows);
    }

    private Button button(String name, Runnable does) {
        Button button = new Button(this);
        button.setAllCaps(false);
        button.setText(name);
        button.setOnClickListener(v -> does.run());
        return button;
    }

    /** What a chat app does that opens links in a Custom Tab. */
    private void tab(String link, boolean inTheBrowser) {
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(link));
        Bundle extras = new Bundle();
        extras.putBinder("android.support.customtabs.extra.SESSION", null);
        open.putExtras(extras);
        if (inTheBrowser) {
            ResolveInfo browser = getPackageManager().resolveActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://an-ordinary-page.invalid")).addCategory(Intent.CATEGORY_BROWSABLE), 0);
            // With two browsers and none chosen, Android 8 to 11 answer with their own chooser.
            String name = browser == null ? "android" : browser.activityInfo.packageName;
            open.setPackage(name.equals("android") ? "com.android.chrome" : name);
        }
        Log.i("Links389", "CHAT opens a tab, package " + open.getPackage());
        startActivity(open);
    }
}
