package de.boppin

import android.app.Activity
import android.content.Intent
import android.content.pm.verify.domain.DomainVerificationManager
import android.content.pm.verify.domain.DomainVerificationUserState
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.Log
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

// PROTOTYPE for #389, never merged: boppin catching a music app's web link, and the way to Android's own screen where a
// person lets it. Driven over adb by tools/prototype-389/drive.py.

private fun note(text: String) {
    Log.i("Links389", text)
}

/** The see-through screen a caught link opens. The link says what to do with it: do=, after w= ms. */
class CaughtLink389 : Activity() {
    private val main = Handler(Looper.getMainLooper())

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val link = intent.data ?: return finish()
        note("CAUGHT $link, referrer $referrer, task $taskId, root $isTaskRoot")
        if (link.path.orEmpty().startsWith("/back")) {
            note("CAME BACK $link")
            main.postDelayed({ finish() }, 1_000)
            return
        }
        val hierarchical = link.isHierarchical
        val what = (if (hierarchical) link.getQueryParameter("do") else null) ?: "saved"
        val wait = (if (hierarchical) link.getQueryParameter("w") else null)?.toLong() ?: 3_000
        main.postDelayed({
            note("OPENS $what")
            note("OPEN CALL ${runCatching { open(what) }.exceptionOrNull() ?: "went through"}")
            finish()
        }, wait)
    }

    private fun open(what: String) {
        // The address boppin itself may open: the Saved music app's own, here one boppin takes too.
        val own = LinkOut.intent("https://music.example.com/back/$what").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        when (what) {
            "saved" -> check(LinkOut.open(this, "https://saved.example.com/track/389", ownTask = true))
            "plain" -> startActivity(own)
            "nonbrowser" -> startActivity(own.addFlags(Intent.FLAG_ACTIVITY_REQUIRE_NON_BROWSER))
            "browser" -> {
                val browser = packageManager.resolveActivity(LinkOut.intent("https://an-ordinary-page.invalid"), 0)
                note("the browser is ${browser?.activityInfo?.packageName}")
                startActivity(own.setPackage(browser!!.activityInfo.packageName))
            }
            "selector" -> {
                // Any browser, as Android picks or asks: what a Custom Tab library calls a browser.
                own.selector = Intent(Intent.ACTION_VIEW, Uri.fromParts("https", "", null)).addCategory(Intent.CATEGORY_BROWSABLE)
                startActivity(own)
            }
            "package" -> startActivity(own.setPackage("de.music"))
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        main.removeCallbacksAndMessages(null)
    }
}

/** Stands for a screen of boppin's that explains the trip to Android's settings, and says which addresses boppin has. */
class Setup389 : Activity() {
    private lateinit var state: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        state = TextView(this).apply { textSize = 15f; setPadding(0, 40, 0, 40) }
        val rows = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; fitsSystemWindows = true; setPadding(48, 160, 48, 48) }
        rows.addView(TextView(this).apply { text = "A throwaway screen of boppin's"; textSize = 20f })
        rows.addView(state)
        rows.addView(Button(this).apply {
            isAllCaps = false
            text = "Open Android's settings"
            setOnClickListener {
                val action = if (Build.VERSION.SDK_INT >= 31) Settings.ACTION_APP_OPEN_BY_DEFAULT_SETTINGS else Settings.ACTION_APPLICATION_DETAILS_SETTINGS
                note("SETTINGS ${runCatching { startActivity(Intent(action, Uri.parse("package:$packageName"))) }.exceptionOrNull() ?: "opened"}")
            }
        })
        setContentView(rows)
    }

    override fun onResume() {
        super.onResume()
        if (Build.VERSION.SDK_INT < 31) return
        val said = getSystemService(DomainVerificationManager::class.java).getDomainVerificationUserState(packageName)
        val hosts = said?.hostToStateMap.orEmpty().map { (host, is_) ->
            "$host: " + when (is_) {
                DomainVerificationUserState.DOMAIN_STATE_SELECTED -> "added"
                DomainVerificationUserState.DOMAIN_STATE_VERIFIED -> "verified"
                else -> "not boppin's"
            }
        }
        state.text = (listOf("Opens links at all: ${said?.isLinkHandlingAllowed}") + hosts).joinToString("\n")
        note("STATE ${state.text.toString().replace('\n', ';')}")
    }
}
