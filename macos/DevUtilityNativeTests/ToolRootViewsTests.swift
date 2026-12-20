import AppKit
import XCTest

final class ToolRootViewsTests: XCTestCase {
  private let clipboard = ToolRegistry.tool(withId: "clipboard")!
  private let snippets = ToolRegistry.tool(withId: "snippets")!

  func test_firstToolGetsTheRootViewAlreadyBuiltAtLaunch() {
    let launchRootView = NSView()
    let rootViews = ToolRootViews.build(
      for: [clipboard, snippets], firstToolRootView: launchRootView, makeRootView: { _ in NSView() })

    XCTAssertTrue(rootViews["clipboard"] === launchRootView)
  }

  func test_everyOtherToolGetsARootViewBuiltFromItsModuleName() {
    var requestedModuleNames: [String] = []
    let rootViews = ToolRootViews.build(for: [clipboard, snippets], firstToolRootView: NSView()) { moduleName in
      requestedModuleNames.append(moduleName)
      return NSView()
    }

    XCTAssertEqual(requestedModuleNames, ["SnippetsTool"])
    XCTAssertEqual(Set(rootViews.keys), ["clipboard", "snippets"])
  }
}
