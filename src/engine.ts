// Runs behaviours: pointer events → triggers → drives → progress → effects → paint.
// Drives only produce progress; effects only read it.
import type { Behaviour, Obj } from './model';
import { chips, num, type Acc, type Ctx, type Pt, type Runtime, type Settings } from './chips';
import { easings, springStep } from './spring';
import { state } from './scene';

export interface Frame { acc: Acc; readout: string; active: Set<string> }
type Paint = (obj: Obj, f: Frame) => void;

const rts = new Map<string, Runtime>();
const seen = new Map<string, { trig?: string; drive?: string }>();
export const frames = new Map<string, Frame>(); // last painted frame per object (for hit tests)
const lastActive = new Map<string, string>(); // obj id → behaviour id shown in readout
export const engine = { paused: false };

const FEEL: Settings = { duration: 300, easing: 'settle', stiffness: 300, bounce: 0.2, delay: 0 };
const feelOf = (b: Behaviour) => b.feel?.settings ?? FEEL;

function rtOf(b: Behaviour): Runtime {
  let rt = rts.get(b.id);
  if (!rt) {
    rt = { p: 0, v: 0, mode: 'idle', from: 0, to: 0, t0: 0, dur: 0, then: null, friction: 4, active: false, samples: [], ch: {}, trig: {}, drv: {} };
    rts.set(b.id, rt);
  }
  // Swapping a trigger or drive chip resets its scratch state and eases home.
  const s = seen.get(b.id), now = { trig: b.trigger?.id, drive: b.drive?.id };
  if (s && (s.trig !== now.trig || s.drive !== now.drive)) {
    clearTimeout(rt.trig.t);
    rt.trig = {}; rt.drv = {}; rt.ch = {}; rt.active = false; rt.then = null;
    animateTo(rt, b, 0);
  }
  seen.set(b.id, now);
  return rt;
}

function animateTo(rt: Runtime, b: Behaviour, target: number, opts: { delay?: boolean; then?: number | null } = {}) {
  const f = feelOf(b);
  rt.then = opts.then ?? null;
  rt.from = rt.p;
  rt.to = target;
  rt.t0 = performance.now() + (opts.delay ? num(f, 'delay') : 0);
  if (f.easing === 'spring') rt.mode = 'spring';
  else {
    rt.mode = 'tween';
    rt.dur = Math.max(1, num(f, 'duration') * Math.min(1, Math.abs(target - rt.p)));
  }
}

function ctx(obj: Obj, b: Behaviour, rt: Runtime, s: Settings, pt: Pt): Ctx {
  const c: Ctx = {
    rt, s, pt,
    center: { x: obj.x + obj.w / 2, y: obj.y + obj.h / 2 },
    rule: (type) => b.rules.find((r) => r.type === type)?.settings,
    animateTo: (t, o) => animateTo(rt, b, t, o),
    set(p) {
      const t = performance.now();
      rt.mode = 'direct';
      rt.p = p;
      rt.samples.push([t, p]);
      while (rt.samples.length > 2 && t - rt.samples[0][0] > 100) rt.samples.shift();
    },
    release() {
      const [t0, p0] = rt.samples[0] ?? [0, rt.p];
      const dt = (performance.now() - t0) / 1000;
      rt.v = rt.mode === 'direct' && dt > 0.001 ? (rt.p - p0) / dt : rt.v;
      rt.samples = [];
      const r = b.release ?? { type: 'snapback', settings: {} };
      chips[r.type].release!(ctx(obj, b, rt, r.settings, pt));
    },
    fling(friction) { rt.mode = 'fling'; rt.friction = friction; },
    channel(name, v) { rt.ch[name] = v; },
  };
  return c;
}

// ── input ───────────────────────────────────────────────

/** Topmost object whose current visual rect (plus margin) contains pt. */
function inRect(obj: Obj, pt: Pt, m: number) {
  const a = frames.get(obj.id)?.acc;
  const x = obj.x + (a?.dx ?? 0), y = obj.y + (a?.dy ?? 0);
  const w = obj.w + (a?.dw ?? 0), h = obj.h + (a?.dh ?? 0);
  return pt.x >= x - m && pt.x <= x + w + m && pt.y >= y - m && pt.y <= y + h + m;
}
export const hitTest = (pt: Pt, m = 0) => [...state.scene.objects].reverse().find((o) => inRect(o, pt, m));

