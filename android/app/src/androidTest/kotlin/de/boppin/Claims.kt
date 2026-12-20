package de.boppin

/** Android's own check of `/.well-known/assetlinks.json` can't approve a debug build (#227). */
fun approveClaim(packageName: String, host: String) = shell("pm set-app-links --package $packageName 2 $host")

fun withdrawClaims(packageName: String) = shell("pm set-app-links --package $packageName 0 all")
