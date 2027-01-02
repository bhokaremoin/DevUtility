import AppKit
import XCTest

final class DevUtilityKeyChoiceTests: XCTestCase {
  private func tools(count: Int) -> [ToolDefinition] {
    (1...count).map { number in
      ToolDefinition(
        id: "tool\(number)", displayName: "Tool \(number)", moduleName: "Tool\(number)", icon: .systemSymbol("star"),
        size: .zero, minimumSize: .zero, openingPosition: .atMousePointer, closingRule: .closesOnlyExplicitly,
        isMovableByBackground: true)
    }
  }

  func test_toolsAreNumberedInRegistryOrder() {
    let choices = DevUtilityKeyChoice.all(for: ToolRegistry.all)

    XCTAssertEqual(choices.prefix(3).map(\.keyLabel), ["1", "2", "3"])
    XCTAssertEqual(
      choices.prefix(3).map(\.action),
      [.toggleTool(id: "clipboard"), .toggleTool(id: "snippets"), .toggleTool(id: "todo")])
  }

  func test_aNewToolGetsTheNextNumber() {
    let choices = DevUtilityKeyChoice.all(for: tools(count: 3))

    XCTAssertEqual(choices[2].keyLabel, "3")
    XCTAssertEqual(choices[2].action, .toggleTool(id: "tool3"))
  }

  func test_aTenthToolGetsNoKey() {
    let choices = DevUtilityKeyChoice.all(for: tools(count: 10))

    XCTAssertFalse(choices.contains { $0.action == .toggleTool(id: "tool10") })
  }

  func test_everyChoiceHasItsOwnKey() {
    let keyCodes = DevUtilityKeyChoice.all(for: tools(count: 9)).map(\.keyCode)

    XCTAssertEqual(Set(keyCodes).count, keyCodes.count)
  }
}
