import XCTest

struct SettingsWindow {
  let app: XCUIApplication

  // Settings is a floating panel, which app.windows does not list.
  var window: XCUIElement { app.descendants(matching: .any)["settings.window"] }

  private func element(_ identifier: String) -> XCUIElement {
    window.descendants(matching: .any)[identifier]
  }

  var openWindowCount: Int { app.descendants(matching: .any).matching(identifier: "settings.window").count }

  var isShown: Bool { window.exists }

  var closeButton: XCUIElement { window.buttons[XCUIIdentifierCloseWindow] }

  /// Makes DevUtility the active app, as working in Settings does, without starting a recording.
  func clickALabel() { element("settings.shortcut.clipboard.current").click() }

  func waitUntilHidden(file: StaticString = #filePath, line: UInt = #line) {
    Wait.until("the Settings window is hidden", file: file, line: line) { !self.isShown }
  }

  func staysHidden(for seconds: TimeInterval) -> Bool {
    Wait.holds(for: seconds) { !self.isShown }
  }

  func waitUntilShown(file: StaticString = #filePath, line: UInt = #line) {
    Wait.until("the Settings window is shown", file: file, line: line) { self.isShown }
  }

  func currentShortcutText(for toolId: String) -> String {
    element("settings.shortcut.\(toolId).current").displayedText
  }

  func recorder(for toolId: String) -> XCUIElement { element("settings.shortcut.\(toolId)") }

  func recorderText(for toolId: String) -> String { recorder(for: toolId).displayedText }

  func recordShortcut(
    for toolId: String,
    _ key: String,
    modifiers: XCUIElement.KeyModifierFlags,
    shownAs expectedLabel: String,
    file: StaticString = #filePath,
    line: UInt = #line
  ) {
    let recorder = recorder(for: toolId)
    recorder.click()
    recorder.typeKey(key, modifierFlags: modifiers)
    Wait.until("the \(toolId) recorder shows \(expectedLabel)", file: file, line: line) {
      self.recorderText(for: toolId) == expectedLabel
    }
  }

  func resetButton(for toolId: String) -> XCUIElement { element("settings.shortcut.\(toolId).reset") }

  func resetShortcut(for toolId: String) { resetButton(for: toolId).click() }

  /// The recorder clears its shortcut when Delete is pressed while it is recording.
  func clearShortcut(for toolId: String) {
    let recorder = recorder(for: toolId)
    recorder.click()
    recorder.typeKey(.delete, modifierFlags: [])
  }

  func conflictNote(for toolId: String) -> XCUIElement { element("settings.shortcut.\(toolId).conflictNote") }
}
