import Carbon.HIToolbox
import Cocoa
import KeyboardShortcuts

extension Notification.Name {
  /// Posted when a tool should open its shortcuts sheet; `object` is the tool id.
  static let toolShortcutsRequested = Notification.Name("toolShortcutsRequested")
  /// Posted when Snippets should open its add dialog; `object` is the tool id.
  static let newSnippetRequested = Notification.Name("newSnippetRequested")
}

/// The DevUtility key: one global shortcut, then one more key that says what to do. After the first
/// key the follow-up keys belong to DevUtility until one is pressed, Esc cancels or the time is up.
@objc final class DevUtilityKeyController: NSObject {
  @objc static let shared = DevUtilityKeyController()

  private static let timeToChoose: TimeInterval = 2

  private let choices = DevUtilityKeyChoice.all(for: ToolRegistry.all)
  private lazy var hint = DevUtilityKeyHint(choices: choices)
  private let followUpKeys = TemporaryHotKeys()
  private var timeout: Timer?

  private var isWaitingForChoice: Bool { timeout != nil }

  @MainActor @objc func setUp() {
    GlobalShortcuts.removeDevUtilityKeyIfAToolHasIt()
    KeyboardShortcuts.onKeyDown(for: .devUtilityKey) { [weak self] in
      guard let self else { return }
      if self.isWaitingForChoice {
        self.stopWaiting()
      } else {
        self.waitForChoice()
      }
    }
  }

  func stopWaiting() {
    timeout?.invalidate()
    timeout = nil
    followUpKeys.unregisterAll()
    hint.hide()
  }

  private func waitForChoice() {
    for choice in choices {
      registerFollowUpKey(choice.keyCode) { [weak self] in self?.perform(choice.action) }
    }
    registerFollowUpKey(kVK_Escape) {}
    hint.show()

    let timer = Timer(timeInterval: Self.timeToChoose, repeats: false) { [weak self] _ in self?.stopWaiting() }
    // .common, so an open menu or a drag does not keep the keys taken past the timeout.
    RunLoop.main.add(timer, forMode: .common)
    timeout = timer
  }

  /// The user may still be holding the DevUtility key's modifiers, so both forms count.
  private func registerFollowUpKey(_ keyCode: Int, action: @escaping () -> Void) {
    let heldModifiers = KeyboardShortcuts.getShortcut(for: .devUtilityKey)?.carbonModifiers ?? 0
    for modifiers in Set([0, heldModifiers]) {
      followUpKeys.register(keyCode: keyCode, carbonModifiers: modifiers) { [weak self] in
        self?.stopWaiting()
        action()
      }
    }
  }

  private func perform(_ action: DevUtilityKeyChoice.Action) {
    let toolIdInFront = ToolPanels.shared.keyPanel?.toolId
    switch action {
    case .toggleTool(let toolId):
      ToolPanels.shared.controller(for: toolId)?.toggle()
    case .addSnippet:
      ToolPanels.shared.controller(for: "snippets")?.show()
      NotificationCenter.default.post(name: .newSnippetRequested, object: "snippets")
    case .openSettings:
      SettingsWindowController.shared.show(openedFromToolId: toolIdInFront)
    case .showShortcuts:
      let toolId = toolIdInFront ?? ToolRegistry.all[0].id
      ToolPanels.shared.controller(for: toolId)?.show()
      NotificationCenter.default.post(name: .toolShortcutsRequested, object: toolId)
    }
  }
}
