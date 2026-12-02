// swift-tools-version: 6.2
import PackageDescription

let package = Package(
    name: "BoppinKit",
    defaultLocalization: "en",
    // macOS too, so the iOS Build workflow runs the tests on the runner itself, with no simulator.
    platforms: [.iOS(.v26), .macOS(.v26)],
    products: [.library(name: "BoppinKit", targets: ["BoppinKit"])],
    targets: [
        .target(name: "BoppinKit", resources: [.process("Localizable.xcstrings")]),
        .testTarget(name: "BoppinKitTests", dependencies: ["BoppinKit"]),
    ],
    swiftLanguageModes: [.v6]
)
