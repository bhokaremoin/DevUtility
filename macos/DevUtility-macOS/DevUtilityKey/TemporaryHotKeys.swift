import Carbon.HIToolbox

/// Global hotkeys that are only registered for a moment. They reach DevUtility whichever app is in
/// front, without moving the keyboard focus and without the Accessibility permission that watching
/// the keyboard would need.
///
/// The shortcut library is not used for these: it stores every shortcut in the user's settings.
final class TemporaryHotKeys {
  private static let signature: OSType = 0x4456_4B59  // "DVKY"

  private var registered: [EventHotKeyRef] = []
  private var actions: [UInt32: () -> Void] = [:]
  private var eventHandler: EventHandlerRef?
  // Never reused, so a key press still queued from an earlier round cannot run a newer action.
  private var nextId: UInt32 = 1

  func register(keyCode: Int, carbonModifiers: Int, action: @escaping () -> Void) {
    installEventHandlerIfNeeded()
    let id = nextId
    nextId += 1

    var hotKey: EventHotKeyRef?
    let status = RegisterEventHotKey(
      UInt32(keyCode), UInt32(carbonModifiers), EventHotKeyID(signature: Self.signature, id: id),
      GetEventDispatcherTarget(), 0, &hotKey)
    guard status == noErr, let hotKey else {
      NSLog("[DevUtility] could not register the temporary hotkey for key code \(keyCode): \(status)")
      return
    }
    registered.append(hotKey)
    actions[id] = action
  }

  func unregisterAll() {
    registered.forEach { UnregisterEventHotKey($0) }
    registered = []
    actions = [:]
  }

  private func installEventHandlerIfNeeded() {
    guard eventHandler == nil else { return }
    var eventType = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
    let status = InstallEventHandler(
      GetEventDispatcherTarget(),
      { _, event, userData in
        guard let event, let userData else { return OSStatus(eventNotHandledErr) }
        return Unmanaged<TemporaryHotKeys>.fromOpaque(userData).takeUnretainedValue().handle(event)
      },
      1, &eventType, Unmanaged.passUnretained(self).toOpaque(), &eventHandler)
    if status != noErr {
      NSLog("[DevUtility] could not listen for temporary hotkeys: \(status)")
    }
  }

  private func handle(_ event: EventRef) -> OSStatus {
    var hotKeyId = EventHotKeyID()
    let status = GetEventParameter(
      event, EventParamName(kEventParamDirectObject), EventParamType(typeEventHotKeyID), nil,
      MemoryLayout<EventHotKeyID>.size, nil, &hotKeyId)
    // Every other hotkey belongs to the shortcut library, whose handler runs next.
    guard status == noErr, hotKeyId.signature == Self.signature else { return OSStatus(eventNotHandledErr) }
    actions[hotKeyId.id]?()
    return noErr
  }

  deinit {
    unregisterAll()
    if let eventHandler { RemoveEventHandler(eventHandler) }
  }
}
