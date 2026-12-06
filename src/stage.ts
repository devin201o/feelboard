// Stage: draws objects, their chip rigs (wires + readout), and routes pointer input to the engine.
import type { Obj } from './model';
import { chipText, type Acc, type Pt } from './chips';
import { engine, type Frame } from './engine';
import { chipsOf, emit, onChange, select, state } from './scene';

const SETTLE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
export const ghostRelease = new Set(['hold', 'pull', 'map']);

interface View { el: HTMLElement; rig: HTMLElement; readout: HTMLElement; rows: HTMLElement; last: string }
const views = new Map<string, View>();
const tags = new Map<string, HTMLElement>(); // chip id → tag, keyed so swaps animate

let stage: HTMLElement;
let layer: HTMLElement;

export const toStage = (cx: number, cy: number): Pt => {
  const r = stage.getBoundingClientRect();
  return { x: cx - r.left, y: cy - r.top };
};
export const stageContains = (cx: number, cy: number) => {
  const r = stage.getBoundingClientRect();
  return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom;
};
export const objAt = (cx: number, cy: number) => (stageContains(cx, cy) ? engine.hitTest(toStage(cx, cy), 10) : undefined);

export function mountStage(root: HTMLElement) {
  stage = root;
  layer = document.createElement('div');
  layer.className = 'layer';
  stage.append(layer);
  onChange(sync);
  sync();
  engine.start(paint);

  const pt = (e: PointerEvent) => toStage(e.clientX, e.clientY);
  stage.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('.tag')) return;
    if (e.shiftKey) return editPointer(e);
    stage.setPointerCapture(e.pointerId); // keep pull/drag alive outside the window
    engine.dispatch('down', pt(e));
  });
  window.addEventListener('pointermove', (e) => engine.dispatch('move', pt(e)));
  window.addEventListener('pointerup', (e) => engine.dispatch('up', pt(e)));
  window.addEventListener('pointercancel', (e) => engine.dispatch('cancel', pt(e)));
  window.addEventListener('blur', () => engine.dispatch('cancel', { x: -1e6, y: -1e6 }));
  document.documentElement.addEventListener('pointerleave', (e) => { if (!e.buttons) engine.dispatch('cancel', pt(e)); });
}

