// What a key press means to the game, once shortcuts, held keys and Vietnamese input methods are out of the way.

/** Keys that keep acting while they are held. Any other key acts once per press. */
const REPEATS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyQ', 'KeyE']);

const MARKS = [['\u031b', 'KeyW'], ['\u0306', 'KeyW'], ['\u0301', 'KeyS'], ['\u0300', 'KeyF'], ['\u0309', 'KeyR'], ['\u0303', 'KeyX'], ['\u0323', 'KeyJ']];

/**
 * On a Mac, Telex programs swallow the key that was pressed and send the finished letter as key code 0, which browsers
 * report as KeyA: W arrives as "ư" on KeyA and would turn the aim.
 * @returns the key that was really pressed, null when it cannot be told, undefined when nothing was changed
 */
export function typedKey({ code, key = '' }) {
  if (code !== 'KeyA') return undefined;
  const text = key.normalize('NFD').toLowerCase();
  if (/^[b-pr-z]$/.test(text)) return `Key${text.toUpperCase()}`; // A types "a", or "q" on a French keyboard
  if (text.includes('đ')) return 'KeyD';
  const mark = MARKS.find(([m]) => text.includes(m));
  if (mark) return mark[1];
  const hat = text.match(/([aeo])\u0302/);
  if (hat) return `Key${hat[1].toUpperCase()}`;
  return text.length > 1 && /^[a-z]+$/.test(text) ? null : undefined; // a whole word sent at once
}

/** @returns the code of the key to act on, or null when the press is not meant for the game */
export function gameKey(e) {
  if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return null; // Cmd+S saves the page; it does not step back
  const typed = typedKey(e);
  if (typed !== undefined) return typed;
  if (e.repeat && !REPEATS.has(e.code) && e.code !== 'Space') return null; // held down, V would sit down and get up without end
  return e.code;
}
