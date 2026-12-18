import AppKit

/// Gives every tool in the registry its React Native root view, keyed by tool id.
enum ToolRootViews {
  /// RCTAppDelegate needs a module name before launch and builds that root itself, so the first
  /// tool's root arrives ready-made; every other root comes from `makeRootView(moduleName)`.
  static func build(
    for tools: [ToolDefinition],
    firstToolRootView: NSView,
    makeRootView: (String) -> NSView
  ) -> [String: NSView] {
    var rootViews: [String: NSView] = [:]
    for (index, tool) in tools.enumerated() {
      rootViews[tool.id] = index == 0 ? firstToolRootView : makeRootView(tool.moduleName)
    }
    return rootViews
  }
}
