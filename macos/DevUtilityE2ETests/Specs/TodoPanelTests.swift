import XCTest

final class TodoPanelTests: XCTestCase {
  private var app: XCUIApplication!
  private var todo: TodoPanel!

  override func setUp() {
    continueAfterFailure = false
    launch()
  }

  override func tearDown() {
    app.terminate()
  }

  private func launch(extraArguments: [String] = []) {
    app = AppLauncher.launchFresh(now: "2027-01-05T11:20:00", extraArguments: extraArguments)
    todo = TodoPanel(app: app)
  }

  // MARK: - Opening and closing

  func test_theIconOpensItReadyForTyping() {
    todo.open()
    todo.waitUntilAddFieldIsFocused()
    todo.type("Call bank")
    Wait.until("the typed text is in the add field") { self.todo.addText == "Call bank" }
  }

  func test_itsShortcutOpensAndClosesItWhileAnotherAppIsFrontmost() {
    let otherApp = OtherApp.bringToFront()
    otherApp.typeKey("t", modifierFlags: [.control, .option])
    todo.waitUntilVisible()
    todo.waitUntilAddFieldIsFocused()
    otherApp.typeKey("t", modifierFlags: [.control, .option])
    // Typing into the other app took the keyboard from Todo, so the first press can bring it back to front.
    if todo.staysVisible(for: 1) {
      otherApp.typeKey("t", modifierFlags: [.control, .option])
    }
    todo.waitUntilHidden()
  }

  func test_itOpensCenteredAtItsDefaultSize() {
    todo.open()
    XCTAssertEqual(todo.window.frame.size, CGSize(width: 1000, height: 680))
    XCTAssertEqual(todo.window.frame.midX, Screen.visibleFrame.midX, accuracy: 1)
  }

  func test_escapeClearsTheAddFieldThenLeavesItAndNeverClosesTodo() {
    todo.open()
    todo.typeInAddField("Call bank")
    todo.press(.escape)
    Wait.until("the add field is empty") { self.todo.addText.isEmpty }
    XCTAssertTrue(todo.isAddFieldFocused, "the first Esc already left the add field")

    todo.press(.escape)
    Wait.until("the add field is not focused") { !self.todo.isAddFieldFocused }

    todo.press(.escape)
    XCTAssertTrue(todo.staysVisible(for: 1), "Esc closed Todo")
  }

  func test_commandWClosesIt() {
    todo.open()
    todo.press("w", modifiers: .command)
    todo.waitUntilHidden()
  }

  func test_settingsInTheHeaderOpensSettings() {
    todo.open()
    todo.clickSettings()
    SettingsWindow(app: app).waitUntilShown()
  }

  // MARK: - Moving the window

  func test_draggingTheHeaderMovesTheWindow() {
    todo.open()
    let frameBefore = todo.window.frame
    drag(todo.title, by: CGVector(dx: 120, dy: 60))
    Wait.until("the window has moved") { self.todo.window.frame.minX > frameBefore.minX + 60 }
  }

  func test_draggingTheListLeavesTheWindowWhereItIs() {
    todo.open()
    todo.add("Call bank today")
    todo.waitForTitles(in: .planned, ["Call bank"])
    let frameBefore = todo.window.frame
    drag(todo.titleElement(0, in: .planned), by: CGVector(dx: 120, dy: 60))
    XCTAssertTrue(Wait.holds(for: 1) { self.todo.window.frame == frameBefore }, "the drag moved the window")
  }

  // XCUICoordinate drags without the permission that posting mouse events needs.
  private func drag(_ element: XCUIElement, by offset: CGVector) {
    let start = element.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
    start.click(forDuration: 0.2, thenDragTo: start.withOffset(offset))
  }

  // MARK: - Its shortcut next to the others

  func test_aToolThatAlreadyHasTodosKeysKeepsThemAndTodoStartsWithoutAShortcut() {
    app.terminate()
    // What Clipboard has stored after the user gave it ⌃⌥T, as the shortcut library writes it. Quoted,
    // because macOS reads an argument that begins with a brace as a property list and drops this one.
    let controlOptionT = #""{\"carbonKeyCode\":17,\"carbonModifiers\":6144}""#
    launch(extraArguments: ["-KeyboardShortcuts_toggleClipboard", controlOptionT])

    let settings = todo.open().openSettings()
    Wait.until("Clipboard has ⌃⌥T") { settings.currentShortcutText(for: "clipboard") == "⌃⌥T" }
    Wait.until("Todo has no shortcut") { settings.currentShortcutText(for: "todo") == "Not set" }
  }
}
