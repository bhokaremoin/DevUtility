import Cocoa
import KeyboardShortcuts

extension Notification.Name {
  /// Posted when a tool's panel opens; `object` is the tool id.
  static let toolPanelDidOpen = Notification.Name("toolPanelDidOpen")
}

/// Owns one tool's panel, menu-bar icon and global shortcut.
final class ToolPanelController: NSObject, NSWindowDelegate {
  let tool: ToolDefinition
  let panel: ToolPanel
  private let presenter: PanelPresenter
  private var statusItem: NSStatusItem!
  private var dismissal: PanelDismissal!
  private var clickInAnotherAppMonitor: Any?
  private var lastToggleTime: TimeInterval = 0
  /// The other tool's panel that had the keyboard when this one opened; it gets it back on close.
  private var panelThatHadTheKeyboard: ToolPanel?

  init(tool: ToolDefinition, rootView: NSView) {
    self.tool = tool
    panel = ToolPanel(tool: tool)
    presenter = PanelPresenter(panel: panel)
    super.init()

    let viewController = NSViewController()
    viewController.view = rootView
    rootView.frame = NSRect(origin: .zero, size: tool.size)
    rootView.autoresizingMask = [.width, .height]
    panel.contentViewController = viewController
    panel.setContentSize(tool.size)
    panel.delegate = self

    setUpStatusItem()
    dismissal = PanelDismissal(
      tool: tool,
      panel: panel,
      ownStatusItemWindow: { [weak self] in self?.statusItem.button?.window },
      closePanel: { [weak self] clickLocation in
        if clickLocation == .otherDevUtilityWindow {
          self?.hideLeavingTheKeyboardToTheClick()
        } else {
          self?.hide()
        }
      }
    )
    clickInAnotherAppMonitor = NSEvent.addGlobalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown]) { [weak self] _ in
      guard let self, self.panel.isVisible, self.panel.isKeyWindow else { return }
      self.presenter.giveKeyboardToTheAppInFront()
    }
    if let shortcutName = GlobalShortcuts.toolShortcutName(for: tool.id) {
      KeyboardShortcuts.onKeyDown(for: shortcutName) { [weak self] in self?.toggle() }
    }
  }

  var isVisible: Bool { panel.isVisible }

  /// Open and in front: close. Open but behind another window: bring to front. Closed: open.
  func toggle() {
    // The icon and the shortcut can both fire for one gesture; ignore a second toggle within 350 ms.
    let now = ProcessInfo.processInfo.systemUptime
    guard now - lastToggleTime > 0.35 else { return }
    lastToggleTime = now

    if panel.isVisible && panel.isKeyWindow {
      hide()
    } else {
      show()
    }
  }

  func show() {
    if panel.isVisible {
      panel.makeKeyAndOrderFront(nil)
      return
    }
    // Position and size are not remembered: every opening starts from the tool's rule and default size.
    let screens = NSScreen.screens.map { ScreenArea(frame: $0.frame, visibleFrame: $0.visibleFrame) }
    let mouse = NSEvent.mouseLocation
    let visibleFrame = PanelFrameCalculator.visibleFrame(containing: mouse, screens: screens)
    let frame = PanelFrameCalculator.frame(
      for: tool.openingPosition, size: tool.size, mouse: mouse, visibleFrame: visibleFrame)
    panel.setFrame(frame, display: false)
    panelThatHadTheKeyboard = ToolPanels.shared.keyPanel(excluding: tool.id)
    presenter.show(at: frame.origin)
    dismissal.start()
    NotificationCenter.default.post(name: .toolPanelDidOpen, object: tool.id)
  }

  func hide() {
    guard panel.isVisible else { return }
    dismissal.stop()
    let previousPanel = panelThatHadTheKeyboard
    panelThatHadTheKeyboard = nil
    // The keyboard goes back where it was before this panel opened: to the other tool's panel if
    // that had it, otherwise to the app that was in front.
    if let previousPanel, previousPanel.isVisible {
      presenter.hideKeepingFocus()
      previousPanel.makeKeyAndOrderFront(nil)
    } else {
      // When a key window hides, AppKit makes another visible window of the app key, which would
      // hand the keyboard to the other tool's panel instead of the app the user was in.
      ToolPanels.shared.whileOtherPanelsRefuseKey(excluding: tool.id) { presenter.hide() }
    }
  }

  /// The red button and ⌘W. AppKit closing the panel itself would leave the click monitors running
  /// and the keyboard with DevUtility.
  func windowShouldClose(_ sender: NSWindow) -> Bool {
    hide()
    return false
  }

  /// For a click in another DevUtility window, such as the other tool's panel or icon: the click
  /// decides where the keyboard goes, so this panel neither hands it back nor lets AppKit pass it
  /// on. Otherwise the Snippets icon would find Snippets already key and close it.
  private func hideLeavingTheKeyboardToTheClick() {
    guard panel.isVisible else { return }
    dismissal.stop()
    panelThatHadTheKeyboard = nil
    ToolPanels.shared.whileOtherPanelsRefuseKey(excluding: tool.id) { presenter.hideKeepingFocus() }
  }

  // MARK: - Menu-bar icon

  private func setUpStatusItem() {
    statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
    guard let button = statusItem.button else { return }
    button.setAccessibilityIdentifier("statusItem.\(tool.id)")
    button.image = iconImage()
    button.sendAction(on: [.leftMouseUp, .rightMouseUp])
    button.action = #selector(statusItemClicked)
    button.target = self
  }

  private func iconImage() -> NSImage? {
    let image: NSImage?
    switch tool.icon {
    case .asset(let name):
      image = NSImage(named: name)
    case .systemSymbol(let name):
      image = NSImage(systemSymbolName: name, accessibilityDescription: tool.displayName)
    }
    image?.isTemplate = true
    return image
  }

  @objc private func statusItemClicked() {
    guard let event = NSApp.currentEvent else { return }
    if event.type == .rightMouseUp {
      showContextMenu()
    } else {
      // Let the status bar finish handling its mouse-up before the panel takes the keyboard.
      DispatchQueue.main.async { [weak self] in self?.toggle() }
    }
  }

  private func showContextMenu() {
    let menu = NSMenu()
    menu.addItem(menuItem("Open \(tool.displayName)", identifier: "statusMenu.open", action: #selector(openFromMenu)))
    menu.addItem(menuItem("Settings…", identifier: "statusMenu.settings", action: #selector(openSettings), key: ","))
    menu.addItem(NSMenuItem.separator())
    menu.addItem(menuItem("Quit DevUtility", identifier: "statusMenu.quit", action: #selector(quit), key: "q"))
    statusItem.menu = menu
    statusItem.button?.performClick(nil)
    statusItem.menu = nil
  }

  private func menuItem(_ title: String, identifier: String, action: Selector, key: String = "") -> NSMenuItem {
    let item = NSMenuItem(title: title, action: action, keyEquivalent: key)
    item.identifier = NSUserInterfaceItemIdentifier(identifier)
    item.target = self
    return item
  }

  @objc private func openFromMenu() { show() }

  @objc private func openSettings() { SettingsWindowController.shared.show(openedFromToolId: nil) }

  @objc private func quit() { NSApp.terminate(nil) }
}
