package de.boppin

import android.content.ComponentName
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.pm.ResolveInfo
import android.content.res.Configuration
import android.content.res.Resources
import android.os.LocaleList
import java.util.Locale
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf

internal fun resourcesIn(language: String): Resources {
    val app = RuntimeEnvironment.getApplication()
    val configuration = Configuration(app.resources.configuration)
    configuration.setLocales(LocaleList(Locale.forLanguageTag(language)))
    return app.createConfigurationContext(configuration).resources
}

internal fun boppinInTheShareSheet(): List<ResolveInfo> {
    val app = RuntimeEnvironment.getApplication()
    val send = Intent(Intent.ACTION_SEND).setType("text/plain").setPackage(app.packageName)
    return app.packageManager.queryIntentActivities(send, PackageManager.MATCH_ALL)
}

/** With no host, a browser. */
internal fun installed(packageName: String, host: String?) {
    val activity = ComponentName(packageName, "$packageName.Main")
    val takes = IntentFilter(Intent.ACTION_VIEW)
    takes.addCategory(Intent.CATEGORY_DEFAULT)
    takes.addCategory(Intent.CATEGORY_BROWSABLE)
    takes.addDataScheme("https")
    if (host != null) takes.addDataAuthority(host, null)
    with(shadowOf(RuntimeEnvironment.getApplication().packageManager)) {
        addActivityIfNotPresent(activity)
        addIntentFilterForActivity(activity, takes)
    }
}

internal fun linksOnEveryLinkHost(): List<String> =
    MusicAppLinkHosts.BY_MUSIC_APP.values.flatten().map { "https://${it.replace("*", "an-artist")}/track/1" }
