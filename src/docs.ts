// Docs page: every category and chip, each with a live demo running on its own engine.
import '@fontsource-variable/jetbrains-mono';
import './style.css';
import { categories, chips, type Pt, type SettingSchema } from './chips';
import { createEngine } from './engine';
import { categoryIntro, chipDocs, demoFor, type Demo } from './demos';
import { h, paintBox } from './stage';

const IDLE_MS = 3000; // ghost waits this long after the reader's own input
const START: Pt = { x: 30, y: 150 };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

const plural = (c: string) => (c === 'feel' ? c : `${c}s`);
const fmt = (sch: SettingSchema) => sch.kind === 'enum'
  ? sch.options.map((o) => (o === sch.default ? `[${o}]` : o)).join(' · ')
  : `${sch.default}${sch.unit ?? ''}  (${sch.min} to ${sch.max})`;

const root = document.getElementById('docs')!;
const tickers: ((now: number) => void)[] = [];

for (const cat of categories) {
  const sec = h('section', 'cat');
  sec.id = cat;
  sec.append(h('h2', '', plural(cat)), h('p', 'intro', categoryIntro[cat]));
  const grid = h('div', 'cards');
  for (const [type, def] of Object.entries(chips)) if (def.category === cat) grid.append(card(type));
  sec.append(grid);
  root.append(sec);
}
document.getElementById('toc')!.append(...categories.map((c) => Object.assign(h('a', '', plural(c)), { href: `#${c}` })));

function card(type: string) {
  const def = chips[type];
  const el = h('article', 'card');
  el.id = `chip-${type}`;
  const settings = h('dl', 'props');
  for (const [k, sch] of Object.entries(def.settings)) settings.append(h('dt', '', k), h('dd', '', fmt(sch)));

  const box = h('div', 'demo');
  const sq = h('div', 'obj');
  const ghost = h('div', 'cursor');
  box.append(sq, ghost);
  const fill = h('div', 'fill');
  const num = h('span', 'num', '0.00');
  const track = h('div', 'track');
  track.append(fill);
  const bar = h('div', 'pbar');
  bar.append(h('span', '', 'progress'), track, num);

  const head = h('header');
  head.append(h('span', 'tag', def.label), h('p', 'hint-text', def.hint));
  if (chipDocs[type]) head.append(h('p', 'explain', chipDocs[type]));
  el.append(head);
  if (settings.children.length) el.append(settings);
  el.append(box, bar);

  // ── live demo ──
  let demo: Demo = demoFor(type);
  const eng = createEngine(() => [demo.obj]);
  let last = '';
  eng.start((obj, f) => {
    last = paintBox(sq, obj, f.acc, last);
    const p = f.progress ?? 0;
    fill.style.width = `${Math.max(0, Math.min(1, p)) * 100}%`;
    num.textContent = p.toFixed(2);
    bar.classList.toggle('live', f.active.size > 0);
  });

  // Ghost cursor: walks the script, feeding the same events a real pointer would.
  let i = 0, t0 = performance.now(), from = { ...START }, pos = { ...START }, down = false, userUntil = 0;
  const reset = (now: number) => {
    eng.dispatch('cancel', { x: -1e6, y: -1e6 });
    demo = demoFor(type); // fresh object = fresh runtime, so releases like "stay" don't carry over
    i = 0; t0 = now; from = { ...pos }; down = false; last = '';
    sq.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: 'ease-out' }); // hide the jump back to the start
  };
  tickers.push((now) => {
    const resting = reduced || now < userUntil;
    ghost.hidden = resting;
    if (resting) { t0 = now; return; }
    const [ms, x, y, d, linear] = demo.script[i];
    const t = Math.min(1, (now - t0) / ms);
    const k = linear ? t : ease(t);
    const nx = from.x + (x - from.x) * k, ny = from.y + (y - from.y) * k;
    if (nx !== pos.x || ny !== pos.y) { pos = { x: nx, y: ny }; eng.dispatch('move', pos); }
    if (t >= 1) {
      if (d !== down) { down = d; eng.dispatch(d ? 'down' : 'up', pos); }
      from = { x, y }; t0 = now;
      if (++i === demo.script.length) reset(now);
    }
    ghost.style.translate = `${pos.x}px ${pos.y}px`;
    ghost.classList.toggle('down', down);
  });

  // Try it: the reader's pointer takes over, the ghost steps aside.
  const pt = (e: PointerEvent): Pt => { const r = box.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const take = () => {
    const now = performance.now();
    if (now >= userUntil) reset(now);
    userUntil = now + IDLE_MS;
  };
  box.addEventListener('pointerdown', (e) => { take(); box.setPointerCapture(e.pointerId); eng.dispatch('down', pt(e)); });
  box.addEventListener('pointermove', (e) => { take(); eng.dispatch('move', pt(e)); });
  box.addEventListener('pointerup', (e) => { take(); eng.dispatch('up', pt(e)); });
  box.addEventListener('pointercancel', (e) => eng.dispatch('cancel', pt(e)));
  box.addEventListener('pointerleave', (e) => { if (performance.now() < userUntil) eng.dispatch('move', pt(e)); });

  return el;
}

const loop = (t: number) => { tickers.forEach((f) => f(t)); requestAnimationFrame(loop); };
requestAnimationFrame(loop);
