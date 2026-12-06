// Docs demos: one tiny scene per chip, plus a ghost-cursor script that acts it out.
// Most chips use their category's default; add an entry to `custom` when the default doesn't show the chip well.
import type { Behaviour, ChipInstance, Obj } from './model';
import { chips } from './chips';
import { b, c, o } from './presets';

/** Move the ghost to (x, y) over `ms`, then set the button state. Eased in and out unless `linear` (for flicks: let go while still moving). */
export type Step = [ms: number, x: number, y: number, down: boolean, linear?: boolean];
export interface Demo { obj: Obj; script: Step[] }

// Demo box is 360 × 170. The square rests at 60,55 (60 × 60), centre 90,85.
const CX = 90, CY = 85, AWAY: [number, number] = [30, 150];
const sq = (beh: Behaviour) => o(60, 55, 60, 60, beh);

// Reusable gestures.
const rest = (ms: number): Step[] => [[ms, ...AWAY, false]];
const hover = (stay = 1200): Step[] => [[600, CX, CY, false], [stay, CX, CY, false], [600, ...AWAY, false], ...rest(700)];
const pressHold = (hold = 1000): Step[] => [[500, CX, CY, false], [80, CX, CY, true], [hold, CX, CY, true], [80, CX, CY, false], [500, ...AWAY, false], ...rest(800)];
const click = (x = CX, wait = 1200): Step[] => [[80, x, CY, true], [100, x, CY, false], [wait, x, CY, false]];
const drag = (dx: number, dy = 0, ms = 900, hold = 300): Step[] => [
  [500, CX, CY, false], [80, CX, CY, true], [ms, CX + dx, CY + dy, true], [hold, CX + dx, CY + dy, true], [80, CX + dx, CY + dy, false],
  [600, ...AWAY, false], ...rest(900),
];

const pull = (extra: Partial<Behaviour> = {}, effects: ChipInstance[] = [c('move', { dx: 160 })]) =>
  b(c('press'), c('pull', { axis: 'x', distance: 160 }), effects, extra);

const byCategory: Record<string, (type: string) => Demo> = {
  trigger: (t) => ({ obj: sq(b(c(t), c('hold'), [c('color')], { release: c('snapback') })), script: pressHold() }),
  drive: (t) => ({ obj: sq(b(c('press'), c(t), [c('move', { dx: 160 })])), script: pressHold() }),
  effect: (t) => ({ obj: sq(b(c('press'), c('hold'), [c(t)], { release: c('snapback') })), script: pressHold() }),
  release: (t) => ({ obj: sq(pull({ release: c(t) })), script: drag(110) }),
  feel: (t) => ({
    obj: sq(b(c('click'), c('step', { steps: 2 }), [c('move', { dx: 160 })], { feel: c(t, { easing: 'spring', stiffness: 260, bounce: 0.45 }) })),
    script: [[500, CX, CY, false], ...click(CX, 1600), [300, CX + 160, CY, false], ...click(CX + 160, 1600), ...rest(600)],
  }),
  rule: (t) => ({ obj: sq(pull({ rules: [c(t)] })), script: drag(160) }),
};

const custom: Record<string, () => Demo> = {
  hover: () => ({ obj: sq(b(c('hover'), c('hold'), [c('color')], { release: c('snapback') })), script: hover() }),
  click: () => ({ obj: sq(b(c('click'), c('play', { end: 'return' }), [c('color')])), script: [[500, CX, CY, false], ...click(CX, 1400), ...rest(800)] }),
  longpress: () => ({ obj: sq(b(c('longpress'), c('hold'), [c('color')], { release: c('snapback') })), script: pressHold(1400) }),
  drag: () => ({ obj: sq(b(c('drag'), c('hold'), [c('color')], { release: c('snapback') })), script: drag(120) }),

  play: () => ({ obj: sq(b(c('press'), c('play', { end: 'return' }), [c('move', { dx: 160 })], { feel: c('feel', { duration: 700 }) })), script: [[500, CX, CY, false], ...click(CX, 2200), ...rest(400)] }),
  pull: () => ({ obj: sq(pull()), script: drag(160, 0, 1200) }),
  map: () => ({
    obj: sq(b(c('hover', { reach: 120 }), c('map', { input: 'distance', radius: 150 }), [c('resize', { axis: 'both', anchorX: 'center', anchorY: 'center', amount: 40 }), c('color')], { release: c('snapback') })),
    script: [[400, 300, 150, false], [1600, CX + 10, CY, false], [500, CX + 10, CY, false], [1600, 300, 30, false], ...rest(600)],
  }),
  step: () => ({
    obj: sq(b(c('click'), c('step', { steps: 3 }), [c('move', { dx: 160 })])),
    script: [[500, CX, CY, false], ...click(CX, 700), [300, CX + 80, CY, false], ...click(CX + 80, 700), [300, CX + 160, CY, false], ...click(CX + 160, 1000), ...rest(400)],
  }),

  // Releases: start from the same partial drag so the difference is only what happens on let go.
  fling: () => ({ obj: sq(pull({ release: c('fling'), feel: c('feel', { easing: 'spring', stiffness: 260, bounce: 0.25 }) })), script: [[500, CX, CY, false], [80, CX, CY, true], [200, CX + 100, CY, false, true], [600, ...AWAY, false], ...rest(900)] }),
  nearest: () => ({
    obj: sq(pull({ release: c('nearest') })),
    script: [...drag(55).slice(0, 5), [500, CX, CY, false], [80, CX, CY, false], ...drag(110).slice(1)],
  }),

  clamp: () => ({ obj: sq(pull({ rules: [c('clamp', { min: 0, max: 0.5 })] })), script: drag(200, 0, 1200) }),
  axislock: () => ({
    obj: sq(pull({ rules: [c('axislock')] })),
    script: [...drag(0, 60, 800).slice(0, 5), [500, CX, CY, false], ...drag(140).slice(1)],
  }),
};

