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
  private var appInFrontBeforeShow: NSRunningApplication?

  init(panel: NSPanel) {
    self.panel = panel
  }

  func show(at origin: NSPoint) {
    let frontmostApp = NSWorkspace.shared.frontmostApplication
    appInFrontBeforeShow = frontmostApp == .current ? nil : frontmostApp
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

  func hide() {
    panel.orderOut(nil)
    giveKeyboardToAnotherApp()
  }

  /// Hides the panel without handing focus back, for when another DevUtility panel takes the keyboard.
  func hideKeepingFocus() {
    panel.orderOut(nil)
  }

  /// Hands the keyboard to the app in front, or to the app that was in front before the panel
  /// opened if a click inside the panel activated DevUtility.
  ///
  /// A non-activating panel keeps the keyboard when the user clicks a window of the app that is
  /// already active, and macOS hands it to another visible DevUtility panel when this one hides.
  /// Activating the app in front takes it back in both cases.
  func giveKeyboardToAnotherApp() {
    let frontmostApp = NSWorkspace.shared.frontmostApplication
    if let frontmostApp, frontmostApp != .current {
      frontmostApp.activate(options: [])
      return
    }
    guard let previousApp = appInFrontBeforeShow, !previousApp.isTerminated else { return }
    previousApp.activate(options: [])
  }
}