export function dispatch(type: 'down' | 'move' | 'up' | 'cancel', pt: Pt) {
  if (engine.paused && type !== 'cancel') return;
  const top = hitTest(pt)?.id;
  for (const obj of state.scene.objects) {
    for (const b of obj.behaviours) {
      const rt = rtOf(b);
      const drive = b.drive && chips[b.drive.type].drive;
      const dctx = () => ctx(obj, b, rt, b.drive!.settings, pt);
      if (b.trigger) {
        chips[b.trigger.type].trigger!(
          { type, pt, hit: (m) => inRect(obj, pt, m) && (m > 0 || top === obj.id) },
          rt.trig, b.trigger.settings,
          {
            active: rt.active,
            start(at) {
              if (rt.active) return;
              rt.active = true;
              lastActive.set(obj.id, b.id);
              if (drive) drive.start(ctx(obj, b, rt, b.drive!.settings, at ?? pt));
            },
            end() {
              if (!rt.active) return;
              rt.active = false;
              drive?.end?.(dctx());
            },
          },
        );
      }
      if (rt.active && type === 'move') drive?.move?.(dctx());
    }
  }
}

// ── loop ────────────────────────────────────────────────

function tick(rt: Runtime, b: Behaviour, now: number, dt: number) {
  const f = feelOf(b);
  if (now < rt.t0) return; // delayed start
  if (rt.mode === 'tween') {
    const t = Math.min(1, (now - rt.t0) / rt.dur);
    const prev = rt.p;
    rt.p = rt.from + (rt.to - rt.from) * easings[String(f.easing)](t);
    rt.v = (rt.p - prev) / dt;
    if (t >= 1) done(rt, b);
  } else if (rt.mode === 'spring') {
    [rt.p, rt.v] = springStep(rt.p, rt.v, rt.to, num(f, 'stiffness'), num(f, 'bounce'), dt);
    if (Math.abs(rt.p - rt.to) < 0.001 && Math.abs(rt.v) < 0.01) done(rt, b);
  } else if (rt.mode === 'fling') {
    rt.v *= Math.exp(-rt.friction * dt);
    rt.p += rt.v * dt;
    if (Math.abs(rt.v) < 0.3) { rt.mode = 'spring'; rt.to = rt.p > 0.5 ? 1 : 0; } // settle under a spring
  }
  for (const r of b.rules) {
    const filter = chips[r.type].filter;
    if (filter) { const p = filter(rt.p, r.settings); if (p !== rt.p) { rt.p = p; rt.v = 0; } }
    chips[r.type].channels?.(rt.ch, r.settings);
  }
}

const channelValue = (rt: Runtime, ch: unknown) => (ch && ch !== 'progress' ? rt.ch[String(ch)] ?? 0 : rt.p);

function readout(rt: Runtime) {
  let t = `progress ${rt.p.toFixed(2)}`;
  if (rt.ch.angle != null) t += ` · angle ${rt.ch.angle.toFixed(2)}`;
  if (rt.ch.sliceIndex != null) t += ` · slice ${rt.ch.sliceIndex}`;
  return t;
}

function done(rt: Runtime, b: Behaviour) {
  rt.p = rt.to;
  rt.v = 0;
  rt.mode = 'idle';
  if (rt.then != null) { const t = rt.then; animateTo(rt, b, t); }
}

export function start(paint: Paint) {
  let last = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000) || 1 / 60;
    last = now;
    for (const obj of state.scene.objects) {
      const acc: Acc = { dx: 0, dy: 0, dw: 0, dh: 0, rot: 0, opacity: 1, stroke: 0, fill: 0 };
      const active = new Set<string>();
      for (const b of obj.behaviours) {
        const rt = rtOf(b);
        tick(rt, b, now, dt);
        if (rt.active || rt.mode !== 'idle') active.add(b.id);
        for (const e of b.effects) chips[e.type].apply!(channelValue(rt, e.settings.channel), e.settings, acc);
      }
      const shown = obj.behaviours.find((b) => b.id === lastActive.get(obj.id)) ?? obj.behaviours.find((b) => b.drive);
      const f: Frame = { acc, readout: shown ? readout(rtOf(shown)) : '', active };
      frames.set(obj.id, f);
      paint(obj, f);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
