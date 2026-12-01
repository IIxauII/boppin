// PROTOTYPE for #21: just enough Android to sign a release bundle on the runner.
pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }
dependencyResolutionManagement { repositories { google(); mavenCentral() } }
rootProject.name = "boppin"
include(":app")
