import CoreGraphics
import XCTest

/// The small list of choices shown between the DevUtility key (⌘') and the key that follows it.
struct DevUtilityKeyHint {
  let app: XCUIApplication

  // A floating panel, which app.windows does not list.
  private var window: XCUIElement { app.descendants(matching: .any)["devUtilityKey.hint"] }

  var isShown: Bool { window.exists }

  func waitUntilHidden(file: StaticString = #filePath, line: UInt = #line) {
    Wait.until("the DevUtility key's hint is hidden", file: file, line: line) { !self.isShown }
  }

  func staysHidden(for seconds: TimeInterval) -> Bool {
    Wait.holds(for: seconds) { !self.isShown }
  }

  /// The choices as shown, e.g. `1 Clipboard`, in display order.
  var choices: [String] {
    window.descendants(matching: .any)
      .matching(NSPredicate(format: "identifier BEGINSWITH %@", "devUtilityKey.choice."))
      .allElementsBoundByIndex
      .map(\.displayedText)
  }

  func pressDevUtilityKey(file: StaticString = #filePath, line: UInt = #line) {
    Keyboard.press("'", modifiers: .maskCommand)
    Keyboard.releaseCommand()
    Wait.untilBriefly("the DevUtility key's hint is shown", file: file, line: line) { self.isShown }
  }

  /// Presses the DevUtility key again until its hint shows, because a key pressed right after a click
  /// can arrive before the app has switched its shortcuts back on.
  func waitUntilTheDevUtilityKeyWorks(file: StaticString = #filePath, line: UInt = #line) {
    let deadline = Date().addingTimeInterval(Wait.defaultTimeout)
    while Date() < deadline {
      Keyboard.press("'", modifiers: .maskCommand)
      Keyboard.releaseCommand()
      if !staysHidden(for: 1) { return }
    }
    XCTFail("the DevUtility key did nothing for \(Wait.defaultTimeout) seconds", file: file, line: line)
  }

  func choose(_ key: Character, holding modifiers: CGEventFlags = [], file: StaticString = #filePath, line: UInt = #line) {
    pressDevUtilityKey(file: file, line: line)
    Keyboard.press(key, modifiers: modifiers)
    if modifiers.contains(.maskCommand) {
      Keyboard.releaseCommand()
    }
  }
}
