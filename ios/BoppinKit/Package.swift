// swift-tools-version: 6.2
import PackageDescription

let package = Package(
    name: "BoppinKit",
    platforms: [.iOS(.v26), .macOS(.v26)],
    products: [.library(name: "BoppinKit", targets: ["BoppinKit"])],
    targets: [
        .target(name: "BoppinKit"),
        // The saved answers sit outside the package, so the tests reach them by path, not as resources.
        .testTarget(name: "BoppinKitTests", dependencies: ["BoppinKit"]),
    ],
    swiftLanguageModes: [.v6]
)
