import Cocoa
import KeyboardShortcuts

/// Hosts the shortcut library's recorder for the global shortcut named by the `shortcutId` prop. The recorder
/// stores what the user records itself, so the new shortcut works at once.
final class ShortcutRecorderView: NSView {
  private var recorder: KeyboardShortcuts.RecorderCocoa?

  @objc var shortcutId: NSString = "" {
    didSet { showRecorder(for: shortcutId as String) }
  }

  private func showRecorder(for shortcutId: String) {
    recorder?.removeFromSuperview()
    guard let name = GlobalShortcuts.name(for: shortcutId) else { return }

    let recorder = KeyboardShortcuts.RecorderCocoa(for: name) { _ in
      // The recorder reports changes on the main thread, where it handles the key press.
      let clearedShortcutIds = MainActor.assumeIsolated { GlobalShortcuts.removeFromOthers(theKeysOf: shortcutId) }
      NotificationCenter.default.post(
        name: .globalShortcutDidChange,
        object: nil,
        userInfo: ["assignedShortcutId": shortcutId, "clearedShortcutIds": clearedShortcutIds]
      )
    }
    recorder.setAccessibilityIdentifier("settings.shortcut.\(shortcutId)")
    recorder.translatesAutoresizingMaskIntoConstraints = false
    addSubview(recorder)
    NSLayoutConstraint.activate([
      recorder.leadingAnchor.constraint(equalTo: leadingAnchor),
      recorder.trailingAnchor.constraint(equalTo: trailingAnchor),
      recorder.topAnchor.constraint(equalTo: topAnchor),
      recorder.bottomAnchor.constraint(equalTo: bottomAnchor),
    ])
    self.recorder = recorder
  }
}

@objc(ShortcutRecorderManager)
final class ShortcutRecorderManager: RCTViewManager {
  override static func requiresMainQueueSetup() -> Bool { true }

  override func view() -> NSView {
    ShortcutRecorderView()
  }
}
