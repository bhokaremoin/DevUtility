import XCTest

final class DevUtilityKeyTests: XCTestCase {
  private var app: XCUIApplication!
  private var hint: DevUtilityKeyHint!
  private var clipboard: ClipboardPanel!
  private var snippets: SnippetsPanel!

  override func setUp() {
    continueAfterFailure = false
    Keyboard.requirePermissionToPostEvents()
    app = AppLauncher.launchFresh()
    hint = DevUtilityKeyHint(app: app)
    clipboard = ClipboardPanel(app: app)
    snippets = SnippetsPanel(app: app)
  }

  override func tearDown() {
    app.terminate()
  }

  // MARK: - Choosing

  func test_oneOpensAndClosesOnlyClipboardWithCommandHeldThroughout() {
    OtherApp.bringToFront()
    hint.choose("1", holding: .maskCommand)
    clipboard.waitUntilVisible()
    XCTAssertFalse(snippets.isVisible, "1 opened Snippets")
    hint.choose("1", holding: .maskCommand)
    clipboard.waitUntilHidden()
  }

  func test_twoOpensAndClosesOnlySnippetsWithCommandReleased() {
    OtherApp.bringToFront()
    hint.choose("2")
    snippets.waitUntilVisible()
    XCTAssertFalse(clipboard.isVisible, "2 opened Clipboard")
    hint.choose("2")
    snippets.waitUntilHidden()
  }

  func test_threeOpensAndClosesOnlyTodo() {
    let todo = TodoPanel(app: app)
    OtherApp.bringToFront()
    hint.choose("3")
    todo.waitUntilVisible()
    XCTAssertFalse(clipboard.isVisible, "3 opened Clipboard")
    XCTAssertFalse(snippets.isVisible, "3 opened Snippets")
    hint.choose("3")
    todo.waitUntilHidden()
  }

  func test_commaOpensSettings() {
    OtherApp.bringToFront()
    hint.choose(",")
    SettingsWindow(app: app).waitUntilShown()
  }

  func test_nOpensSnippetsWithTheAddDialog() {
    OtherApp.bringToFront()
    hint.choose("n")
    snippets.waitUntilVisible()
    Wait.until("the add dialog is open") { self.snippets.isAddDialogOpen }
  }

  func test_typingAfterNGoesIntoTheNewSnippetsTitle() {
    OtherApp.bringToFront()
    hint.choose("n")
    snippets.waitUntilAddDialogTitleIsFocused()
    Keyboard.type("nginx")
    Wait.until("the title has the typed text") { self.snippets.addDialogTitle == "nginx" }
    XCTAssertEqual(snippets.searchText, "", "the title was typed into search")
  }

  func test_nFocusesTheTitleAgainWhenTheAddDialogWasLeftOpen() {
    snippets.open()
    _ = snippets.openAddDialog()
    hint.choose("2")
    snippets.waitUntilHidden()
    hint.choose("n")
    snippets.waitUntilVisible()
    snippets.waitUntilAddDialogTitleIsFocused()
  }

  func test_slashOpensTheShortcutsOfTheToolInFront() {
    snippets.open()
    hint.choose("/")
    Wait.until("the shortcuts sheet is open") { self.snippets.shortcutsHelpSheet.exists }
    XCTAssertFalse(clipboard.isVisible, "/ opened Clipboard")
  }

  func test_slashOpensClipboardWithItsShortcutsWhenNoToolIsInFront() {
    OtherApp.bringToFront()
    hint.choose("/")
    clipboard.waitUntilVisible()
    Wait.until("the shortcuts sheet is open") { self.clipboard.shortcutsHelpSheet.exists }
  }

  // MARK: - The hint

  func test_theHintListsEveryChoiceAndLeavesTheOtherAppInFront() {
    OtherApp.bringToFront()
    hint.pressDevUtilityKey()
    XCTAssertEqual(hint.choices, ["1 Clipboard", "2 Snippets", "3 Todo", "N New snippet", ", Settings", "/ Shortcuts"])
    XCTAssertTrue(OtherApp.isFrontmost, "the hint took the front from the other app")
  }

  func test_theHintGoesAwayOnceAChoiceIsMade() {
    hint.choose("1")
    clipboard.waitUntilVisible()
    hint.waitUntilHidden()
  }

  // MARK: - Cancelling

  func test_escapeCancelsAndDoesNothingElse() {
    clipboard.open()
    hint.choose("\u{1B}")
    hint.waitUntilHidden()
    XCTAssertTrue(clipboard.staysVisible(for: 1), "Esc also closed Clipboard")
  }

  func test_afterTheTimeoutKeysAreTypedNormallyAgain() {
    snippets.open()
    Wait.until("search is focused") { self.snippets.isSearchFocused }
    hint.pressDevUtilityKey()
    hint.waitUntilHidden()
    Keyboard.type("12n")
    snippets.waitForSearchText("12n")
  }

  func test_aChosenKeyIsNotTypedIntoTheFocusedField() {
    snippets.open()
    Wait.until("search is focused") { self.snippets.isSearchFocused }
    hint.choose("1")
    clipboard.waitUntilVisible()
    XCTAssertEqual(snippets.searchText, "")
  }

  // MARK: - Settings

  func test_aRecordedDevUtilityKeyWorksAndTheOldOneStops() {
    let settings = clipboard.open().openSettings()
    settings.recordShortcut(for: "devUtilityKey", "k", modifiers: [.control, .option], shownAs: "⌃⌥K")

    OtherApp.bringToFront()
    Keyboard.press("'", modifiers: .maskCommand)
    Keyboard.releaseCommand()
    XCTAssertTrue(hint.staysHidden(for: 1), "⌘' still showed the hint")
    Keyboard.press("k", modifiers: [.maskControl, .maskAlternate])
    Wait.untilBriefly("the hint is shown") { self.hint.isShown }
    Keyboard.press("2")
    snippets.waitUntilVisible()
  }

  func test_givingAToolTheDevUtilityKeyRemovesItThereAndSaysSo() {
    let settings = clipboard.open().openSettings()
    settings.recordShortcut(for: "clipboard", "'", modifiers: .command, shownAs: "⌘'")
    Wait.until("the DevUtility key is not set") { settings.currentShortcutText(for: "devUtilityKey") == "Not set" }
    XCTAssertEqual(settings.conflictNote(for: "clipboard").displayedText, "Removed this shortcut from DevUtility key.")
  }
}
