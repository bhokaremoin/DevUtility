/// One key that can follow the DevUtility key, and what it does.
struct DevUtilityKeyChoice: Equatable {
  enum Action: Equatable {
    case toggleTool(id: String)
    case addSnippet
    case openSettings
    case showShortcuts
  }

  /// Virtual key code (`kVK_ANSI_*`).
  let keyCode: Int
  /// The key as the hint shows it.
  let keyLabel: String
  let title: String
  let action: Action

  private static let numberKeyCodes = [18, 19, 20, 21, 23, 22, 26, 28, 25]

  /// The tools are numbered in registry order, so a new tool gets the next number by itself.
  static func all(for tools: [ToolDefinition]) -> [DevUtilityKeyChoice] {
    let toolChoices = zip(tools, numberKeyCodes).enumerated().map { index, pair in
      let (tool, keyCode) = pair
      return DevUtilityKeyChoice(
        keyCode: keyCode, keyLabel: "\(index + 1)", title: tool.displayName, action: .toggleTool(id: tool.id))
    }
    return toolChoices + [
      DevUtilityKeyChoice(keyCode: 45, keyLabel: "N", title: "New snippet", action: .addSnippet),
      DevUtilityKeyChoice(keyCode: 43, keyLabel: ",", title: "Settings", action: .openSettings),
      DevUtilityKeyChoice(keyCode: 44, keyLabel: "/", title: "Shortcuts", action: .showShortcuts),
    ]
  }
}
