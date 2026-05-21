// swift-tools-version: 6.2
import PackageDescription

let package = Package(
  name: "EspressoFoundationBridge",
  platforms: [
    .macOS(.v26),
  ],
  products: [
    .executable(name: "EspressoFoundationBridge", targets: ["EspressoFoundationBridge"]),
  ],
  targets: [
    .executableTarget(
      name: "EspressoFoundationBridge",
      path: "Sources"
    ),
  ]
)
