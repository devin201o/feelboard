// The chip registry: every chip type, its category, settings schema and behaviour function.
// Adding a chip = one entry here. The inspector builds its controls from `settings`.
import type { Category, ChipInstance, SettingValue } from './model';

export type Settings = Record<string, SettingValue>;
export type SettingSchema =
  | { kind: 'number'; min: number; max: number; step: number; default: number; unit?: string }
  | { kind: 'enum'; options: string[]; default: string };

export interface Pt { x: number; y: number }

/** Per-behaviour runtime state, owned by the engine. Never serialised. */
export interface Runtime {
  p: number; // progress
  v: number; // progress per second
  mode: 'idle' | 'tween' | 'spring' | 'direct' | 'fling';
  from: number; to: number; t0: number; dur: number;
  then: number | null; // target queued after the current animation finishes
  friction: number;
  active: boolean; // trigger currently held
  samples: [number, number][]; // recent (time, p) for release velocity
  ch: Record<string, number>; // extra channels a drive emits besides progress (angle, slice…)
  trig: Record<string, any>; // trigger scratch state
  drv: Record<string, any>; // drive scratch state
}

/** What drives and releases can do. */
export interface Ctx {
  rt: Runtime;
  s: Settings; // this chip's settings
  pt: Pt; // pointer, stage coords
  center: Pt; // object's resting centre
  rule(type: string): Settings | undefined;
  animateTo(target: number, opts?: { delay?: boolean; then?: number | null }): void;
  set(p: number): void; // progress follows input directly
  channel(name: string, v: number): void; // publish another value (e.g. angle) next to progress
  release(): void; // run the behaviour's release chip
  fling(friction: number): void;
}

export interface TrigEvent { type: 'down' | 'move' | 'up' | 'cancel'; pt: Pt; hit(margin: number): boolean }
export interface TrigApi { active: boolean; start(at?: Pt): void; end(): void }

/** Accumulated visual output of all effects on one object. */
export interface Acc { dx: number; dy: number; dw: number; dh: number; rot: number; opacity: number; stroke: number; fill: number }

export interface ChipDef {
  category: Category;
  label: string;
  hint: string; // one-line feed-forward shown on hover
  settings: Record<string, SettingSchema>;
  summary?(s: Settings): string; // short text on the chip, e.g. "resize x +80"
  trigger?(ev: TrigEvent, st: Record<string, any>, s: Settings, api: TrigApi): void;
  drive?: { start(c: Ctx): void; move?(c: Ctx): void; end?(c: Ctx): void };
  release?(c: Ctx): void;
  apply?(p: number, s: Settings, acc: Acc): void;
  filter?(p: number, s: Settings): number;
  channels?(ch: Record<string, number>, s: Settings): void; // rules that derive channels
}

export const num = (s: Settings, k: string) => Number(s[k]);
const str = (s: Settings, k: string) => String(s[k]);
const n = (def: number, min: number, max: number, step = 1, unit?: string): SettingSchema => ({ kind: 'number', min, max, step, default: def, unit });
const e = (options: string[], def = options[0]): SettingSchema => ({ kind: 'enum', options, default: def });
const mapInput = (c: Ctx) => {
  const dx = c.pt.x - c.center.x, dy = c.pt.y - c.center.y;
  c.set(str(c.s, 'input') === 'angle'
    ? (Math.atan2(dy, dx) / (2 * Math.PI) + 1) % 1
    : 1 - Math.min(1, Math.hypot(dx, dy) / num(c.s, 'radius')));
};
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

