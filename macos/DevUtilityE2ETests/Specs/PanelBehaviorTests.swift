import XCTest

final class PanelBehaviorTests: XCTestCase {
  private var app: XCUIApplication!
  private var clipboard: ClipboardPanel!
  private var snippets: SnippetsPanel!

  override func setUp() {
    continueAfterFailure = false
    Keyboard.requirePermissionToPostEvents()
    app = AppLauncher.launchFresh()
    clipboard = ClipboardPanel(app: app)
    snippets = SnippetsPanel(app: app)
  }

  override func tearDown() {
    app.terminate()
  }

  // MARK: - One panel, icon and shortcut per tool

  func test_eachToolHasItsOwnIconAndTheOldSingleIconIsGone() {
    let menuBar = MenuBar(app: app)
    XCTAssertTrue(menuBar.icon(for: ClipboardPanel.toolId).exists)
    XCTAssertTrue(menuBar.icon(for: SnippetsPanel.toolId).exists)
    XCTAssertFalse(app.statusItems["statusItem.app"].exists, "the old single icon is still there")
  }

  func test_noPanelOpensAtLaunch() {
    XCTAssertTrue(clipboard.staysHidden(for: 2), "Clipboard opened at launch")
    XCTAssertTrue(snippets.staysHidden(for: 0.1), "Snippets opened at launch")
  }

  // Clipboard closes on any click outside it, the Snippets icon included, so Snippets opens first.
  func test_bothPanelsCanBeOpenAtOnce() {
    snippets.open()
    clipboard.open()
    XCTAssertTrue(snippets.staysVisible(for: 1), "opening Clipboard closed Snippets")
    XCTAssertTrue(clipboard.isVisible)
  }

  func test_keysReachOnlyTheKeyPanel() {
    snippets.open()
    for title in ["Second", "First"] {
      snippets.addSnippet(title: title, description: "", tags: "", content: "\(title) content")
    }
    snippets.selectRow(0)
    // Clipboard opens last, by its shortcut, so no click lands outside it and it is the key panel.
    Pasteboard.write("older")
    // Longer than the 2 s clipboard poll, so both copies are captured.
    XCTAssertTrue(clipboard.staysHidden(for: 2.5))
    Pasteboard.write("newer")
    pressShortcut("v")
    clipboard.waitUntilVisible()
    clipboard.waitForRowText(0, toEqual: "newer")
    clipboard.waitForRowText(1, toEqual: "older")
    Keyboard.press(.downArrow)
    Wait.until("the Clipboard selection moved") { self.clipboard.isRowSelected(1) }
    XCTAssertTrue(snippets.rowStaysSelected(0, for: 1), "↓ in Clipboard also moved the Snippets selection")
  }

  // MARK: - Shortcuts acting on open panels

  func test_shortcutOnAPanelThatIsOpenButBehindBringsItToFront() {
    clipboardWithTwoRows().selectRow(0)
    pressShortcut("s")
    snippets.waitUntilVisible()
    // Clipboard is open but no longer key: its shortcut brings it to front instead of closing it.
    pressShortcut("v")
    XCTAssertTrue(clipboard.staysVisible(for: 1), "the shortcut closed Clipboard while Snippets was in front")
    Keyboard.press(.downArrow)
    Wait.until("keys reach Clipboard again") { self.clipboard.isRowSelected(1) }
    XCTAssertTrue(snippets.isVisible, "bringing Clipboard to front closed Snippets")
  }

  func test_bothShortcutsPressedBackToBackOpenBothPanels() {
    OtherApp.bringToFront()
    pressShortcut("v")
    pressShortcut("s")
    clipboard.waitUntilVisible()
    snippets.waitUntilVisible()
  }

  // MARK: - Where each panel opens, and its size

