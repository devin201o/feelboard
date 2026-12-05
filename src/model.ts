// Scene data model. Everything here is plain JSON: no functions, no class instances.
// Behaviour logic lives in chips.ts (registry) and engine.ts (runtime), keyed by chip `type`.

export type Category = 'trigger' | 'drive' | 'effect' | 'release' | 'feel' | 'rule';
export type SettingValue = number | string;

export interface ChipInstance {
  id: string;
  type: string; // key into the registry in chips.ts
  settings: Record<string, SettingValue>;
}

// One sentence: trigger → drive → effects → release, with feel + rules as modifiers.
export interface Behaviour {
  id: string;
  trigger?: ChipInstance;
  drive?: ChipInstance;
  effects: ChipInstance[];
  release?: ChipInstance;
  feel?: ChipInstance;
  rules: ChipInstance[];
  // FUTURE: conditions?: ChipInstance[] — gates evaluated before trigger start,
  //   e.g. "only if drag angle is between 0° and 45°" (marking-menu direction).
  // FUTURE: stagger?: ChipInstance — offsets progress per child index when the
  //   behaviour targets children instead of its own object.
  // FUTURE: target?: 'self' | 'children' | id — which object(s) the effects write to.
}

export interface Obj {
  id: string;
  kind: 'square';
  x: number;
  y: number;
  w: number;
  h: number;
  behaviours: Behaviour[];
  // Hierarchy: unused by v0 UI, kept so a radial menu can be a parent with item children.
  parent?: string;
  children?: string[];
  // FUTURE: layout?: ChipInstance — e.g. "radial" arranges children on a circle
  //   (radius, start angle, spread); the engine would place children before effects run.
  // FUTURE: label?: string — text inside the object for menu items.
}

export interface Scene {
  version: 1;
  objects: Obj[];
}
