package de.boppin

import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ResolveInfo
import android.content.res.Configuration
import android.content.res.Resources
import android.os.LocaleList
import java.util.Locale
import org.robolectric.RuntimeEnvironment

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
