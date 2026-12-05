// Hairline slider with a tiny circular knob whose centre fills with --hot as the value rises.
const NS = 'http://www.w3.org/2000/svg';
const R = 3.5, C = 2 * Math.PI * R; // inner "pie" drawn as a fat dashed stroke

export function slider(o: { min: number; max: number; step: number; value: number; label: string; onInput(v: number): void }) {
  const el = document.createElement('div');
  el.className = 'slider';
  el.tabIndex = 0;
  el.setAttribute('role', 'slider');
  el.setAttribute('aria-label', o.label);
  el.setAttribute('aria-valuemin', String(o.min));
  el.setAttribute('aria-valuemax', String(o.max));
  const track = document.createElement('span'); track.className = 'track';
  const fill = document.createElement('span'); fill.className = 'fill';
  const knob = document.createElementNS(NS, 'svg');
  knob.setAttribute('class', 'knob');
  knob.setAttribute('viewBox', '0 0 14 14');
  knob.innerHTML = `<circle cx="7" cy="7" r="6.25"/><circle cx="7" cy="7" r="${R}" stroke-width="${2 * R}" transform="rotate(-90 7 7)"/>`;
  const pie = knob.lastElementChild as SVGCircleElement;
  el.append(track, fill, knob);

  let value = o.value;
  const render = () => {
    const f = (value - o.min) / (o.max - o.min);
    fill.style.width = knob.style.left = `${f * 100}%`;
    pie.style.strokeDasharray = `${f * C} ${C}`;
    el.setAttribute('aria-valuenow', String(value));
  };
  const set = (v: number) => {
    const snapped = Math.round((Math.min(o.max, Math.max(o.min, v)) - o.min) / o.step) * o.step + o.min;
    value = Number(snapped.toFixed(4));
    render();
    o.onInput(value);
  };
  const fromX = (cx: number) => {
    const r = el.getBoundingClientRect();
    set(o.min + ((cx - r.left) / r.width) * (o.max - o.min));
  };
  el.onpointerdown = (e) => { el.setPointerCapture(e.pointerId); fromX(e.clientX); };
  el.onpointermove = (e) => { if (el.hasPointerCapture(e.pointerId)) fromX(e.clientX); };
  el.onkeydown = (e) => {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    set(value + d * o.step * (e.shiftKey ? 10 : 1));
  };
  render();
  return el;
}
