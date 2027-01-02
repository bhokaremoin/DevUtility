import {NativeEventEmitter, NativeModules} from 'react-native';

const {KeyEventModule} = NativeModules;
const emitter = KeyEventModule ? new NativeEventEmitter(KeyEventModule) : null;

/** Calls `listener` whenever the Mac wakes from sleep. Returns the unsubscribe function. */
export function onSystemWake(listener: () => void): () => void {
  const subscription = emitter?.addListener('onSystemWake', listener);
  return () => subscription?.remove();
}
