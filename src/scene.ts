// Scene state + the few edits the editor makes. Single source of truth; views subscribe.
import type { Behaviour, ChipInstance, Obj, Scene } from './model';
import { chips, defaultsOf } from './chips';

export type Change = 'structure' | 'settings' | 'selection';

export const state = {
  scene: { version: 1, objects: [] } as Scene,
  selected: null as string | null, // object id
  selectedChip: null as string | null, // chip id
};

const listeners: ((c: Change) => void)[] = [];
export const onChange = (fn: (c: Change) => void) => listeners.push(fn);
export const emit = (c: Change) => listeners.forEach((fn) => fn(c));

export const uid = () => Math.random().toString(36).slice(2, 8);
export const findObj = (id: string | null) => state.scene.objects.find((o) => o.id === id);

export const newBehaviour = (): Behaviour => ({ id: uid(), effects: [], rules: [] });

export function select(objId: string | null, chipId: string | null = null) {
  state.selected = objId;
  state.selectedChip = chipId;
  emit('selection');
}

export function setScene(scene: Scene) {
  state.scene = scene;
  select(null);
  emit('structure');
}

export function addObject(x: number, y: number): Obj {
  const o: Obj = { id: uid(), kind: 'square', x: Math.round(x - 40), y: Math.round(y - 40), w: 80, h: 80, behaviours: [newBehaviour()] };
  state.scene.objects.push(o);
  emit('structure');
  return o;
}

export function removeObject(id: string) {
  state.scene.objects = state.scene.objects.filter((o) => o.id !== id);
  if (state.selected === id) select(null);
  emit('structure');
}

/** Slot a chip into the sentence by its category. Single slots replace; lists append. */
export function addChip(obj: Obj, type: string, b: Behaviour = obj.behaviours.at(-1) ?? newBehaviour()): ChipInstance {
  if (!obj.behaviours.includes(b)) obj.behaviours.push(b);
  const chip: ChipInstance = { id: uid(), type, settings: defaultsOf(type) };
  const cat = chips[type].category;
  if (cat === 'effect') b.effects.push(chip);
  else if (cat === 'rule') b.rules = [...b.rules.filter((r) => r.type !== type), chip];
  else b[cat] = chip;
  emit('structure');
  return chip;
}

export function removeChip(obj: Obj, chipId: string) {
  for (const b of obj.behaviours) {
    for (const k of ['trigger', 'drive', 'release', 'feel'] as const) if (b[k]?.id === chipId) delete b[k];
    b.effects = b.effects.filter((c) => c.id !== chipId);
    b.rules = b.rules.filter((c) => c.id !== chipId);
  }
  const isEmpty = (b: Behaviour) => !b.trigger && !b.drive && !b.release && !b.feel && !b.effects.length && !b.rules.length;
  if (obj.behaviours.length > 1) obj.behaviours = obj.behaviours.filter((b) => !isEmpty(b));
  if (state.selectedChip === chipId) state.selectedChip = null;
  emit('structure');
}

export const chipsOf = (b: Behaviour): ChipInstance[] =>
  [b.trigger, b.drive, ...b.effects, b.release, b.feel, ...b.rules].filter((c): c is ChipInstance => !!c);

// ── JSON in/out. Pasted text is untrusted: validate shape, types and ranges. ──

export const toJSON = () => JSON.stringify(state.scene, null, 2);

export function parseScene(text: string): Scene {
  const d = JSON.parse(text);
  const fail = (m: string): never => { throw new Error(m); };
  const isStr = (v: unknown): v is string => typeof v === 'string';
  const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  if (d?.version !== 1 || !Array.isArray(d.objects)) fail('expected { version: 1, objects: [] }');

  const chip = (c: any, cats: string[]): ChipInstance => {
    const def = chips[c?.type];
    if (!def || !cats.includes(def.category) || !isStr(c.id)) fail(`bad chip ${JSON.stringify(c?.type)}`);
    const settings = defaultsOf(c.type);
    for (const [k, sch] of Object.entries(def.settings)) {
      const v = c.settings?.[k];
      if (sch.kind === 'number' && isNum(v)) settings[k] = Math.min(sch.max, Math.max(sch.min, v));
      if (sch.kind === 'enum' && sch.options.includes(v)) settings[k] = v;
    }
    return { id: c.id, type: c.type, settings };
  };
  const opt = (c: any, cat: string) => (c == null ? undefined : chip(c, [cat]));

  return {
    version: 1,
    objects: d.objects.map((o: any): Obj => {
      if (!isStr(o?.id) || o.kind !== 'square' || ![o.x, o.y, o.w, o.h].every(isNum) || !Array.isArray(o.behaviours)) fail('bad object');
      const out: Obj = {
        id: o.id, kind: 'square', x: o.x, y: o.y, w: Math.max(4, o.w), h: Math.max(4, o.h),
        behaviours: o.behaviours.map((b: any): Behaviour => {
          if (!isStr(b?.id)) fail('bad behaviour');
          const r: Behaviour = { id: b.id, effects: (b.effects ?? []).map((c: any) => chip(c, ['effect'])), rules: (b.rules ?? []).map((c: any) => chip(c, ['rule'])) };
          for (const k of ['trigger', 'drive', 'release', 'feel'] as const) { const c = opt(b[k], k); if (c) r[k] = c; }
          return r;
        }),
      };
      if (isStr(o.parent)) out.parent = o.parent;
      if (Array.isArray(o.children)) out.children = o.children.filter(isStr);
      return out;
    }),
  };
}
