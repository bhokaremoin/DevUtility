import KeyboardShortcuts

extension KeyboardShortcuts.Name {
  static let devUtilityKey = Self("devUtilityKey", default: .init(.quote, modifiers: [.command]))
  static let toggleClipboard = Self("toggleClipboard", default: .init(.v, modifiers: [.control, .option]))
  static let toggleSnippets = Self("toggleSnippets", default: .init(.s, modifiers: [.control, .option]))
}

/// A shortcut the user can change in Settings: the DevUtility key, or one tool's own shortcut.
struct GlobalShortcut {
  /// `devUtilityKey`, or the id of the tool the shortcut opens.
  let id: String
  let displayName: String
  let name: KeyboardShortcuts.Name
}

/// Every global shortcut, in the order Settings shows them. The shortcut library stores the user's
/// choice under each name, so these names must never change.
enum GlobalShortcuts {
  static let all: [GlobalShortcut] =
    [GlobalShortcut(id: "devUtilityKey", displayName: "DevUtility key", name: .devUtilityKey)]
    + ToolRegistry.all.compactMap { tool in
      toolShortcutName(for: tool.id).map { GlobalShortcut(id: tool.id, displayName: tool.displayName, name: $0) }
    }

  static var allNames: [KeyboardShortcuts.Name] { all.map(\.name) }

  static func toolShortcutName(for toolId: String) -> KeyboardShortcuts.Name? {
    switch toolId {
    case "clipboard": return .toggleClipboard
    case "snippets": return .toggleSnippets
    default: return nil
    }
  }

  static func name(for id: String) -> KeyboardShortcuts.Name? {
    all.first { $0.id == id }?.name
  }

  /// Clears the keys of shortcut `id` from every other shortcut that has them, because the library
  /// would fire them all. Returns the ids of the shortcuts that lost their keys.
  @MainActor
  static func removeFromOthers(theKeysOf id: String) -> [String] {
    let current = all.map { (id: $0.id, binding: binding(for: $0.name)) }
    let assigned = name(for: id).flatMap { binding(for: $0) }
    let idsToClear = ShortcutConflictResolver.idsToClear(assigning: assigned, to: id, current: current)
    for clearedName in idsToClear.compactMap({ name(for: $0) }) {
      KeyboardShortcuts.setShortcut(nil, for: clearedName)
    }
    return idsToClear
  }

  /// The DevUtility key came with an update. Someone who had already given its default keys to a tool
  /// keeps them there; the DevUtility key starts without a shortcut instead.
  @MainActor
  static func removeDevUtilityKeyIfAToolHasIt() {
    guard let devUtilityKey = binding(for: .devUtilityKey) else { return }
    let isTaken = all.contains { $0.name != .devUtilityKey && binding(for: $0.name) == devUtilityKey }
    if isTaken {
      KeyboardShortcuts.setShortcut(nil, for: .devUtilityKey)
    }
  }

  @MainActor
  private static func binding(for name: KeyboardShortcuts.Name) -> ShortcutBinding? {
    guard let shortcut = KeyboardShortcuts.getShortcut(for: name) else { return nil }
    return ShortcutBinding(keyCode: shortcut.carbonKeyCode, modifiers: shortcut.modifiers.rawValue)
  }
}

extension Notification.Name {
  /// Posted after the user records or clears a global shortcut. `userInfo`: `assignedShortcutId`,
  /// and `clearedShortcutIds`, the shortcuts that lost the same keys.
  static let globalShortcutDidChange = Notification.Name("globalShortcutDidChange")
}
