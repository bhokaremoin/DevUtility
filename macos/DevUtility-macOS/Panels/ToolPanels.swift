import Cocoa

/// The controllers of every tool, created once at launch from the registry.
@objc final class ToolPanels: NSObject {
  @objc static let shared = ToolPanels()

  private var controllers: [ToolPanelController] = []

  /// The module RCTAppDelegate starts with: the first tool's React Native root.
  @objc static var firstToolModuleName: String { ToolRegistry.all[0].moduleName }

  /// Creates a panel for every tool in the registry. `firstToolRootView` is the root
  /// RCTAppDelegate built for `firstToolModuleName`; `makeRootView` builds a root by module name.
  @objc func setUp(firstToolRootView: NSView, makeRootView: (String) -> NSView) {
    let rootViews = ToolRootViews.build(
      for: ToolRegistry.all, firstToolRootView: firstToolRootView, makeRootView: makeRootView)
    controllers = ToolRegistry.all.map { tool in
      ToolPanelController(tool: tool, rootView: rootViews[tool.id]!)
    }
  }

  func controller(for toolId: String) -> ToolPanelController? {
    controllers.first { $0.tool.id == toolId }
  }

  func visiblePanels(excluding toolId: String) -> [ToolPanel] {
    controllers.filter { $0.tool.id != toolId && $0.isVisible }.map(\.panel)
  }

  @objc func showFirstTool() {
    controllers.first?.show()
  }
}