  func test_clipboardOpensWithItsTopLeftAtTheMousePointer() {
    let pointer = CGPoint(x: Screen.visibleFrame.minX + 300, y: Screen.visibleFrame.minY + 120)
    Mouse.move(to: pointer)
    pressShortcut("v")
    clipboard.waitUntilVisible()
    assertEqual(clipboard.window.frame.origin, pointer, "Clipboard's top-left")
  }

  func test_clipboardIconOpensItJustBelowTheMenuBar() {
    MenuBar(app: app).clickIcon(for: ClipboardPanel.toolId)
    clipboard.waitUntilVisible()
    XCTAssertEqual(clipboard.window.frame.minY, Screen.menuBarHeight, accuracy: 2)
  }

  func test_snippetsOpensCentered() {
    Mouse.move(to: CGPoint(x: Screen.visibleFrame.minX + 50, y: Screen.visibleFrame.minY + 50))
    pressShortcut("s")
    snippets.waitUntilVisible()
    let frame = snippets.window.frame
    assertEqual(CGPoint(x: frame.midX, y: frame.midY), CGPoint(x: Screen.visibleFrame.midX, y: Screen.visibleFrame.midY), "Snippets' center")
  }

  func test_defaultSizesAre560x420And800x600() {
    snippets.open()
    clipboard.open()
    XCTAssertEqual(clipboard.window.frame.size, CGSize(width: 560, height: 420))
    XCTAssertEqual(snippets.window.frame.size, CGSize(width: 800, height: 600))
  }

  func test_clipboardResizesDownToItsMinimumAndReopensAtItsDefaultSize() {
    clipboard.open()
    shrinkAsFarAsPossible(clipboard.window)
    XCTAssertEqual(clipboard.window.frame.size, CGSize(width: 420, height: 300))
    MenuBar(app: app).clickIcon(for: ClipboardPanel.toolId)
    clipboard.waitUntilHidden()
    clipboard.open()
    XCTAssertEqual(clipboard.window.frame.size, CGSize(width: 560, height: 420))
  }

  func test_snippetsResizesDownToItsMinimumAndReopensAtItsDefaultSize() {
    snippets.open()
    shrinkAsFarAsPossible(snippets.window)
    XCTAssertEqual(snippets.window.frame.size, CGSize(width: 480, height: 360))
    MenuBar(app: app).clickIcon(for: SnippetsPanel.toolId)
    snippets.waitUntilHidden()
    snippets.open()
    XCTAssertEqual(snippets.window.frame.size, CGSize(width: 800, height: 600))
  }

  // MARK: - What closes each panel

  func test_clipboardClosesOnAClickInAnotherApp() {
    OtherApp.bringToFront()
    openClipboardInTheTopLeftCorner()
    Mouse.click(at: point(in: OtherApp.window.frame, outside: clipboard.window.frame))
    clipboard.waitUntilHidden()
  }

  func test_clipboardClosesOnAClickOnTheDesktop() {
    openClipboardInTheTopLeftCorner()
    Mouse.click(at: CGPoint(x: Screen.visibleFrame.maxX - 20, y: Screen.visibleFrame.maxY - 20))
    clipboard.waitUntilHidden()
  }

  func test_clipboardClosesOnAClickOnTheSnippetsPanel() {
    snippets.open()
    openClipboardInTheTopLeftCorner()
    Mouse.click(at: point(in: snippets.window.frame, outside: clipboard.window.frame))
    clipboard.waitUntilHidden()
    XCTAssertTrue(snippets.isVisible, "the click closed Snippets")
  }

  func test_snippetsStaysOpenOnClicksOutsideIt() {
    OtherApp.bringToFront()
    pressShortcut("s")
    snippets.waitUntilVisible()
    Mouse.click(at: point(in: OtherApp.window.frame, outside: snippets.window.frame))
    openClipboardInTheTopLeftCorner()
    Mouse.click(at: point(in: clipboard.window.frame, outside: snippets.window.frame))
    XCTAssertTrue(snippets.staysVisible(for: 2), "a click outside Snippets closed it")
  }

