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
import android.os.Parcel
import android.os.Parcelable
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

internal fun linksOnEveryLinkHost(): List<String> =
    everyLinkHost.map { "https://${it.replace("*", "an-artist")}/track/1" }

/** Android lists every address boppin declares, added or not. */
internal fun openByDefault(
    added: Set<String>,
    vararg otherApps: LinkStates,
    linkHandlingAllowed: Boolean = true
): OpenByDefault {
    val states = everyLinkHost.associateWith { if (it in added) DOMAIN_STATE_SELECTED else DOMAIN_STATE_NONE }
    return OpenByDefault(LinkStates(states, linkHandlingAllowed)) { otherApps.toList() }
}

private class UnloadableParcelable : Parcelable {
    override fun describeContents(): Int = 0

    override fun writeToParcel(dest: Parcel, flags: Int) = Unit

    companion object {
        @JvmField
        val CREATOR: Parcelable.Creator<UnloadableParcelable> =
            object : Parcelable.Creator<UnloadableParcelable> {
                override fun createFromParcel(source: Parcel): UnloadableParcelable = UnloadableParcelable()

                override fun newArray(size: Int): Array<UnloadableParcelable?> = arrayOfNulls(size)
            }
    }
}

private val emptyClassLoader =
    object : ClassLoader(null) {
        override fun loadClass(name: String, resolve: Boolean): Class<*> = throw ClassNotFoundException(name)
    }

internal fun poisonedIntent(action: String, key: String): Intent {
    val original = Intent(action).putExtra(key, UnloadableParcelable())
    val parcel = Parcel.obtain()
    return try {
        original.writeToParcel(parcel, 0)
        parcel.setDataPosition(0)
        Intent.CREATOR.createFromParcel(parcel).apply { setExtrasClassLoader(emptyClassLoader) }
    } finally {
        parcel.recycle()
    }
}
