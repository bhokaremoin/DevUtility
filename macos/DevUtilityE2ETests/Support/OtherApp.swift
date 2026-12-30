import AppKit
import XCTest

enum OtherApp {
  // Calculator opens no document window or dialog, so activation is predictable on a fresh runner.
  static let bundleIdentifier = "com.apple.calculator"

  // XCUIApplication.state reports .runningForeground for any running app on macOS, active or not,
  // so the frontmost app is read from the system instead.
  static var isFrontmost: Bool {
    NSWorkspace.shared.frontmostApplication?.bundleIdentifier == bundleIdentifier
  }

  static func staysFrontmost(for seconds: TimeInterval) -> Bool {
    Wait.holds(for: seconds) { isFrontmost }
  }

  static var window: XCUIElement { XCUIApplication(bundleIdentifier: bundleIdentifier).windows.firstMatch }

  /// Finder always runs, so it can be the app in front before `bringToFront()` switches away from it.
  static func bringFinderToFront() {
    let finder = "com.apple.finder"
    XCUIApplication(bundleIdentifier: finder).activate()
    Wait.until("Finder is frontmost", timeout: 10) {
      NSWorkspace.shared.frontmostApplication?.bundleIdentifier == finder
    }
  }

  @discardableResult
  static func bringToFront() -> XCUIApplication {
    let app = XCUIApplication(bundleIdentifier: bundleIdentifier)
    app.activate()
    Wait.until("Calculator is frontmost", timeout: 10) { isFrontmost }
    return app
  }
}
