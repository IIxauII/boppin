package de.boppin

/** Android's own check of `/.well-known/assetlinks.json` can't approve a debug build (#227). */
fun approveClaim(packageName: String, host: String) = shell("pm set-app-links --package $packageName 2 $host")

fun withdrawClaims(packageName: String) = shell("pm set-app-links --package $packageName 0 all")

/** What a person does under boppin's "Open by default". */
fun addAddress(packageName: String, host: String) = pickAddress(packageName, host, added = true)

fun removeAddress(packageName: String, host: String) = pickAddress(packageName, host, added = false)

private fun pickAddress(packageName: String, host: String, added: Boolean) =
    shell("pm set-app-links-user-selection --user 0 --package $packageName $added $host")
