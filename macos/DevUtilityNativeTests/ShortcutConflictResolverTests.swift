import XCTest

final class ShortcutConflictResolverTests: XCTestCase {
  private let controlOptionV = ShortcutBinding(keyCode: 9, modifiers: 786432)
  private let controlOptionS = ShortcutBinding(keyCode: 1, modifiers: 786432)
  private let controlOptionX = ShortcutBinding(keyCode: 7, modifiers: 786432)

  private var defaults: [(id: String, binding: ShortcutBinding?)] {
    [(id: "clipboard", binding: controlOptionV), (id: "snippets", binding: controlOptionS)]
  }

  func test_assigningAnotherToolsShortcutClearsItThere() {
    let cleared = ShortcutConflictResolver.idsToClear(assigning: controlOptionS, to: "clipboard", current: defaults)

    XCTAssertEqual(cleared, ["snippets"])
  }

  func test_assigningAFreeShortcutClearsNothing() {
    let cleared = ShortcutConflictResolver.idsToClear(assigning: controlOptionX, to: "clipboard", current: defaults)

    XCTAssertEqual(cleared, [])
  }

  func test_reassigningTheSameToolsOwnShortcutClearsNothing() {
    let cleared = ShortcutConflictResolver.idsToClear(assigning: controlOptionV, to: "clipboard", current: defaults)

    XCTAssertEqual(cleared, [])
  }

  func test_clearingAShortcutClearsNothing() {
    let current: [(id: String, binding: ShortcutBinding?)] = [
      (id: "clipboard", binding: nil), (id: "snippets", binding: nil),
    ]

    let cleared = ShortcutConflictResolver.idsToClear(assigning: nil, to: "clipboard", current: current)

    XCTAssertEqual(cleared, [])
  }

  // MARK: - Shortcuts that came with an update

  func test_aNewShortcutGivesWayToAnOlderOneWithTheSameKeys() {
    let oldestFirst: [(id: String, binding: ShortcutBinding?)] = [
      (id: "clipboard", binding: controlOptionX), (id: "snippets", binding: controlOptionS),
      (id: "todo", binding: controlOptionX),
    ]

    XCTAssertEqual(ShortcutConflictResolver.idsToClear(oldestFirst: oldestFirst), ["todo"])
  }

  func test_shortcutsWithTheirOwnKeysOrNoneAllStay() {
    let oldestFirst: [(id: String, binding: ShortcutBinding?)] = [
      (id: "clipboard", binding: nil), (id: "snippets", binding: controlOptionS), (id: "devUtilityKey", binding: nil),
      (id: "todo", binding: controlOptionX),
    ]

    XCTAssertEqual(ShortcutConflictResolver.idsToClear(oldestFirst: oldestFirst), [])
  }
}
