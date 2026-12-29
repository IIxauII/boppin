package de.boppin

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.content.pm.verify.domain.DomainVerificationManager
import android.content.pm.verify.domain.DomainVerificationUserState.DOMAIN_STATE_NONE
import android.content.pm.verify.domain.DomainVerificationUserState.DOMAIN_STATE_VERIFIED
import android.provider.Settings
import androidx.core.net.toUri

/** Stands for Android's `DomainVerificationUserState`, which no unit test can make. */
class LinkStates(val byHost: Map<String, Int>, val linkHandlingAllowed: Boolean) {
    fun hosts(inState: (Int) -> Boolean): Set<String> =
        if (linkHandlingAllowed) byHost.filterValues(inState).keys else emptySet()
}

/** The music apps' addresses under boppin's "Open by default" in Android's settings. */
class OpenByDefault(boppin: LinkStates, otherApps: () -> List<LinkStates>) {
    val linkHandlingAllowed: Boolean = boppin.linkHandlingAllowed

    val added: Set<String> = boppin.hosts { it != DOMAIN_STATE_NONE }.intersect(everyLinkHost)

    /** Android greys an address out only while another app is verified for it: one a person picked can be moved. */
    val someMissing: Boolean by lazy {
        val missing = everyLinkHost - added
        if (missing.isEmpty()) return@lazy false
        val taken = otherApps().flatMap { app -> app.hosts { it == DOMAIN_STATE_VERIFIED } }
        missing.any { host -> taken.none { it.owns(host) } }
    }

    companion object {
        // The apps it misses open no web links: `<queries>` in the manifest shows boppin each one that does.
        @SuppressLint("QueryPermissionsNeeded")
        fun read(context: Context): OpenByDefault {
            val packages = context.packageManager
            val links = context.getSystemService(DomainVerificationManager::class.java)
            return OpenByDefault(links.statesOf(context.packageName) ?: LinkStates(emptyMap(), true)) {
                packages.getInstalledApplications(0)
                    .filter { it.packageName != context.packageName && it.opensLinks }
                    .mapNotNull { links.statesOf(it.packageName) }
            }
        }

        /** As `DomainVerificationService` decides it: `*.deezer.com` owns `deezer.com` as well. */
        private fun String.owns(host: String): Boolean = if (startsWith("*.")) {
            val root = drop(2)
            host == root || host.endsWith(".$root")
        } else {
            host == this
        }

        /** An app switched off in Android's settings stays verified, but its addresses can be ticked. */
        private val ApplicationInfo.opensLinks: Boolean
            get() = enabled && flags and ApplicationInfo.FLAG_SUSPENDED == 0

        private fun DomainVerificationManager?.statesOf(packageName: String): LinkStates? = try {
            this?.getDomainVerificationUserState(packageName)?.let {
                LinkStates(it.hostToStateMap, it.isLinkHandlingAllowed)
            }
        } catch (_: PackageManager.NameNotFoundException) {
            null
        }

        fun openAndroidsPage(context: Context) {
            val boppin = "package:${context.packageName}".toUri()
            val opened = startSettings(context, Intent(Settings.ACTION_APP_OPEN_BY_DEFAULT_SETTINGS, boppin))
            if (!opened) {
                // Android's docs say a phone may lack that page; App info has a row that leads to the same place.
                startSettings(context, Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, boppin))
            }
        }

        private fun startSettings(context: Context, intent: Intent): Boolean = try {
            context.startActivity(intent)
            true
        } catch (_: ActivityNotFoundException) {
            false
        } catch (_: SecurityException) {
            false
        }
    }
}
