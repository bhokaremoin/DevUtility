import Cocoa

/// The floating panel that hosts one tool's React Native root.
final class ToolPanel: NSPanel {
  let toolId: String

  init(tool: ToolDefinition) {
    toolId = tool.id
    // .nonactivatingPanel must be set at creation: toggling it later is unreliable in AppKit.
    super.init(
      contentRect: NSRect(origin: .zero, size: tool.size),
      styleMask: [.nonactivatingPanel, .titled, .closable, .fullSizeContentView, .resizable],
      backing: .buffered,
      defer: false
    )
    applyDevUtilityStyle()
    titleVisibility = .hidden
    isMovableByWindowBackground = tool.isMovableByBackground
    level = .floating
    collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
    hidesOnDeactivate = false
    isReleasedWhenClosed = false
    becomesKeyOnlyIfNeeded = false
    hasShadow = true
    minSize = tool.minimumSize
    setAccessibilityIdentifier("\(tool.id).window")
  }

  /// Set briefly while another DevUtility window hides, so AppKit does not make this panel key.
  var refusesKey = false

  override var canBecomeKey: Bool { !refusesKey }
  override var canBecomeMain: Bool { true }

  // Esc reaches KeyEventModule, which lets the tool's JS decide what Esc does.
  override func cancelOperation(_ sender: Any?) {}
}
