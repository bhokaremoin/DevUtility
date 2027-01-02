import {v4, v5} from 'uuid';

const DERIVED_ID_NAMESPACE = '5f0c2a8e-9d4b-4c1e-8a57-3b6e1f2d9c40';

// JavaScriptCore has no `crypto`, which uuid would otherwise ask for random bytes.
const randomBytes = () => Uint8Array.from({length: 16}, () => Math.floor(Math.random() * 256));

export function createId(): string {
  return v4({random: randomBytes()});
}

/** The same id on every device for the same parts, for rows two offline devices could both create. */
export function derivedId(...parts: string[]): string {
  // JSON keeps the boundaries between parts: ('a', 'b') and ('ab') must not collide.
  return v5(JSON.stringify(parts), DERIVED_ID_NAMESPACE);
}