  func test_clickingClipboardsOwnIconClosesItForGood() {
    clipboard.open()
    Mouse.click(MenuBar(app: app).icon(for: ClipboardPanel.toolId))
    clipboard.waitUntilHidden()
    XCTAssertTrue(clipboard.staysHidden(for: 1), "Clipboard reopened after its icon closed it")
  }

  func test_clipboardStaysOpenThroughItsClearAllAlert() {
    clipboard.open()
    Pasteboard.write("keep me")
    clipboard.waitForRowText(0, toEqual: "keep me")
    clipboard.clearAll(confirm: false)
    XCTAssertTrue(clipboard.staysVisible(for: 1), "answering the Clear all alert closed Clipboard")
  }

  func test_clipboardStaysOpenForClicksInTheSettingsItOpened() {
    let settings = clipboard.open().openSettings()
    Mouse.click(settings.recorder(for: ClipboardPanel.toolId))
    XCTAssertTrue(clipboard.staysVisible(for: 1), "a click in Settings closed the Clipboard that opened it")
  }

  func test_snippetsCloseButtonClosesIt() {
    snippets.open()
    snippets.closeButton.click()
    snippets.waitUntilHidden()
  }

  // MARK: - The title bar

  func test_clipboardsCloseButtonClosesItAndGivesTheKeyboardBack() {
    assertCloseButtonClosesAndGivesTheKeyboardBack(clipboard, shortcutKey: "v")
  }

  func test_snippetsCloseButtonGivesTheKeyboardBack() {
    assertCloseButtonClosesAndGivesTheKeyboardBack(snippets, shortcutKey: "s")
  }

  func test_closingSnippetsAfterSwitchingAppsReturnsToTheNewApp() {
    OtherApp.bringFinderToFront()
    pressShortcut("s")
    snippets.waitUntilVisible()
    OtherApp.bringToFront()
    snippets.searchField.click()
    Wait.until("the click activated DevUtility, so closing has to choose an app") { !OtherApp.isFrontmost }
    Mouse.clickWithoutModifiers(snippets.closeButton)
    snippets.waitUntilHidden()
    Wait.until("the app switched to is in front again") { OtherApp.isFrontmost }
    XCTAssertTrue(OtherApp.staysFrontmost(for: 1), "closing Snippets brought the earlier app forward")
  }

  func test_closingClipboardWithItsCloseButtonGivesTheKeyboardBackToSnippets() {
    OtherApp.bringToFront()
    pressShortcut("s")
    snippets.waitUntilVisible()
    pressShortcut("v")
    clipboard.waitUntilVisible()
    Mouse.clickWithoutModifiers(clipboard.closeButton)
    clipboard.waitUntilHidden()
    Keyboard.type("nginx")
    snippets.waitForSearchText("nginx")
  }

  func test_closingSettingsWithItsCloseButtonGivesTheKeyboardBackToTheOtherApp() {
    let settings = useSettingsFromAnotherApp()
    Mouse.clickWithoutModifiers(settings.closeButton)
    settings.waitUntilHidden()
    Wait.until("Calculator is frontmost again") { OtherApp.isFrontmost }
  }

  func test_closingSettingsWithCommandWGivesTheKeyboardBackToTheOtherApp() {
    let settings = useSettingsFromAnotherApp()
    pressCommandW()
    settings.waitUntilHidden()
    Wait.until("Calculator is frontmost again") { OtherApp.isFrontmost }
  }

  func test_closingSettingsLeavesTheKeyboardWithTheOtherAppWhileSnippetsIsOpen() {
    OtherApp.bringToFront()
    pressShortcut("s")
    snippets.waitUntilVisible()
    clickTheOtherAppBesideSnippets()
    DevUtilityKeyHint(app: app).choose(",")
    let settings = SettingsWindow(app: app)
    settings.waitUntilShown()
    Mouse.clickWithoutModifiers(settings.closeButton)
    settings.waitUntilHidden()
    Keyboard.type("nginx")
    XCTAssertTrue(snippets.searchTextStays("", for: 1), "closing Settings gave Snippets the keyboard")
  }

