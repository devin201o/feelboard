// Left rail: objects and chips, grouped by category. Drag them onto the stage.
import { categories, chips } from './chips';
import { startDrag } from './drag';
import { hint } from './hint';
import { addChip, addObject, findObj, select, state } from './scene';
import { h, objAt, pulse, setDropping, stageContains, toStage } from './stage';

const names: Record<string, string> = { trigger: 'trigger', drive: 'drive', effect: 'effect', release: 'release', feel: 'feel', rule: 'rules' };

export function mountTray(root: HTMLElement) {
  const section = (title: string, items: HTMLElement[]) => {
    const s = h('section');
    const list = h('div', 'chips');
    list.append(...items);
    s.append(h('h2', '', title), list);
    root.append(s);
  };

  const square = h('span', 'chip square-chip', 'square');
  hint(square, 'object', 'drop on the stage to add a square.', 'right');
  square.onpointerdown = (e) => startDrag(e, square, {
    drop(cx, cy) {
      if (!stageContains(cx, cy)) return false;
      const p = toStage(cx, cy);
      const o = addObject(p.x, p.y);
      select(o.id);
      requestAnimationFrame(() => pulse(o.id));
      return true;
    },
  });
  section('object', [square]);

  for (const cat of categories) {
    section(names[cat], Object.entries(chips).filter(([, d]) => d.category === cat).map(([type, d]) => {
      const el = h('span', 'chip', d.label);
      hint(el, `${cat} · drag onto an object`, d.hint, 'right');
      el.onpointerdown = (e) => startDrag(e, el, {
        move: (cx, cy) => setDropping(true, objAt(cx, cy)?.id ?? null),
        drop(cx, cy) {
          setDropping(false);
          // Drop on an object, or on the inspector to add to the selected object.
          const onInspector = document.getElementById('inspector')!.contains(document.elementFromPoint(cx, cy));
          const obj = objAt(cx, cy) ?? (onInspector ? findObj(state.selected) : undefined);
          if (!obj) return false;
          const chip = addChip(obj, type);
          select(obj.id, chip.id);
          pulse(obj.id);
          return true;
        },
      });
      return el;
    }));
  }
}
