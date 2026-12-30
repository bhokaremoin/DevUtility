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

  /// The tool panel that has the keyboard, if any.
  var keyPanel: ToolPanel? {
    controllers.first { $0.panel.isKeyWindow }?.panel
  }

  func keyPanel(excluding toolId: String) -> ToolPanel? {
    controllers.first { $0.tool.id != toolId && $0.panel.isKeyWindow }?.panel
  }

  func whileOtherPanelsRefuseKey(excluding toolId: String, _ action: () -> Void) {
    refuseKey(controllers.filter { $0.tool.id != toolId }.map(\.panel), while: action)
  }

  func whileToolPanelsRefuseKey(_ action: () -> Void) {
    refuseKey(controllers.map(\.panel), while: action)
  }

  private func refuseKey(_ panels: [ToolPanel], while action: () -> Void) {
    let settings = SettingsWindowController.shared.window
    panels.forEach { $0.refusesKey = true }
    settings.refusesKey = true
    defer {
      panels.forEach { $0.refusesKey = false }
      settings.refusesKey = false
    }
    action()
  }

  @objc func showFirstTool() {
    controllers.first?.show()
  }
}
