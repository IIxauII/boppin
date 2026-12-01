// PROTOTYPE for #17: names the pieces, not a working build. No wrapper yet.
pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }
dependencyResolutionManagement { repositories { google(); mavenCentral() } }
rootProject.name = "boppin"
include(":app")