/** Shift-click selects; shift-drag moves the object. */
function editPointer(e: PointerEvent) {
  const p0 = toStage(e.clientX, e.clientY);
  const obj = engine.hitTest(p0);
  select(obj?.id ?? null);
  if (!obj) return;
  const o0 = { x: obj.x, y: obj.y };
  engine.paused = true;
  const move = (ev: PointerEvent) => {
    const p = toStage(ev.clientX, ev.clientY);
    obj.x = Math.round(o0.x + p.x - p0.x);
    obj.y = Math.round(o0.y + p.y - p0.y);
  };
  const up = () => {
    engine.paused = false;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    emit('settings');
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}

function sync() {
  const objs = state.scene.objects;
  const live = new Set(objs.flatMap((o) => o.behaviours.flatMap((b) => chipsOf(b).map((c) => c.id))));

  // Chips that left the scene fade out where they stood.
  for (const [id, tag] of tags) {
    if (live.has(id)) continue;
    tags.delete(id);
    if (!tag.isConnected) continue;
    const r = tag.getBoundingClientRect(), s = stage.getBoundingClientRect();
    Object.assign(tag.style, { position: 'absolute', left: `${r.left - s.left}px`, top: `${r.top - s.top}px` });
    layer.append(tag);
    tag.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(6px)' }], { duration: 240, easing: SETTLE }).finished.then(() => tag.remove());
  }

  for (const [id, v] of views) {
    if (objs.some((o) => o.id === id)) continue;
    v.el.remove(); v.rig.remove(); views.delete(id);
  }

  for (const obj of objs) {
    let v = views.get(obj.id);
    if (!v) {
      const el = h('div', 'obj');
      const rig = h('div', 'rig');
      const readout = h('div', 'readout');
      const rows = h('div', 'rows');
      rig.append(readout, rows);
      layer.append(el, rig);
      v = { el, rig, readout, rows, last: '' };
      views.set(obj.id, v);
    }
    v.el.classList.toggle('sel', state.selected === obj.id);
    v.el.dataset.id = obj.id;

    v.rows.replaceChildren(...obj.behaviours.map((b) => {
      const row = h('div', 'row');
      row.dataset.b = b.id;
      const ghost = (label: string) => h('span', 'tag ghost', label);
      const items: HTMLElement[] = [];
      const add = (c: typeof b.trigger) => c && items.push(tagFor(obj, c.id, chipText(c)));
      if (b.trigger) add(b.trigger); else items.push(ghost('trigger'));
      if (b.drive) add(b.drive); else items.push(ghost('drive'));
      if (b.effects.length) b.effects.forEach(add); else items.push(ghost('effect'));
      if (b.release) add(b.release); else if (b.drive && ghostRelease.has(b.drive.type)) items.push(ghost('release'));
      add(b.feel);
      b.rules.forEach(add);
      row.append(...items);
      return row;
    }));
  }
}

function tagFor(obj: Obj, chipId: string, text: string) {
  let t = tags.get(chipId);
  if (!t) {
    t = h('span', 'tag');
    t.onclick = () => select(obj.id, chipId);
    tags.set(chipId, t);
    t.animate(
      [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1.08)', opacity: 1, offset: 0.6 }, { transform: 'scale(1)', opacity: 1 }],
      { duration: 300, easing: SETTLE },
    );
  }
  t.textContent = text;
  t.classList.toggle('sel', state.selectedChip === chipId);
  return t;
}

function paint(obj: Obj, f: Frame) {
  const v = views.get(obj.id);
  if (!v) return;
  const key = paintBox(v.el, obj, f.acc, v.last);
  if (key !== v.last) {
    v.last = key;
    const a = f.acc;
    v.rig.style.transform = `translate(${obj.x + a.dx}px, ${obj.y + a.dy + Math.max(2, obj.h + a.dh) + 8}px)`;
  }
  const txt = f.progress == null ? '' : `progress ${f.progress.toFixed(2)}`;
  if (v.readout.textContent !== txt) v.readout.textContent = txt;
  v.readout.classList.toggle('live', f.active.size > 0);
  for (const row of v.rows.children as HTMLCollectionOf<HTMLElement>) row.classList.toggle('live', f.active.has(row.dataset.b!));
}

/** Writes an object's visual state to its element. Skips the DOM write if `last` (returned key) is unchanged. */
export function paintBox(el: HTMLElement, obj: Obj, a: Acc, last = '') {
  const x = obj.x + a.dx, y = obj.y + a.dy, w = Math.max(2, obj.w + a.dw), hh = Math.max(2, obj.h + a.dh);
  const key = [x, y, w, hh, a.rot, a.opacity, a.stroke, a.fill].map((n) => n.toFixed(2)).join();
  if (key === last) return key;
  const s = el.style;
  s.transform = `translate(${x}px, ${y}px) rotate(${a.rot}deg)`;
  s.width = `${w}px`;
  s.height = `${hh}px`;
  s.opacity = String(Math.max(0, Math.min(1, a.opacity)));
  s.borderColor = a.stroke ? `color-mix(in srgb, var(--hot) ${a.stroke * 100}%, var(--ink))` : '';
  s.backgroundColor = a.fill ? `rgb(255 90 31 / ${0.38 * a.fill})` : '';
  return key;
}

/** Outline pulse in --hot when a chip lands on an object. */
export function pulse(objId: string) {
  const el = views.get(objId)?.el;
  if (!el) return;
  const p = h('div', 'pulse');
  el.append(p);
  p.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.25)' }], { duration: 420, easing: SETTLE }).finished.then(() => p.remove());
}

export function setDropping(on: boolean, hoverId: string | null = null) {
  stage.classList.toggle('dropping', on);
  for (const [id, v] of views) v.el.classList.toggle('drop-hover', on && id === hoverId);
}

export function h(tag: string, cls = '', text = '') {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
}
