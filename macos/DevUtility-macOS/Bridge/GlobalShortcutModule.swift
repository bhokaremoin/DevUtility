import Cocoa
import KeyboardShortcuts

/// Reads and resets the global shortcuts for the Settings screen. The shortcuts themselves are
/// registered by each tool's ToolPanelController and by DevUtilityKeyController.
///
/// Event `onShortcutChange`, body `{assignedShortcutId, clearedShortcutIds}`: the user recorded or cleared
/// a global shortcut, and `clearedShortcutIds` lost those same keys.
@objc(GlobalShortcutModule)
final class GlobalShortcutModule: RCTEventEmitter {
  private var shortcutChangeObserver: NSObjectProtocol?

  override static func requiresMainQueueSetup() -> Bool { true }

  override func supportedEvents() -> [String] { ["onShortcutChange"] }

  override func startObserving() {
    shortcutChangeObserver = NotificationCenter.default.addObserver(
      forName: .globalShortcutDidChange, object: nil, queue: .main
    ) { [weak self] notification in
      self?.sendEvent(withName: "onShortcutChange", body: notification.userInfo)
    }
  }

  override func stopObserving() {
    if let observer = shortcutChangeObserver {
      NotificationCenter.default.removeObserver(observer)
      shortcutChangeObserver = nil
    }
  }

  @objc static func resetShortcutsForE2E() {
    KeyboardShortcuts.reset(GlobalShortcuts.allNames)
  }

  @MainActor @objc static func clearNewShortcutsWhoseKeysAreTaken() {
    GlobalShortcuts.clearNewShortcutsWhoseKeysAreTaken()
  }

  /// `shortcuts`: every global shortcut in display order, as `{id, displayName, defaultShortcutLabel}`.
  /// React Native reads constants on the main queue because of requiresMainQueueSetup.
  override func constantsToExport() -> [AnyHashable: Any]! {
    MainActor.assumeIsolated { ["shortcuts": shortcutConstants()] }
  }

  @MainActor private func shortcutConstants() -> [[String: String]] {
    GlobalShortcuts.all.map { shortcut in
      [
        "id": shortcut.id,
        "displayName": shortcut.displayName,
        "defaultShortcutLabel": shortcut.name.defaultShortcut?.description ?? "",
      ]
    }
  }

  /// Resolves with `{keyCode, modifiers, description}`, or `null` when the shortcut is not set.
  @objc func getShortcut(
    _ shortcutId: String,
    resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      guard let name = GlobalShortcuts.name(for: shortcutId) else {
        reject("unknown_shortcut", "No global shortcut with id \(shortcutId)", nil)
        return
      }
      guard let shortcut = KeyboardShortcuts.getShortcut(for: name) else {
        resolve(NSNull())
        return
      }
      var result: [String: Any] = [
        "modifiers": Int(shortcut.modifiers.rawValue),
        "description": shortcut.description,
      ]
      if let key = shortcut.key {
        result["keyCode"] = Int(key.rawValue)
      }
      resolve(result)
    }
  }

  /// A default can clash with keys another shortcut was given, so the reset goes through the
  /// same clash rule as recording.
  @objc func resetShortcut(_ shortcutId: String) {
    DispatchQueue.main.async {
      guard let name = GlobalShortcuts.name(for: shortcutId) else { return }
      KeyboardShortcuts.reset(name)
      let clearedShortcutIds = GlobalShortcuts.removeFromOthers(theKeysOf: shortcutId)
      NotificationCenter.default.post(
        name: .globalShortcutDidChange,
        object: nil,
        userInfo: ["assignedShortcutId": shortcutId, "clearedShortcutIds": clearedShortcutIds]
      )
    }
  }
}
