import XCTest

struct TodoPanel: ToolPanelPage {
  enum Section: String {
    case overdue, planned, undated
  }

  static let toolId = "todo"
  let app: XCUIApplication

  // MARK: - Adding

  var addField: XCUIElement { element("todo.add") }

  var addText: String { (addField.value as? String) ?? "" }

  var isAddFieldFocused: Bool { (addField.value(forKey: "hasKeyboardFocus") as? Bool) == true }

  func waitUntilAddFieldIsFocused(file: StaticString = #filePath, line: UInt = #line) {
    Wait.until("the add field is focused", file: file, line: line) { self.addField.exists && self.isAddFieldFocused }
  }

  /// What the parts under the add field say, in display order.
  var partLabels: [String] { elements(matching: "todo\\.add\\.part\\.[0-9]+").map(\.label) }

  func clickPart(_ index: Int) { element("todo.add.part.\(index)").click() }

  var addMessage: XCUIElement { element("todo.add.message") }

  /// What stands under the add field when the line has no parts, such as where the last task went.
  var addHint: String { element("todo.add.hint").displayedText }

  func typeInAddField(_ text: String, file: StaticString = #filePath, line: UInt = #line) {
    addField.typeAfterFocusing(text)
    Wait.until("the add field shows \(text)", file: file, line: line) { self.addText.hasSuffix(text) }
  }

  func add(_ text: String, file: StaticString = #filePath, line: UInt = #line) {
    typeInAddField(text, file: file, line: line)
    press(.return)
    Wait.until("the add field is empty again", file: file, line: line) { self.addText.isEmpty }
  }

  // MARK: - Tasks

  func rowCount(in section: Section) -> Int {
    elements(matching: "todo\\.\(section.rawValue)\\.[0-9]+\\.title").count
  }

  /// The titles as shown, in display order.
  func titles(in section: Section) -> [String] {
    elements(matching: "todo\\.\(section.rawValue)\\.[0-9]+\\.title").map(\.displayedText)
  }

  func waitForTitles(
    in section: Section, _ expected: [String], timeout: TimeInterval = Wait.defaultTimeout,
    file: StaticString = #filePath, line: UInt = #line
  ) {
    Wait.until("\(section) lists \(expected)", timeout: timeout, file: file, line: line) {
      self.titles(in: section) == expected
    }
  }

  func details(_ index: Int, in section: Section) -> String {
    element("todo.\(section.rawValue).\(index).details").displayedText
  }

  func titleElement(_ index: Int, in section: Section) -> XCUIElement {
    element("todo.\(section.rawValue).\(index).title")
  }

  func tick(_ index: Int, in section: Section) { element("todo.\(section.rawValue).\(index).check").click() }

  func isDone(_ index: Int, in section: Section) -> Bool {
    (element("todo.\(section.rawValue).\(index).check").value as? NSNumber)?.boolValue == true
  }

  func moveAllToToday() { element("todo.moveAllToToday").click() }

  var emptyDayText: XCUIElement { element("todo.planned.empty") }

  // MARK: - Errors

  var errorMessage: XCUIElement { element("todo.error") }

  func tryAgain() { element("todo.retry").click() }

  // MARK: - Header

  func clickSettings() { element("todo.header.settings").click() }

  private func elements(matching pattern: String) -> [XCUIElement] {
    window.descendants(matching: .any)
      .matching(NSPredicate(format: "identifier MATCHES %@", pattern))
      .allElementsBoundByIndex
  }
}