export const demoFor = (type: string): Demo => custom[type]?.() ?? byCategory[chips[type].category](type);

export const categoryIntro: Record<string, string> = {
  trigger: 'Says when something starts and when it ends. Nothing else.',
  drive: 'Turns the trigger into one number, progress, from 0 to 1. The only part that creates progress, so swapping it changes the whole feel.',
  effect: 'Reads progress and changes how the object looks. Effects never see the pointer or the clock.',
  release: 'Decides what progress does when the trigger ends: go back, stay, finish, or keep going.',
  feel: 'Timing for every animation: tween duration and easing, or a spring.',
  rule: 'Filters progress or changes how a drive reads the pointer.',
};

/** Longer explanation per chip, shown on its docs card under the one-line hint. */
export const chipDocs: Record<string, string> = {
  hover: 'Needs no press: the pointer only has to be over the object. Reach widens the zone by that many pixels on every side, so the behaviour starts before the pointer touches the square. Use it for highlights, previews, and (with map) proximity effects.',
  press: 'Starts the moment the pointer goes down on the object. It ends when the button comes up, even if the pointer has left the object by then. Use it for pressed states and as the starting point for pull.',
  click: 'Fires only if the pointer goes down and up on the object without moving more than 6px. Start and end happen in the same instant, so pair it with a drive that runs by itself, like play or step. With hold, progress would barely move.',
  longpress: 'Starts only after the pointer has stayed down and still for the duration. Moving more than 8px first cancels it. It ends on release. Use it for actions that should not fire by accident.',
  drag: 'Waits until the pressed pointer moves 3px, then starts from the original press point. A still press does nothing, so a tap and a drag can live on the same object.',

  play: 'Ignores how long the trigger lasts. On start it runs progress from 0 to 1 using the feel timing. With end set to return, it goes back to 0 right after. Use it for one-shot feedback, like a click response.',
  hold: 'Moves progress to 1 while the trigger is active. When the trigger ends, the release chip decides what happens (snap back if there is none). Use it for hover and pressed states.',
  pull: 'Progress follows the pointer along one axis: moving the full distance in pixels takes progress from 0 to 1. It starts from the current progress, so you can grab a half-open drawer. -x and -y reverse the direction. Progress can go past 0 or 1; add clamp to stop that.',
  map: 'Progress comes from where the pointer is, not how it moved. With distance, progress is 1 at the centre and falls to 0 at radius pixels away. With angle, progress is the direction from the centre: 0 points right and it grows clockwise to 1. Pair it with hover and a reach for proximity effects.',
  step: 'Each start moves to the next of several evenly spaced values, then wraps back to 0. With 2 steps it is a toggle; with 3, progress goes 0, 0.5, 1. It ignores when the trigger ends.',

  resize: 'Adds amount × progress pixels to the width, the height, or both. The anchor is the side that stays put: anchor left grows to the right, centre grows both ways. A negative amount shrinks the object.',
  move: 'Shifts the object by dx and dy pixels at full progress. The hit area moves with it, so the pointer has to follow the object.',
  rotate: 'Turns the object around its centre by degrees at full progress. Negative degrees turn counter-clockwise.',
  fade: 'Changes opacity from the from value (at progress 0) to the to value (at progress 1). Two fades multiply.',
  color: 'Tints the outline, the fill, or both, from white to orange as progress grows. Useful for showing state, like "pressed" or "on".',

  snapback: 'Animates progress back to 0 with the feel timing. This is what happens when a behaviour has no release chip.',
  stay: 'Freezes progress exactly where it was. The next gesture continues from that point, so a pull picks up where it stopped.',
  nearest: 'Finishes to 1 if progress is at or past the threshold, otherwise goes back to 0. The demo shows a short drag that returns and a long drag that finishes. Use it for drawers and switches that must end fully open or fully closed.',
  fling: 'Keeps the speed the pointer had at release, so a quick flick travels further than a slow drag. Friction sets how far that momentum would carry it. The object then springs, without losing speed, to whichever end (0 or 1) is nearer to where it would have stopped.',

  feel: 'Sets the timing of every animation in the behaviour. settle, linear and ease-out are tweens that use duration; a shorter trip takes proportionally less time. spring ignores duration: stiffness sets the speed and bounce sets how far it overshoots (0 = no overshoot). Delay waits before animations started by play, hold and step. Without a feel chip, animations use settle at 300ms.',

  clamp: 'Keeps progress between min and max on every frame. Add it to pull or fling so the object cannot be dragged or thrown past its ends. A max below 1 stops part of the way, as in the demo.',
  axislock: 'Makes pull wait until the pointer has moved slop pixels, then check which way the gesture is going. If the main direction is not the pull axis, the whole gesture is ignored. In the demo, the vertical drag does nothing and the horizontal one pulls.',
};
