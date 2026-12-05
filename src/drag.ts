// Pointer drag with a floating ghost. Used for tray → stage and inspector → out.
import { engine } from './engine';

export interface DragHandlers {
  move?(cx: number, cy: number): void;
  drop(cx: number, cy: number): boolean; // return false to animate the ghost back
  click?(): void; // released without moving
}

export function startDrag(e: PointerEvent, source: HTMLElement, h: DragHandlers) {
  e.preventDefault();
  const x0 = e.clientX, y0 = e.clientY;
  const r = source.getBoundingClientRect();
  const off = { x: x0 - r.left, y: y0 - r.top };
  let ghost: HTMLElement | null = null;
  const place = (cx: number, cy: number) => { ghost!.style.transform = `translate(${cx - off.x}px, ${cy - off.y}px)`; };

  const move = (ev: PointerEvent) => {
    if (!ghost) {
      if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return;
      ghost = source.cloneNode(true) as HTMLElement;
      ghost.classList.add('drag-ghost');
      document.body.append(ghost);
      engine.paused = true;
    }
    place(ev.clientX, ev.clientY);
    h.move?.(ev.clientX, ev.clientY);
  };
  const up = (ev: PointerEvent) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    engine.paused = false;
    if (!ghost) return h.click?.();
    const g = ghost;
    if (ev.type !== 'pointercancel' && h.drop(ev.clientX, ev.clientY)) return g.remove();
    g.animate([{ transform: g.style.transform }, { transform: `translate(${r.left}px, ${r.top}px)`, opacity: 0 }],
      { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }).finished.then(() => g.remove());
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
}
