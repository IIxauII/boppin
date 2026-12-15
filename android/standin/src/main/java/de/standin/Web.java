package de.standin;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebView;

public class Web extends Activity {
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        WebView web = new WebView(this);
        String link = getIntent().getStringExtra("link").replace("&", "&amp;");
        web.loadDataWithBaseURL("https://page.example.com/", "<meta name=viewport content='width=device-width'><body style='padding:160px 16px;font:16px sans-serif'><p><a href='" + link + "'>" + link + "</a></p>", "text/html", "utf-8", null);
        setContentView(web);
    }
}
