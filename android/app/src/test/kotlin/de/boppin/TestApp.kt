package de.boppin

import android.content.ComponentName
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.pm.ResolveInfo
import android.content.pm.verify.domain.DomainVerificationUserState.DOMAIN_STATE_NONE
import android.content.pm.verify.domain.DomainVerificationUserState.DOMAIN_STATE_SELECTED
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
    val activity = mainActivityOf(packageName)
    with(shadowOf(RuntimeEnvironment.getApplication().packageManager)) {
        addActivityIfNotPresent(activity)
        addIntentFilterForActivity(activity, webLinks(host))
    }
}

internal fun makeTheDefaultBrowser(packageName: String) {
    val activity = mainActivityOf(packageName)
    @Suppress("DEPRECATION")
    RuntimeEnvironment.getApplication().packageManager
        .addPreferredActivity(webLinks(host = null), IntentFilter.MATCH_CATEGORY_SCHEME, arrayOf(activity), activity)
}

private fun mainActivityOf(packageName: String) = ComponentName(packageName, "$packageName.Main")

private fun webLinks(host: String?) = IntentFilter(Intent.ACTION_VIEW).apply {
    addCategory(Intent.CATEGORY_DEFAULT)
    addCategory(Intent.CATEGORY_BROWSABLE)
    addDataScheme("https")
    if (host != null) addDataAuthority(host, null)
}

internal val everyLinkHost: Set<String> = MusicAppLinkHosts.BY_MUSIC_APP.values.flatten().toSet()

internal fun linksOnEveryLinkHost(): List<String> =
    everyLinkHost.map { "https://${it.replace("*", "an-artist")}/track/1" }

/** Android lists every address boppin declares, added or not. */
internal fun openByDefault(added: Set<String>, vararg otherApps: LinkStates): OpenByDefault {
    val states = everyLinkHost.associateWith { if (it in added) DOMAIN_STATE_SELECTED else DOMAIN_STATE_NONE }
    return OpenByDefault(LinkStates(states, linkHandlingAllowed = true)) { otherApps.toList() }
}
