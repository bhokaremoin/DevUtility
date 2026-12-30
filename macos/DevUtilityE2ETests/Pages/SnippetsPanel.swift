import XCTest

struct SnippetsPanel: ToolPanelPage {
  static let toolId = "snippets"
  let app: XCUIApplication

  var searchField: XCUIElement { element("snippets.search") }

  var isShown: Bool { searchField.exists }

  var isSearchFocused: Bool { (searchField.value(forKey: "hasKeyboardFocus") as? Bool) == true }

  var emptyStateTitle: String { element("snippets.emptyState.title").displayedText }

  var rowCount: Int {
    window.descendants(matching: .any)
      .matching(NSPredicate(format: "identifier MATCHES %@", "snippets\\.row\\.[0-9]+"))
      .count
  }

  func rowCountStays(_ count: Int, for seconds: TimeInterval) -> Bool {
    Wait.holds(for: seconds) { self.rowCount == count }
  }

  func isRowVisible(_ index: Int) -> Bool {
    let row = element("snippets.row.\(index)")
    return row.exists && row.isHittable
  }

  func rowTitle(_ index: Int) -> String { element("snippets.row.\(index).title").displayedText }

  func selectRow(_ index: Int) { element("snippets.row.\(index)").click() }

  func isRowSelected(_ index: Int) -> Bool { element("snippets.row.\(index)").isSelected }

  func rowStaysSelected(_ index: Int, for seconds: TimeInterval) -> Bool {
    Wait.holds(for: seconds) { self.isRowSelected(index) }
  }

  func clickCopy(onRow index: Int) { element("snippets.row.\(index).copy").click() }

  var searchText: String { (searchField.value as? String) ?? "" }

  // Wait.until builds its message before waiting, so the actual text is asserted afterwards to keep it current.
  func waitForSearchText(_ expected: String, file: StaticString = #filePath, line: UInt = #line) {
    let matches = XCTNSPredicateExpectation(
      predicate: NSPredicate { _, _ in self.searchText == expected },
      object: nil
    )
    _ = XCTWaiter().wait(for: [matches], timeout: Wait.defaultTimeout)
    // The focus state tells "focus never landed" apart from "focus landed but the keys were lost".
    XCTAssertEqual(searchText, expected, "search text (search focused: \(isSearchFocused))", file: file, line: line)
  }

  func searchTextStays(_ expected: String, for seconds: TimeInterval) -> Bool {
    Wait.holds(for: seconds) { self.searchText == expected }
  }

  func search(for text: String) {
    searchField.typeAfterFocusing(text)
  }

  func openAddDialog() -> AddSnippetDialog {
    element("snippets.header.add").click()
    XCTAssertTrue(element("snippets.add.title").waitForExistence(timeout: Wait.defaultTimeout))
    return AddSnippetDialog(snippets: self)
  }

  func addSnippet(title: String, description: String, tags: String, content: String) {
    let rowCountBefore = rowCount
    let dialog = openAddDialog()
    dialog.fill(title: title, description: description, tags: tags, content: content)
    dialog.save()
    Wait.until("the new snippet is listed") { self.rowCount == rowCountBefore + 1 }
  }

  var detailEditor: XCUIElement { element("snippets.detail.editor") }

  var detailText: String { (detailEditor.value as? String) ?? "" }

  var isAddDialogOpen: Bool { element("snippets.add.title").exists }

  private var addDialogTitleField: XCUIElement { element("snippets.add.title") }

  var addDialogTitle: String { (addDialogTitleField.value as? String) ?? "" }

  func waitUntilAddDialogTitleIsFocused(file: StaticString = #filePath, line: UInt = #line) {
    Wait.until("the add dialog's title is focused", file: file, line: line) {
      self.isAddDialogOpen && (self.addDialogTitleField.value(forKey: "hasKeyboardFocus") as? Bool) == true
    }
  }

  func replaceDetailText(with text: String) {
    detailEditor.focus()
    detailEditor.typeKey("a", modifierFlags: .command)
    detailEditor.typeText(text)
  }

  func clickDetailCopy() { element("snippets.detail.copy").click() }

  func clickDetailSave() {
    let saveButton = element("snippets.detail.save")
    saveButton.click()
    // The button only shows while there are unsaved edits, so it vanishing means the save finished.
    Wait.until("the edits are saved") { !saveButton.exists }
  }

  func deleteSelected(confirm: Bool) {
    element("snippets.detail.delete").click()
    element(confirm ? "snippets.detail.confirmDelete" : "snippets.detail.cancelDelete").click()
  }

  func scrollToBottom() {
    element("snippets.row.0").scroll(byDeltaX: 0, deltaY: -2000)
  }
}

struct AddSnippetDialog {
  let snippets: SnippetsPanel

  private func element(_ identifier: String) -> XCUIElement { snippets.element(identifier) }

  func fill(title: String, description: String, tags: String, content: String) {
    if !title.isEmpty { element("snippets.add.title").typeAfterFocusing(title) }
    if !description.isEmpty { element("snippets.add.description").typeAfterFocusing(description) }
    if !tags.isEmpty { element("snippets.add.tags").typeAfterFocusing(tags) }
    if !content.isEmpty { element("snippets.add.content").typeAfterFocusing(content) }
  }

  func pressDownArrowInContent() { element("snippets.add.content").typeKey(.downArrow, modifierFlags: []) }

  var saveButton: XCUIElement { element("snippets.add.save") }

  func save() { saveButton.click() }

  func cancel() { element("snippets.add.cancel").click() }
}