  func test_closingSettingsOpenedFromSnippetsGivesSnippetsTheKeyboardBack() {
    OtherApp.bringToFront()
    pressShortcut("s")
    snippets.waitUntilVisible()
    Keyboard.press(",", modifiers: .maskCommand)
    Keyboard.releaseCommand()
    let settings = SettingsWindow(app: app)
    settings.waitUntilShown()
    settings.clickALabel()
    Mouse.clickWithoutModifiers(settings.closeButton)
    settings.waitUntilHidden()
    Keyboard.type("nginx")
    snippets.waitForSearchText("nginx")
  }

  func test_closingSettingsAfterGoingBackToTheOtherAppLeavesTheKeyboardThere() {
    OtherApp.bringToFront()
    pressShortcut("s")
    snippets.waitUntilVisible()
    Keyboard.press(",", modifiers: .maskCommand)
    Keyboard.releaseCommand()
    let settings = SettingsWindow(app: app)
    settings.waitUntilShown()
    // Settings opens centered over the larger Snippets, so a point beside Snippets is beside both.
    clickTheOtherAppBesideSnippets()
    Mouse.clickWithoutModifiers(settings.closeButton)
    settings.waitUntilHidden()
    Keyboard.type("nginx")
    XCTAssertTrue(snippets.searchTextStays("", for: 1), "closing Settings gave Snippets the keyboard")
    Wait.until("the other app is in front") { OtherApp.isFrontmost }
  }

  // Settings switches the global shortcuts off for as long as it has the keyboard.
  func test_closingClipboardWhileSettingsIsOpenBehindKeepsTheShortcutsWorking() {
    let hint = DevUtilityKeyHint(app: app)
    let settings = SettingsWindow(app: app)
    OtherApp.bringToFront()
    hint.choose(",")
    settings.waitUntilShown()
    Mouse.click(at: point(in: OtherApp.window.frame, outside: settings.window.frame))
    hint.waitUntilTheDevUtilityKeyWorks()
    Keyboard.press(.escape)
    hint.waitUntilHidden()
    pressShortcut("v")
    clipboard.waitUntilVisible()
    Keyboard.press(.escape)
    clipboard.waitUntilHidden()
    hint.pressDevUtilityKey()
  }

  func test_commandWClosesOnlyThePanelWithTheKeyboard() {
    OtherApp.bringToFront()
    pressShortcut("s")
    snippets.waitUntilVisible()
    pressShortcut("v")
    clipboard.waitUntilVisible()
    pressCommandW()
    clipboard.waitUntilHidden()
    XCTAssertTrue(snippets.staysVisible(for: 1), "⌘W in Clipboard also closed Snippets")
    pressCommandW()
    snippets.waitUntilHidden()
    XCTAssertTrue(OtherApp.window.exists, "⌘W reached the app behind")
  }

  func test_titleSitsBesideTheCloseButton() {
    snippets.open()
    clipboard.open()
    assertTitleSitsBesideTheCloseButton(of: snippets)
    assertTitleSitsBesideTheCloseButton(of: clipboard)
  }

  func test_panelsOfferNoMinimizeOrZoomButton() {
    snippets.open()
    clipboard.open()
    for button in snippets.minimizeAndZoomButtons + clipboard.minimizeAndZoomButtons {
      XCTAssertFalse(button.exists, "\(button) is shown")
    }
  }

