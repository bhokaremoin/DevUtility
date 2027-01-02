import XCTest

enum AppLauncher {
  static let launchTimeout: TimeInterval = 20

  /// A clean app: no history, snippets, tasks or custom shortcuts, and no first-launch Settings window.
  /// `now` is the local time Todo's clock starts at, e.g. `2027-01-05T11:20:00`.
  static func launchFresh(now: String? = nil, extraArguments: [String] = []) -> XCUIApplication {
    let arguments = ["--e2e-reset", "--e2e-skip-onboarding"] + clockArguments(now) + extraArguments
    return launch(XCUIApplication(), arguments: arguments)
  }

  static func relaunchKeepingData(_ app: XCUIApplication, now: String? = nil) -> XCUIApplication {
    app.terminate()
    return launch(app, arguments: ["--e2e-skip-onboarding"] + clockArguments(now))
  }

  private static func clockArguments(_ now: String?) -> [String] {
    now.map { ["--e2e-now=\($0)"] } ?? []
  }

  /// For specs about launch itself, such as the first-launch Settings window.
  static func launch(_ app: XCUIApplication, arguments: [String]) -> XCUIApplication {
    refuseToDriveANonE2EBuild()
    Pasteboard.clear()
    app.launchArguments = arguments
    app.launch()
    waitUntilReady(app)
    return app
  }

  // Built in any other configuration, the app under test is the Debug app, which shares its bundle
  // ID and data with the installed DevUtility and ignores --e2e-reset. The suite would then clear
  // the developer's real clipboard history, snippets and shortcut. XCTest cannot stop a whole run
  // from a test, so crash before anything is launched.
  private static func refuseToDriveANonE2EBuild() {
    #if !E2E_BUILD
    fatalError("DevUtilityE2ETests must run against the E2E build configuration (-configuration E2E or npm run test:e2e)")
    #endif
  }

  // No panel opens at launch, so the app is ready once every tool's menu-bar icon is there.
  private static func waitUntilReady(_ app: XCUIApplication) {
    let menuBar = MenuBar(app: app)
    for toolId in ["clipboard", "snippets", "todo"] {
      XCTAssertTrue(
        menuBar.icon(for: toolId).waitForExistence(timeout: launchTimeout),
        "the \(toolId) menu-bar icon did not appear"
      )
    }
  }
}
