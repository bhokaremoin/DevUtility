import Cocoa

/// Shows and hides a tool panel as the key window without activating the app.
///
/// Activation on macOS 14+ is a request the system can decline (it does for an app launched in the
/// background), and an inactive app's ordinary window gets no keys. A non-activating panel takes key
/// status on its own, so keys reach it whether or not DevUtility is the active app. A click inside
/// the panel still makes the window server activate DevUtility, so hiding hands focus back to the
/// app that was in front before.
final class PanelPresenter {
  private let panel: NSPanel
  private var appToReturnTo: NSRunningApplication?

  init(panel: NSPanel) {
    self.panel = panel
    // A panel can stay open while the user switches apps, so the app to return to can change.
    NSWorkspace.shared.notificationCenter.addObserver(
      forName: NSWorkspace.didActivateApplicationNotification, object: nil, queue: .main
    ) { [weak self] _ in
      guard let self, self.panel.isVisible else { return }
      self.rememberTheAppInFront()
    }
  }

  func show(at origin: NSPoint) {
    appToReturnTo = nil
    rememberTheAppInFront()
    panel.setFrameOrigin(origin)
    panel.makeKeyAndOrderFront(nil)
    // The window server can finish ordering the panel in after this run-loop turn; retry once then.
    DispatchQueue.main.async { [panel] in
      guard panel.isVisible, !panel.isKeyWindow else { return }
      panel.makeKey()
      if !panel.isKeyWindow {
        NSLog("[DevUtility] panel did not become key after show")
      }
    }
  }

  /// Makes the app in front the one that gets the keyboard back, unless that is DevUtility itself.
  private func rememberTheAppInFront() {
    guard let frontmostApp = NSWorkspace.shared.frontmostApplication, frontmostApp != .current else { return }
    appToReturnTo = frontmostApp
  }

  func hide() {
    panel.orderOut(nil)
    returnFocusIfThePanelTookIt()
  }

  /// Hides the panel without handing focus back, for when another DevUtility panel takes the keyboard.
  func hideKeepingFocus() {
    panel.orderOut(nil)
  }

  /// A non-activating panel keeps the keyboard when the user clicks a window of the app that is
  /// already active, because that click activates nothing; activating the app hands it back.
  func giveKeyboardToTheAppInFront() {
    guard let frontmostApp = NSWorkspace.shared.frontmostApplication, frontmostApp != .current else { return }
    frontmostApp.activate(options: [])
  }

  private func returnFocusIfThePanelTookIt() {
    // A click on another app makes that app frontmost before the panel hides, so this also
    // leaves the focus that click gave it.
    guard NSWorkspace.shared.frontmostApplication == .current,
          let previousApp = appToReturnTo,
          !previousApp.isTerminated else { return }
    previousApp.activate(options: [])
  }
}