export const chips: Record<string, ChipDef> = {
  // ── triggers ─────────────────────────────────────────────
  hover: {
    category: 'trigger', label: 'hover', hint: "starts when the pointer enters, ends when it leaves. reach widens the zone.",
    settings: { reach: n(0, 0, 300, 5, 'px') },
    summary: (s) => (num(s, 'reach') ? `hover +${num(s, 'reach')}` : 'hover'),
    trigger(ev, _st, s, api) {
      const inside = ev.type !== 'cancel' && ev.hit(num(s, 'reach'));
      if (inside && !api.active) api.start();
      else if (!inside && api.active) api.end();
    },
  },
  press: {
    category: 'trigger', label: 'press', hint: "starts on pointer down, ends on release.", settings: {},
    trigger(ev, _st, _s, api) {
      if (ev.type === 'down' && ev.hit(0)) api.start();
      else if ((ev.type === 'up' || ev.type === 'cancel') && api.active) api.end();
    },
  },
  click: {
    category: 'trigger', label: 'click', hint: "fires once on press and release without moving.", settings: {},
    trigger(ev, st, _s, api) {
      if (ev.type === 'down') st.d = ev.hit(0) ? ev.pt : null;
      else if (ev.type === 'up' && st.d && ev.hit(0) && dist(st.d, ev.pt) < 6) { api.start(); api.end(); }
      if (ev.type === 'up' || ev.type === 'cancel') st.d = null;
    },
  },
  longpress: {
    category: 'trigger', label: 'long press', hint: "starts after holding still for the duration.",
    settings: { duration: n(500, 150, 2000, 50, 'ms') },
    summary: (s) => `long press ${num(s, 'duration')}ms`,
    trigger(ev, st, s, api) {
      const clear = () => { clearTimeout(st.t); st.t = 0; };
      if (ev.type === 'down' && ev.hit(0)) {
        st.p = ev.pt;
        st.t = setTimeout(() => { st.t = 0; api.start(st.p); }, num(s, 'duration'));
      } else if (ev.type === 'move' && st.t && dist(st.p, ev.pt) > 8) clear();
      else if (ev.type === 'up' || ev.type === 'cancel') { clear(); if (api.active) api.end(); }
    },
  },
  drag: {
    category: 'trigger', label: 'drag', hint: "starts once the pressed pointer moves.", settings: {},
    trigger(ev, st, _s, api) {
      if (ev.type === 'down') st.d = ev.hit(0) ? ev.pt : null;
      else if (ev.type === 'move' && st.d && !api.active && dist(st.d, ev.pt) > 3) api.start(st.d);
      else if (ev.type === 'up' || ev.type === 'cancel') { st.d = null; if (api.active) api.end(); }
    },
  },
  // FUTURE: triggers 'event' (another object's start/end — child items listening to a parent menu),
  //   'key', 'scroll', 'timer'. Same trigger() signature; cross-object events need the engine to broadcast.

  // ── drives: each one only produces progress 0..1 ─────────
  play: {
    category: 'drive', label: 'play', hint: "runs 0→1 by itself over the feel duration.",
    settings: { end: e(['return', 'stay']) },
    summary: (s) => (str(s, 'end') === 'return' ? 'play ↺' : 'play'),
    drive: {
      start(c) { c.rt.p = 0; c.animateTo(1, { delay: true, then: str(c.s, 'end') === 'return' ? 0 : null }); },
    },
  },
  hold: {
    category: 'drive', label: 'hold', hint: "goes to 1 while the trigger lasts, reverses after.", settings: {},
    drive: { start(c) { c.animateTo(1, { delay: true }); }, end(c) { c.release(); } },
  },
  pull: {
    category: 'drive', label: 'pull', hint: "progress follows the pointer 1:1 along an axis.",
    settings: { axis: e(['x', '-x', 'y', '-y']), distance: n(200, 20, 600, 5, 'px') },
    summary: (s) => `pull ${str(s, 'axis')}`,
    drive: {
      start(c) { c.rt.drv.o = c.pt; c.rt.drv.p0 = c.rt.p; c.rt.drv.locked = !c.rule('axislock'); c.set(c.rt.p); },
      move(c) {
        const d = c.rt.drv, ax = str(c.s, 'axis');
        const dx = c.pt.x - d.o.x, dy = c.pt.y - d.o.y;
        const lock = c.rule('axislock');
        if (lock && !d.locked) {
          if (Math.hypot(dx, dy) < num(lock, 'slop')) return;
          // Commit to the dominant axis; if it is not ours, ignore this gesture.
          d.locked = (Math.abs(dx) > Math.abs(dy)) === ax.endsWith('x') ? 1 : -1;
        }
        if (d.locked === -1) return;
        const delta = ax === 'x' ? dx : ax === '-x' ? -dx : ax === 'y' ? dy : -dy;
        c.set(d.p0 + delta / num(c.s, 'distance'));
      },
      end(c) { c.release(); },
    },
  },
  map: {
    category: 'drive', label: 'map', hint: "progress follows distance or angle from the centre.",
    settings: { input: e(['distance', 'angle']), radius: n(150, 20, 600, 5, 'px') },
    summary: (s) => `map ${str(s, 'input')}`,
    drive: { start: mapInput, move: mapInput,
      end(c) { c.release(); },
    },
  },
  step: {
    category: 'drive', label: 'step', hint: "each trigger moves to the next step, then cycles.",
    settings: { steps: n(2, 2, 8) },
    summary: (s) => `step ${num(s, 'steps')}`,
    drive: {
      start(c) {
        const k = num(c.s, 'steps');
        c.rt.drv.i = ((c.rt.drv.i ?? 0) + 1) % k;
        c.animateTo(c.rt.drv.i / (k - 1), { delay: true });
      },
    },
  },

  gesture: {
    category: 'drive', label: 'gesture', hint: "anchors at the press point. progress = distance out, angle = direction.",
    settings: { arc: e(['half', 'full']), radius: n(150, 30, 400, 5, 'px') },
    summary: (s) => `gesture ${str(s, 'arc')}`,
    drive: {
      start(c) { c.rt.drv.a = c.pt; c.set(0); },
      move(c) {
        const dx = c.pt.x - c.rt.drv.a.x, dy = c.pt.y - c.rt.drv.a.y, d = Math.hypot(dx, dy);
        c.set(Math.min(1, d / num(c.s, 'radius')));
        const dz = c.rule('deadzone');
        if (dz && d < num(dz, 'px')) return; // ignore jitter near the anchor
        let a = Math.atan2(dy, dx); // -π..π, y down
        if (str(c.s, 'arc') === 'half') {
          if (a < 0) a = dx >= 0 ? 0 : Math.PI; // clamp to the lower half
          c.channel('angle', (Math.PI - a) / Math.PI); // 0 = left … 1 = right
        } else c.channel('angle', (a / (2 * Math.PI) + 1) % 1); // 0 = east, clockwise
      },
      end(c) { c.release(); },
    },
  },

  // ── effects: read progress, write to the accumulator ─────
  resize: {
    category: 'effect', label: 'resize', hint: "grows width / height by amount, from an anchor side.",
    settings: {
      axis: e(['x', 'y', 'both']),
      anchorX: e(['left', 'center', 'right']),
      anchorY: e(['top', 'center', 'bottom']),
      amount: n(80, -200, 400, 5, 'px'),
    },
    summary: (s) => `resize ${str(s, 'axis')} ${num(s, 'amount') >= 0 ? '+' : ''}${num(s, 'amount')}`,
    apply(p, s, acc) {
      const a = num(s, 'amount') * p, ax = str(s, 'axis');
      const k = (anchor: string) => (anchor === 'center' ? 0.5 : anchor === 'right' || anchor === 'bottom' ? 1 : 0);
      if (ax !== 'y') { acc.dw += a; acc.dx -= a * k(str(s, 'anchorX')); }
      if (ax !== 'x') { acc.dh += a; acc.dy -= a * k(str(s, 'anchorY')); }
    },
  },
  move: {
    category: 'effect', label: 'move', hint: "shifts the object by dx, dy.",
    settings: { dx: n(100, -600, 600, 5, 'px'), dy: n(0, -600, 600, 5, 'px') },
    summary: (s) => `move ${num(s, 'dx')},${num(s, 'dy')}`,
    apply(p, s, acc) { acc.dx += num(s, 'dx') * p; acc.dy += num(s, 'dy') * p; },
  },
  rotate: {
    category: 'effect', label: 'rotate', hint: "turns the object by degrees.",
    settings: { degrees: n(45, -360, 360, 5, '°') },
    summary: (s) => `rotate ${num(s, 'degrees')}°`,
    apply(p, s, acc) { acc.rot += num(s, 'degrees') * p; },
  },
  fade: {
    category: 'effect', label: 'fade', hint: "changes opacity from → to.",
    settings: { from: n(1, 0, 1, 0.05), to: n(0.2, 0, 1, 0.05) },
    summary: (s) => `fade ${num(s, 'from')}→${num(s, 'to')}`,
    apply(p, s, acc) { acc.opacity *= num(s, 'from') + (num(s, 'to') - num(s, 'from')) * p; },
  },
  color: {
    category: 'effect', label: 'color', hint: "outline / fill goes from white to orange.",
    settings: { target: e(['both', 'outline', 'fill']) },
    apply(p, s, acc) {
      const t = str(s, 'target');
      if (t !== 'fill') acc.stroke = Math.max(acc.stroke, p);
      if (t !== 'outline') acc.fill = Math.max(acc.fill, p);
    },
  },

  // ── releases: what happens when the trigger ends ─────────
  snapback: { category: 'release', label: 'snap back', hint: "returns to 0 when the trigger ends.", settings: {}, release(c) { c.animateTo(0); } },
  stay: { category: 'release', label: 'stay', hint: "freezes where it is when the trigger ends.", settings: {}, release(c) { c.rt.mode = 'idle'; c.rt.v = 0; } },
  nearest: {
    category: 'release', label: 'snap to nearest', hint: "finishes past the threshold, otherwise returns.",
    settings: { threshold: n(0.5, 0.05, 0.95, 0.05) },
    summary: (s) => `nearest @${num(s, 'threshold')}`,
    release(c) { c.animateTo(c.rt.p >= num(c.s, 'threshold') ? 1 : 0); },
  },
  fling: {
    category: 'release', label: 'fling', hint: "keeps the release speed, then springs to the nearest end.",
    settings: { friction: n(4, 0.5, 20, 0.5) },
    release(c) { c.fling(num(c.s, 'friction')); },
  },

  // ── feel ─────────────────────────────────────────────────
  feel: {
    category: 'feel', label: 'feel', hint: "timing for every animation: duration, easing or spring, delay.",
    settings: {
      duration: n(300, 50, 2000, 10, 'ms'),
      easing: e(['settle', 'linear', 'ease-out', 'spring']),
      stiffness: n(300, 20, 1000, 10),
      bounce: n(0.2, 0, 0.9, 0.05),
      delay: n(0, 0, 1000, 10, 'ms'),
    },
    summary: (s) => (str(s, 'easing') === 'spring' ? `spring ${num(s, 'stiffness')}` : `${str(s, 'easing')} ${num(s, 'duration')}ms`),
  },

  // ── rules ────────────────────────────────────────────────
  clamp: {
    category: 'rule', label: 'clamp', hint: "keeps progress between min and max.",
    settings: { min: n(0, -1, 1, 0.05), max: n(1, 0, 2, 0.05) },
    summary: (s) => `clamp ${num(s, 'min')}–${num(s, 'max')}`,
    filter: (p, s) => Math.min(num(s, 'max'), Math.max(num(s, 'min'), p)),
  },
  quantize: {
    category: 'rule', label: 'quantize', hint: "splits angle into n slices; effects can read the slice.",
    settings: { slices: n(4, 2, 12) },
    summary: (s) => `quantize ${num(s, 'slices')}`,
    channels(ch, s) {
      if (ch.angle == null) return;
      const k = num(s, 'slices');
      ch.sliceIndex = Math.min(k - 1, Math.floor(ch.angle * k));
      ch.slice = ch.sliceIndex / (k - 1);
    },
  },
  deadzone: {
    category: 'rule', label: 'dead zone', hint: "near the anchor, direction is ignored. read by gesture.",
    settings: { px: n(12, 0, 60, 1, 'px') },
    summary: (s) => `dead zone ${num(s, 'px')}`,
  },
  axislock: {
    category: 'rule', label: 'axis lock', hint: "pull only engages if the gesture's main direction matches its axis.",
    settings: { slop: n(6, 2, 30, 1, 'px') }, // read by the pull drive
  },
  // FUTURE: condition chips (category 'rule' or a new 'condition'), e.g. angle range {from, to}
  //   checked against the gesture before trigger start; would add a `gate?(ev, s)` hook.
};

// Every effect can read progress or another channel the drive / rules publish.
for (const d of Object.values(chips)) if (d.category === 'effect') d.settings.channel = e(['progress', 'angle', 'slice']);

export const categories: Category[] = ['trigger', 'drive', 'effect', 'release', 'feel', 'rule'];

export const defaultsOf = (type: string): Settings =>
  Object.fromEntries(Object.entries(chips[type].settings).map(([k, sch]) => [k, sch.default]));

export const chipText = (c: ChipInstance) => {
  const t = chips[c.type].summary?.(c.settings) ?? chips[c.type].label;
  const ch = c.settings.channel;
  return ch && ch !== 'progress' ? `${t} @${ch}` : t;
};
