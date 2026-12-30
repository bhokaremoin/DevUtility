/// A shortcut as the shortcut library stores it, without depending on that library.
struct ShortcutBinding: Equatable {
  let keyCode: Int
  let modifiers: UInt
}

/// The shortcut library fires every handler bound to the same keys, so two shortcuts must never
/// share keys: the one that takes them wins, and the others lose them.
enum ShortcutConflictResolver {
  static func idsToClear(
    assigning binding: ShortcutBinding?,
    to id: String,
    current: [(id: String, binding: ShortcutBinding?)]
  ) -> [String] {
    guard let binding else { return [] }

    return current
      .filter { $0.id != id && $0.binding == binding }
      .map(\.id)
  }
}
