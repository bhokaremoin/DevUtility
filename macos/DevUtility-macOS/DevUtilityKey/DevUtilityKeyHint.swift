import Cocoa

/// The small floating list of choices shown after the DevUtility key. It never takes the keyboard or
/// the mouse, so the app in front does not notice it.
final class DevUtilityKeyHint {
  private final class HintPanel: NSPanel {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
  }

  private let panel: NSPanel

  init(choices: [DevUtilityKeyChoice]) {
    panel = HintPanel(
      contentRect: .zero, styleMask: [.nonactivatingPanel, .titled, .fullSizeContentView],
      backing: .buffered, defer: false)
    panel.titlebarAppearsTransparent = true
    panel.titleVisibility = .hidden
    panel.level = .statusBar
    panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
    panel.hidesOnDeactivate = false
    panel.isReleasedWhenClosed = false
    panel.ignoresMouseEvents = true
    panel.animationBehavior = .none
    panel.appearance = NSAppearance(named: .darkAqua)
    panel.setAccessibilityIdentifier("devUtilityKey.hint")

    let content = Self.contentView(for: choices)
    panel.contentView = content
    panel.setContentSize(content.fittingSize)
  }

  func show() {
    let screens = NSScreen.screens.map { ScreenArea(frame: $0.frame, visibleFrame: $0.visibleFrame) }
    let mouse = NSEvent.mouseLocation
    let visibleFrame = PanelFrameCalculator.visibleFrame(containing: mouse, screens: screens)
    let frame = PanelFrameCalculator.frame(
      for: .centeredOnMouseScreen, size: panel.frame.size, mouse: mouse, visibleFrame: visibleFrame)
    panel.setFrameOrigin(frame.origin)
    panel.orderFrontRegardless()
  }

  func hide() {
    panel.orderOut(nil)
  }

  private static func contentView(for choices: [DevUtilityKeyChoice]) -> NSView {
    let rows = NSStackView(views: choices.enumerated().map { index, choice in row(for: choice, at: index) })
    rows.orientation = .vertical
    rows.alignment = .leading
    rows.spacing = 10
    rows.edgeInsets = NSEdgeInsets(top: 18, left: 22, bottom: 18, right: 28)
    rows.translatesAutoresizingMaskIntoConstraints = false

    let background = NSVisualEffectView()
    background.material = .hudWindow
    background.state = .active
    background.addSubview(rows)
    NSLayoutConstraint.activate([
      rows.leadingAnchor.constraint(equalTo: background.leadingAnchor),
      rows.trailingAnchor.constraint(equalTo: background.trailingAnchor),
      rows.topAnchor.constraint(equalTo: background.topAnchor),
      rows.bottomAnchor.constraint(equalTo: background.bottomAnchor),
    ])
    return background
  }

  private static func row(for choice: DevUtilityKeyChoice, at index: Int) -> NSView {
    let key = NSTextField(labelWithString: choice.keyLabel)
    key.font = .monospacedSystemFont(ofSize: 15, weight: .bold)
    key.alignment = .center
    key.widthAnchor.constraint(equalToConstant: 24).isActive = true

    let title = NSTextField(labelWithString: choice.title)
    title.font = .systemFont(ofSize: 15)

    let row = NSStackView(views: [key, title])
    row.spacing = 12
    // One element per row, so VoiceOver reads "1 Clipboard" instead of two separate texts.
    [key, title].forEach { $0.setAccessibilityElement(false) }
    row.setAccessibilityElement(true)
    row.setAccessibilityRole(.staticText)
    row.setAccessibilityValue("\(choice.keyLabel) \(choice.title)")
    row.setAccessibilityIdentifier("devUtilityKey.choice.\(index)")
    return row
  }
}
