import test from 'node:test';
import assert from 'node:assert/strict';
import { gameKey, typedKey } from '../js/keys.js';

const press = (code, key = code.slice(3).toLowerCase(), more = {}) => gameKey({ code, key, ...more });

test('T-012.AC20 plain letters reach the game as they are, whatever the case or layout', () => {
  for (const c of 'QWERASDFV') {
    assert.equal(press(`Key${c}`), `Key${c}`);
    assert.equal(press(`Key${c}`, c), `Key${c}`);
  }
  assert.equal(press('KeyA', 'q'), 'KeyA'); // French
  assert.equal(press('KeyA', 'ф'), 'KeyA'); // Russian
});

test('T-012.AC20 a key held down acts once, except those that move something step by step', () => {
  for (const c of 'RVCBTGMLXFWASD') assert.equal(press(`Key${c}`, undefined, { repeat: true }), null, c);
  for (const code of ['KeyQ', 'KeyE', 'ArrowLeft', 'ArrowDown']) assert.equal(press(code, code, { repeat: true }), code);
});

test('T-012.AC20 shortcuts of the browser and the system are not moves', () => {
  for (const m of ['metaKey', 'ctrlKey', 'altKey', 'isComposing']) assert.equal(press('KeyA', 'a', { [m]: true }), null, m);
});

test('T-012.AC20 Telex: the finished letter on key code 0 is the key that was pressed', () => {
  for (const [key, code] of [['ư', 'KeyW'], ['Ư', 'KeyW'], ['ă', 'KeyW'], ['w', 'KeyW'], ['á', 'KeyS'], ['à', 'KeyF'], ['ả', 'KeyR'], ['ê', 'KeyE'], ['â', 'KeyA'], ['đ', 'KeyD'], ['s', 'KeyS']]) {
    assert.equal(press('KeyA', key), code, key);
  }
  assert.equal(press('KeyA', 'was'), null); // a whole word sent again: nobody knows which key it was
  assert.equal(typedKey({ code: 'KeyA', key: 'a' }), undefined);
  assert.equal(typedKey({ code: 'KeyW', key: 'w' }), undefined);
});
