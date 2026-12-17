// Written by `mise run //libs/bop:addresses` from libs/bop/src/boppin-link-addresses.ts: a change goes there.
package de.boppin

/** What a boppin link address is made of (`../libs/bop/cases/boppin-link-addresses.json`). */
object BoppinLinkAddresses {
    const val HOST = "boppin.de"

    /** A bop page is at `/s/<share ID>`. */
    const val BOP_PAGE_FOLDER = "s"
    const val SHARE_ID_LENGTH = 8

    /** The query items that give a bop page's address its meaning in the browser, once one of an item's values isn't empty. */
    val BROWSER_MEANING: Set<String> = setOf("music-app", "made", "show")
}
