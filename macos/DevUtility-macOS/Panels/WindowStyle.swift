import Cocoa

extension NSWindow {
  /// What every DevUtility window shares: dark in both system appearances, because the React Native
  /// screens have dark colors only, and no yellow or green button, because the app has no Dock icon
  /// to minimize into and its panels reopen at their own size.
  func applyDevUtilityStyle() {
    appearance = NSAppearance(named: .darkAqua)
    titlebarAppearsTransparent = true
    // `bg.header` in src/shared/theme.ts (#252932).
    backgroundColor = NSColor(srgbRed: 0x25 / 255, green: 0x29 / 255, blue: 0x32 / 255, alpha: 1)
    standardWindowButton(.miniaturizeButton)?.isHidden = true
    standardWindowButton(.zoomButton)?.isHidden = true
  }
}