  func test_closingClipboardWhileSnippetsIsOpenLeavesTheKeyboardWithSnippets() {
    OtherApp.bringToFront()
    pressShortcut("s")
    snippets.waitUntilVisible()
    pressShortcut("v")
    clipboard.waitUntilVisible()
    // A click inside makes DevUtility the active app, so closing Clipboard would hand focus back to
    // the other app, away from Snippets, unless Snippets takes the keyboard.
    Mouse.click(clipboard.emptyState)
    Wait.until("the click activated DevUtility") { !OtherApp.isFrontmost }
    Keyboard.press(.escape)
    clipboard.waitUntilHidden()
    Keyboard.type("nginx")
    snippets.waitForSearchText("nginx")
  }

  func test_clickingAnotherAppTakesTheKeyboardFromSnippets() {
    OtherApp.bringToFront()
    pressShortcut("s")
    snippets.waitUntilVisible()
    clickTheOtherAppBesideSnippets()
    Keyboard.type("nginx")
    XCTAssertTrue(snippets.searchTextStays("", for: 1), "keys typed after clicking another app went into Snippets")
    XCTAssertTrue(snippets.isVisible, "the click closed Snippets")
  }

  func test_clickingAnotherAppTakesTheKeyboardFromSettings() {
    let hint = DevUtilityKeyHint(app: app)
    let settings = SettingsWindow(app: app)
    OtherApp.bringToFront()
    hint.choose(",")
    settings.waitUntilShown()
    XCTAssertTrue(OtherApp.isFrontmost, "opening Settings activated DevUtility, so the click would not be the one this spec is about")
    Mouse.click(at: point(in: OtherApp.window.frame, outside: settings.window.frame))
    // Settings switches the global shortcuts off for as long as it has the keyboard.
    hint.waitUntilTheDevUtilityKeyWorks()
    XCTAssertTrue(settings.isShown, "the click closed Settings")
  }

  func test_clickingSnippetsToCloseClipboardGivesSnippetsTheKeyboard() {
    OtherApp.bringToFront()
    pressShortcut("s")
    snippets.waitUntilVisible()
    clickTheOtherAppBesideSnippets()
    openClipboardInTheTopLeftCorner()
    Mouse.click(at: point(in: snippets.window.frame, outside: clipboard.window.frame))
    clipboard.waitUntilHidden()
    Keyboard.type("nginx")
    snippets.waitForSearchText("nginx")
  }

  func test_clickingTheSnippetsIconWhileClipboardIsOpenBringsSnippetsToFront() {
    snippets.open()
    clipboard.open()
    Mouse.click(MenuBar(app: app).icon(for: SnippetsPanel.toolId))
    clipboard.waitUntilHidden()
    XCTAssertTrue(snippets.staysVisible(for: 1), "clicking its icon closed Snippets")
    Keyboard.type("nginx")
    snippets.waitForSearchText("nginx")
  }

  func test_closingClipboardWithEscLeavesTheKeyboardWithTheAppInFrontWhenSnippetsDidNotHaveIt() {
    OtherApp.bringToFront()
    pressShortcut("s")
    snippets.waitUntilVisible()
    clickTheOtherAppBesideSnippets()
    pressShortcut("v")
    clipboard.waitUntilVisible()
    Keyboard.press(.escape)
    clipboard.waitUntilHidden()
    Keyboard.type("nginx")
    XCTAssertTrue(snippets.searchTextStays("", for: 1), "closing Clipboard gave the keyboard to Snippets")
    XCTAssertTrue(OtherApp.isFrontmost)
  }

  // MARK: - Helpers

  private func assertCloseButtonClosesAndGivesTheKeyboardBack(
    _ panel: some ToolPanelPage, shortcutKey: Character, file: StaticString = #filePath, line: UInt = #line
  ) {
    OtherApp.bringToFront()
    pressShortcut(shortcutKey)
    panel.waitUntilVisible(file: file, line: line)
    // The click makes DevUtility the active app, so closing has to hand the keyboard back.
    Mouse.clickWithoutModifiers(panel.closeButton, file: file, line: line)
    panel.waitUntilHidden(file: file, line: line)
    Wait.until("the other app is in front again", file: file, line: line) { OtherApp.isFrontmost }
    pressShortcut(shortcutKey)
    panel.waitUntilVisible(file: file, line: line)
  }

