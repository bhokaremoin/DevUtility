import AppKit
import XCTest

final class ToolRegistryTests: XCTestCase {
  func test_toolsAreClipboardThenSnippetsThenTodo() {
    XCTAssertEqual(ToolRegistry.all.map(\.id), ["clipboard", "snippets", "todo"])
  }

  func test_clipboardIsASmallPanelAtTheMouseThatClosesOnOutsideClicks() throws {
    let clipboard = try XCTUnwrap(ToolRegistry.tool(withId: "clipboard"))

    XCTAssertEqual(clipboard.displayName, "Clipboard")
    XCTAssertEqual(clipboard.moduleName, "ClipboardTool")
    XCTAssertEqual(clipboard.size, NSSize(width: 560, height: 420))
    XCTAssertEqual(clipboard.minimumSize, NSSize(width: 420, height: 300))
    XCTAssertEqual(clipboard.openingPosition, .atMousePointer)
    XCTAssertEqual(clipboard.closingRule, .closesOnOutsideClick)
    XCTAssertTrue(clipboard.isMovableByBackground)
    XCTAssertEqual(clipboard.icon, .systemSymbol("list.clipboard"))
  }

  func test_snippetsIsALargeCenteredPanelThatClosesOnlyExplicitly() throws {
    let snippets = try XCTUnwrap(ToolRegistry.tool(withId: "snippets"))

    XCTAssertEqual(snippets.displayName, "Snippets")
    XCTAssertEqual(snippets.moduleName, "SnippetsTool")
    XCTAssertEqual(snippets.size, NSSize(width: 800, height: 600))
    XCTAssertEqual(snippets.minimumSize, NSSize(width: 480, height: 360))
    XCTAssertEqual(snippets.openingPosition, .centeredOnMouseScreen)
    XCTAssertEqual(snippets.closingRule, .closesOnlyExplicitly)
    XCTAssertTrue(snippets.isMovableByBackground)
    XCTAssertEqual(snippets.icon, .asset("MenuBarIcon"))
  }

  // Tasks are dragged inside the panel, which must not take the window along.
  func test_todoIsALargeCenteredPanelThatOnlyItsHeaderMoves() throws {
    let todo = try XCTUnwrap(ToolRegistry.tool(withId: "todo"))

    XCTAssertEqual(todo.displayName, "Todo")
    XCTAssertEqual(todo.moduleName, "TodoTool")
    XCTAssertEqual(todo.size, NSSize(width: 1000, height: 680))
    XCTAssertEqual(todo.minimumSize, NSSize(width: 640, height: 420))
    XCTAssertEqual(todo.openingPosition, .centeredOnMouseScreen)
    XCTAssertEqual(todo.closingRule, .closesOnlyExplicitly)
    XCTAssertFalse(todo.isMovableByBackground)
    XCTAssertEqual(todo.icon, .systemSymbol("checklist"))
  }

  func test_anUnknownIdHasNoTool() {
    XCTAssertNil(ToolRegistry.tool(withId: "calculator"))
  }
}
