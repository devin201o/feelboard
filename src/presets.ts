// Preset scenes. Built with the same plain JSON the editor produces.
import type { Behaviour, ChipInstance, Obj, Scene } from './model';
import { defaultsOf, type Settings } from './chips';
import { uid } from './scene';

const c = (type: string, s: Settings = {}): ChipInstance => ({ id: uid(), type, settings: { ...defaultsOf(type), ...s } });
const b = (trigger: ChipInstance, drive: ChipInstance, effects: ChipInstance[], rest: Partial<Behaviour> = {}): Behaviour =>
  ({ id: uid(), trigger, drive, effects, rules: [], ...rest });
const o = (x: number, y: number, w: number, h: number, beh: Behaviour): Obj => ({ id: uid(), kind: 'square', x, y, w, h, behaviours: [beh] });

const presets: Record<string, (x: number, y: number) => Obj> = {
  'hover grow right': (x, y) => o(x, y, 80, 80, b(c('hover'), c('hold'), [c('resize', { axis: 'x', anchorX: 'left', amount: 80 })], {
    release: c('snapback'), feel: c('feel', { easing: 'spring', stiffness: 400, bounce: 0.35 }),
  })),
  'pull drawer': (x, y) => o(x, y, 60, 120, b(c('press'), c('pull', { axis: 'x', distance: 200 }), [c('resize', { axis: 'x', anchorX: 'left', amount: 200 })], {
    release: c('nearest', { threshold: 0.5 }), feel: c('feel', { easing: 'spring', stiffness: 380, bounce: 0.15 }), rules: [c('clamp', { min: 0, max: 1 })],
  })),
  'click toggle': (x, y) => o(x, y, 80, 80, b(c('click'), c('step', { steps: 2 }), [c('rotate', { degrees: 45 }), c('color')], {
    feel: c('feel', { easing: 'spring', stiffness: 320, bounce: 0.3 }),
  })),
  'flick card': (x, y) => o(x, y, 100, 140, b(c('drag'), c('pull', { axis: 'x', distance: 300 }), [c('move', { dx: 300, dy: 0 })], {
    release: c('fling', { friction: 4 }), feel: c('feel', { easing: 'spring', stiffness: 260, bounce: 0.25 }),
  })),
  'gesture probe': (x, y) => o(x, y, 80, 80, b(c('press'), c('gesture', { arc: 'half', radius: 150 }),
    [c('rotate', { degrees: 180, channel: 'slice' }), c('resize', { axis: 'both', anchorX: 'center', anchorY: 'center', amount: 60 }), c('color', { channel: 'angle', target: 'fill' })], {
      release: c('snapback'), feel: c('feel', { easing: 'spring', stiffness: 320, bounce: 0.2 }),
      rules: [c('quantize', { slices: 4 }), c('deadzone', { px: 12 })],
    })),
  'proximity glow': (x, y) => o(x, y, 80, 80, b(c('hover', { reach: 120 }), c('map', { input: 'distance', radius: 170 }),
    [c('fade', { from: 0.25, to: 1 }), c('resize', { axis: 'both', anchorX: 'center', anchorY: 'center', amount: 40 })], {
      release: c('snapback'), feel: c('feel', { easing: 'spring', stiffness: 300, bounce: 0.2 }),
    })),
};

export const presetNames = ['all five', ...Object.keys(presets)];

export function presetScene(name: string): Scene {
  if (name !== 'all five') return { version: 1, objects: [presets[name](200, 180)] };
  const at: [string, number, number][] = [
    ['hover grow right', 60, 60], ['click toggle', 560, 60],
    ['pull drawer', 60, 290], ['proximity glow', 600, 330],
    ['flick card', 60, 540],
  ];
  return { version: 1, objects: at.map(([n, x, y]) => presets[n](x, y)) };
}
