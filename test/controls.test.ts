// 7d controls: the wheel reader (mouse vs trackpad, pinch, Option + scroll) on recorded event
// shapes, and the raider bands the N key steps through.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readWheel, type WheelIn, type WheelSeen } from '../src/game/wheel.ts';
import { raidBands } from '../src/game/raidBands.ts';
import { field, keepCentre, band } from '../tools/squad-check.ts';
import { addRaider } from '../src/sim/state.ts';

const ev = (p: Partial<WheelIn>): WheelIn => ({ deltaX: 0, deltaY: 0, deltaMode: 0, ctrlKey: false, altKey: false, shiftKey: false, ...p });

test('7d wheel: a mouse wheel zooms until a trackpad shows itself', () => {
  const seen: WheelSeen = { trackpad: false };
  // Windows mouse notch (100 px), Mac mouse (fractional), Firefox lines.
  for (const e of [ev({ deltaY: 100 }), ev({ deltaY: -4.000244 }), ev({ deltaY: 3, deltaMode: 1 })]) assert.equal(readWheel(e, 'auto', seen).kind, 'zoom');
  assert.equal(seen.trackpad, false);
  // Shift + wheel on a mouse scrolls sideways: not a trackpad.
  readWheel(ev({ deltaX: 100, shiftKey: true }), 'auto', seen);
  assert.equal(seen.trackpad, false);
  // Zooming in is a factor under 1 (wheel up = negative delta).
  const a = readWheel(ev({ deltaY: -100 }), 'auto', seen);
  assert.ok(a.kind === 'zoom' && a.factor < 1);
});

test('7d wheel: a pinch zooms and marks a trackpad; then two fingers pan', () => {
  const seen: WheelSeen = { trackpad: false };
  const p = readWheel(ev({ deltaY: -3.2, ctrlKey: true }), 'auto', seen);
  assert.ok(p.kind === 'zoom' && p.factor < 1 && p.factor > 0.9, JSON.stringify(p));
  assert.equal(seen.trackpad, true);
  const s = readWheel(ev({ deltaY: 6, deltaX: -2 }), 'auto', seen);
  assert.deepEqual(s, { kind: 'pan', dx: -2, dy: 6 });
  // Ctrl + mouse wheel (a big notch) zooms at the mouse's rate, not the pinch's.
  const c = readWheel(ev({ deltaY: 100, ctrlKey: true }), 'auto', { trackpad: false });
  assert.ok(c.kind === 'zoom' && Math.abs(c.factor - Math.exp(0.15)) < 1e-9);
});

test('7d wheel: a sideways two-finger scroll marks a trackpad; Option turns; the setting wins', () => {
  const seen: WheelSeen = { trackpad: false };
  assert.equal(readWheel(ev({ deltaX: 3, deltaY: 1 }), 'auto', seen).kind, 'pan');
  assert.equal(seen.trackpad, true);
  assert.deepEqual(readWheel(ev({ deltaX: 5, deltaY: -2, altKey: true }), 'auto', seen), { kind: 'turn', dx: 5, dy: -2 });
  assert.equal(readWheel(ev({ deltaY: 5 }), 'zoom', seen).kind, 'zoom', 'zoom setting: scrolling zooms even on a trackpad');
  assert.equal(readWheel(ev({ deltaY: 100 }), 'pan', { trackpad: false }).kind, 'pan', 'pan setting: even a mouse wheel pans');
  assert.equal(readWheel(ev({ deltaY: -2, ctrlKey: true }), 'pan', seen).kind, 'zoom', 'a pinch always zooms');
});

test('7d bands: raiders grouped, nearest the keep first; bandits and soldiers left out', () => {
  const s = field(1);
  const [kx, kz] = keepCentre(s);
  band(s, 6, kx + 120, kz);
  band(s, 4, kx - 50, kz + 10);
  band(s, 3, kx, kz - 200);
  const bandit = addRaider(s, kx + 30, kz + 30, 30, -1);
  bandit.camp = 3;
  const bands = raidBands(s.units, kx, kz);
  assert.deepEqual(bands.map((b) => b.n), [4, 6, 3]);
  assert.ok(Math.abs(bands[0]!.x - (kx - 50)) < 4 && Math.abs(bands[0]!.z - (kz + 10)) < 4);
  assert.ok(bands[0]!.d < bands[1]!.d && bands[1]!.d < bands[2]!.d);
  assert.deepEqual(raidBands([], kx, kz), []);
});
