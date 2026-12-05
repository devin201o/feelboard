// Right rail: the selected object's behaviours as sentences, and the selected chip's settings.
import type { ChipInstance, Obj } from './model';
import { chipText, chips } from './chips';
import { startDrag } from './drag';
import { hint } from './hint';
import { slider } from './knob';
import { emit, findObj, newBehaviour, onChange, removeChip, removeObject, select, state } from './scene';
import { ghostRelease, h } from './stage';

let root: HTMLElement;
let sentences: HTMLElement;

export function mountInspector(el: HTMLElement) {
  root = el;
  onChange((c) => (c === 'settings' ? renderSentences() : render()));
  render();
}

function render() {
  const obj = findObj(state.selected);
  root.replaceChildren();
  if (!obj) {
    root.append(h('p', 'empty', 'shift-click an object to inspect it, or drop a chip onto one.'));
    return;
  }
  const head = h('section');
  const top = h('div', 'head');
  const del = h('button', 'btn', 'delete');
  del.onclick = () => removeObject(obj.id);
  top.append(h('h2', '', `object ${obj.id}`), del);
  sentences = h('div');
  const add = h('button', 'btn', '+ behaviour');
  add.onclick = () => { obj.behaviours.push(newBehaviour()); emit('structure'); };
  head.append(top, sentences, add);
  root.append(head);
  renderSentences();

  const chip = obj.behaviours.flatMap((b) => [b.trigger, b.drive, ...b.effects, b.release, b.feel, ...b.rules]).find((c) => c?.id === state.selectedChip);
  if (chip) root.append(settingsFor(chip));
  else root.append(h('p', 'empty', 'click a chip to edit it. drag it out to delete.'));
}

function renderSentences() {
  const obj = findObj(state.selected);
  if (!obj || !sentences) return;
  sentences.replaceChildren(...obj.behaviours.map((b, i) => {
    const s = h('div', 'sentence');
    if (obj.behaviours.length > 1) s.append(h('h2', 'bhead', `behaviour ${i + 1}`));
    // One slot per line; the dashed left edge of the chip column wires them together.
    const line = (word: string, c?: ChipInstance, ghost = word) => {
      s.append(h('span', 'word', word));
      const cell = h('div', 'cell');
      cell.append(c ? chipEl(obj, c) : h('span', 'tag ghost', ghost));
      s.append(cell);
    };
    line('on', b.trigger, 'trigger');
    line('drive', b.drive);
    if (!b.effects.length) line('do', undefined, 'effect');
    b.effects.forEach((c, j) => line(j ? '' : 'do', c));
    if (b.release || (b.drive && ghostRelease.has(b.drive.type))) line('then', b.release, 'release');
    if (b.feel) line('feel', b.feel);
    b.rules.forEach((c, j) => line(j ? '' : 'rules', c));
    return s;
  }));
}

function chipEl(obj: Obj, c: ChipInstance) {
  const el = h('span', 'chip', chipText(c));
  el.classList.toggle('sel', state.selectedChip === c.id);
  hint(el, chips[c.type].label, chips[c.type].hint, 'left');
  el.onpointerdown = (e) => startDrag(e, el, {
    click: () => select(obj.id, c.id),
    drop(cx, cy) {
      if (root.contains(document.elementFromPoint(cx, cy))) return false;
      removeChip(obj, c.id);
      return true;
    },
  });
  return el;
}

function settingsFor(c: ChipInstance) {
  const def = chips[c.type];
  const s = h('section');
  s.append(h('h2', '', `${def.category} · ${def.label}`));
  const list = h('div', 'settings');
  const entries = Object.entries(def.settings);
  if (!entries.length) list.append(h('p', 'empty', 'no settings'));
  for (const [k, sch] of entries) {
    const row = h('div', 'setting');
    row.append(h('label', '', k));
    const set = (v: number | string) => { c.settings[k] = v; emit('settings'); };
    if (sch.kind === 'number') {
      const out = h('output', '', fmt(Number(c.settings[k]), sch.unit));
      row.append(slider({ ...sch, value: Number(c.settings[k]), label: k, onInput(v) { out.textContent = fmt(v, sch.unit); set(v); } }), out);
    } else {
      const seg = h('div', 'seg');
      for (const opt of sch.options) {
        const b = h('button', '', opt);
        b.setAttribute('aria-pressed', String(c.settings[k] === opt));
        b.onclick = () => {
          seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
          set(opt);
        };
        seg.append(b);
      }
      row.append(seg);
    }
    list.append(row);
  }
  s.append(list);
  return s;
}

const fmt = (v: number, unit = '') => `${Number.isInteger(v) ? v : v.toFixed(2)}${unit === '°' ? '°' : unit ? ' ' + unit : ''}`;
