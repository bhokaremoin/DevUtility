import Cocoa
import KeyboardShortcuts

/// Settings is a non-activating panel, like the tool panels: it takes the keyboard without
/// asking macOS to activate DevUtility, which macOS may decline for a menu-bar app (see
/// PanelPresenter). It sits one level above the tool panels so it always opens in front of them.
final class SettingsPanel: NSPanel {
  /// Set briefly while a tool's panel hides, so AppKit does not make Settings key.
  var refusesKey = false

  override var canBecomeKey: Bool { !refusesKey }
}

@objc final class SettingsWindowController: NSObject, NSWindowDelegate {
  @objc static let shared = SettingsWindowController()

  private static let size = NSSize(width: 520, height: 360)

  let window = SettingsPanel(
    contentRect: NSRect(origin: .zero, size: SettingsWindowController.size),
    styleMask: [.titled, .closable, .nonactivatingPanel],
    backing: .buffered,
    defer: false
  )

  private let presenter: PanelPresenter
  /// The tool panel that had the keyboard when Settings opened; it gets it back on close, unless
  /// the user has gone back to another app in the meantime.
  private var panelThatHadTheKeyboard: ToolPanel?
  private var clickInAnotherAppMonitor: Any?

  /// The tool whose ⌘, opened Settings, while Settings stays open. That tool's panel treats
  /// clicks in Settings as its own, so they don't close it.
  private(set) var openedFromToolId: String?

  private override init() {
    presenter = PanelPresenter(panel: window)
    super.init()
    window.applyDevUtilityStyle()
    window.title = "DevUtility Settings"
    window.level = NSWindow.Level(rawValue: NSWindow.Level.floating.rawValue + 1)
    window.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
    window.hidesOnDeactivate = false
    window.isReleasedWhenClosed = false
    window.becomesKeyOnlyIfNeeded = false
    window.setAccessibilityIdentifier("settings.window")
    window.delegate = self
    // A click in the app that is already active activates nothing, and ⌘Tab clicks nothing, so both are watched.
    clickInAnotherAppMonitor = NSEvent.addGlobalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown]) { [weak self] _ in
      self?.panelThatHadTheKeyboard = nil
    }
    NSWorkspace.shared.notificationCenter.addObserver(
      forName: NSWorkspace.didActivateApplicationNotification, object: nil, queue: .main
    ) { [weak self] notification in
      let activatedApp = notification.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication
      guard let self, self.window.isVisible, activatedApp != .current else { return }
      self.panelThatHadTheKeyboard = nil
      self.presenter.rememberTheAppInFront()
    }
    // Recording or resetting a shortcut registers it straight away, so it is switched off again.
    NotificationCenter.default.addObserver(forName: .globalShortcutDidChange, object: nil, queue: .main) { [weak self] _ in
      guard let self, self.window.isKeyWindow else { return }
      KeyboardShortcuts.disable(GlobalShortcuts.allNames)
    }
  }

  @objc func setUp(rootView: NSView) {
    let viewController = NSViewController()
    viewController.view = rootView
    rootView.frame = NSRect(origin: .zero, size: Self.size)
    rootView.autoresizingMask = [.width, .height]
    window.contentViewController = viewController
    window.setContentSize(Self.size)
  }

  @objc func show(openedFromToolId toolId: String?) {
    openedFromToolId = toolId
    if window.isKeyWindow {
      return
    }
    var origin = window.frame.origin
    if !window.isVisible {
      let screens = NSScreen.screens.map { ScreenArea(frame: $0.frame, visibleFrame: $0.visibleFrame) }
      let visibleFrame = PanelFrameCalculator.visibleFrame(containing: NSEvent.mouseLocation, screens: screens)
      let frame = PanelFrameCalculator.frame(
        for: .centeredOnMouseScreen, size: window.frame.size, mouse: NSEvent.mouseLocation, visibleFrame: visibleFrame)
      origin = frame.origin
    }
    panelThatHadTheKeyboard = ToolPanels.shared.keyPanel
    presenter.show(at: origin)
  }

  /// The red button and ⌘W. AppKit closing the window itself would leave the keyboard with DevUtility.
  func windowShouldClose(_ sender: NSWindow) -> Bool {
    hide()
    return false
  }

  /// The keyboard goes back where it was before Settings opened, as when a tool's panel closes.
  private func hide() {
    let previousPanel = panelThatHadTheKeyboard
    panelThatHadTheKeyboard = nil
    openedFromToolId = nil
    if let previousPanel, previousPanel.isVisible {
      presenter.hideKeepingFocus()
      previousPanel.makeKeyAndOrderFront(nil)
    } else {
      ToolPanels.shared.whileToolPanelsRefuseKey { presenter.hide() }
    }
  }

  // A registered global shortcut swallows its keys before any window sees them, so a recorder
  // could never record keys another shortcut already uses. The global shortcuts are switched
  // off while Settings has the keyboard and back on when it lets go.
  func windowDidBecomeKey(_ notification: Notification) {
    DevUtilityKeyController.shared.stopWaiting()
    KeyboardShortcuts.disable(GlobalShortcuts.allNames)
  }

  func windowDidResignKey(_ notification: Notification) {
    KeyboardShortcuts.enable(GlobalShortcuts.allNames)
  }
}