  private func assertTitleSitsBesideTheCloseButton(of panel: some ToolPanelPage, file: StaticString = #filePath, line: UInt = #line) {
    let title = panel.title.frame
    let closeButton = panel.closeButton.frame
    XCTAssertGreaterThan(title.minX, closeButton.maxX, "the title covers the close button", file: file, line: line)
    XCTAssertEqual(title.midY, closeButton.midY, accuracy: 2, "the title and the close button are not on one line", file: file, line: line)
  }

  private func useSettingsFromAnotherApp() -> SettingsWindow {
    OtherApp.bringToFront()
    DevUtilityKeyHint(app: app).choose(",")
    let settings = SettingsWindow(app: app)
    settings.waitUntilShown()
    settings.clickALabel()
    Wait.until("the click activated DevUtility") { !OtherApp.isFrontmost }
    return settings
  }

  private func pressCommandW() {
    Keyboard.press("w", modifiers: .maskCommand)
    Keyboard.releaseCommand()
  }

  /// The other app is already frontmost while Snippets has the keyboard, so this click activates
  /// nothing: only the click itself can take the keyboard back from Snippets.
  private func clickTheOtherAppBesideSnippets() {
    Mouse.click(at: point(in: OtherApp.window.frame, outside: snippets.window.frame))
    Wait.until("the other app is frontmost") { OtherApp.isFrontmost }
  }

  private func openClipboardInTheTopLeftCorner() {
    Mouse.move(to: CGPoint(x: Screen.visibleFrame.minX + 10, y: Screen.visibleFrame.minY + 10))
    pressShortcut("v")
    clipboard.waitUntilVisible()
  }

  /// A point just inside one corner of the part of `frame` above the Dock that `other` does not cover.
  private func point(in frame: CGRect, outside other: CGRect, file: StaticString = #filePath, line: UInt = #line) -> CGPoint {
    let inset: CGFloat = 8
    let visible = frame.intersection(Screen.visibleFrame)
    let corners = [
      CGPoint(x: visible.maxX - inset, y: visible.maxY - inset),
      CGPoint(x: visible.minX + inset, y: visible.maxY - inset),
      CGPoint(x: visible.maxX - inset, y: visible.minY + inset),
      CGPoint(x: visible.minX + inset, y: visible.minY + inset),
    ]
    guard let corner = corners.first(where: { !other.contains($0) }) else {
      XCTFail("every visible corner of \(frame) is covered by \(other)", file: file, line: line)
      return .zero
    }
    return corner
  }

  private func assertEqual(_ actual: CGPoint, _ expected: CGPoint, _ what: String, file: StaticString = #filePath, line: UInt = #line) {
    XCTAssertEqual(actual.x, expected.x, accuracy: 2, "\(what) x", file: file, line: line)
    XCTAssertEqual(actual.y, expected.y, accuracy: 2, "\(what) y", file: file, line: line)
  }

  /// Drags the bottom-right corner past the top-left corner, so the window stops at its minimum size.
  private func shrinkAsFarAsPossible(_ window: XCUIElement) {
    let bottomRightCorner = window.coordinate(withNormalizedOffset: CGVector(dx: 1, dy: 1)).withOffset(CGVector(dx: -2, dy: -2))
    let pastTopLeft = window.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: -50, dy: -50))
    bottomRightCorner.press(forDuration: 0.2, thenDragTo: pastTopLeft)
  }

  private func clipboardWithTwoRows() -> ClipboardPanel {
    clipboard.open()
    for text in ["older", "newer"] {
      Pasteboard.write(text)
      clipboard.waitForRowText(0, toEqual: text)
    }
    return clipboard
  }

  private func pressShortcut(_ key: Character) {
    Keyboard.press(key, modifiers: [.maskControl, .maskAlternate])
  }
}
