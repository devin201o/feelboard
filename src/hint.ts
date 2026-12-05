// Feed-forward: a one-line hint beside a draggable element, saying what it will do.
let box: HTMLElement | null = null;
let timer = 0;

export function hint(el: HTMLElement, title: string, text: string, side: 'right' | 'left') {
  el.addEventListener('pointerenter', (e) => {
    if (e.buttons) return; // mid-drag: stay quiet
    clearTimeout(timer);
    timer = setTimeout(() => show(el, title, text, side), 180);
  });
  el.addEventListener('pointerleave', hide);
  el.addEventListener('pointerdown', hide);
}

function show(el: HTMLElement, title: string, text: string, side: 'right' | 'left') {
  if (!box) {
    box = document.createElement('div');
    box.className = 'hint';
    box.setAttribute('role', 'tooltip');
    document.body.append(box);
  }
  box.innerHTML = '';
  const t = document.createElement('b');
  t.textContent = title;
  box.append(t, text);
  const r = el.getBoundingClientRect();
  const w = box.offsetWidth;
  // Left-side hints sit outside the rail so they never cover the slot labels.
  const left = (el.closest('aside') ?? el).getBoundingClientRect().left;
  box.style.left = `${side === 'right' ? r.right + 10 : left - 10 - w}px`;
  box.style.top = `${r.top + r.height / 2}px`;
  box.classList.add('on');
}

function hide() {
  clearTimeout(timer);
  box?.classList.remove('on');
}
