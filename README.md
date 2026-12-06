# feelboard

Snap behaviour chips onto objects and feel the result straight away. Nothing compiles and nothing needs saving.

## Run

```sh
npm install
npm run dev     # http://localhost:5173
npm run build   # type-check + production build
```

- Drag **square** from the tray onto the stage.
- Drag chips onto an object. Dropped chips go into their slot in the sentence automatically. A chip dropped into a filled slot (a second drive, for example) replaces the old one.
- Plain pointer = interact. **Shift-click** = select, **shift-drag** = move. Esc deselects. Backspace deletes the selected chip, or the selected object if no chip is selected.
- In the inspector, click a chip to edit it. Drag it out of the inspector to delete it.
- **docs** (header link, or `/docs.html`) explains every category and chip, each with a live demo running on the real engine. A ghost cursor acts it out; hover, press or drag a demo square to try it yourself.
- The board starts empty. The preset menu loads examples; **clear board** empties the stage. **Copy json** / **paste json** share a whole scene.

The editor is always live: there is no edit/play toggle. The point of the tool is to change something and feel the change at once, so a mode switch would put a step between the two. Editing gestures use shift, so they never collide with the interaction under test.

## Chip model

```
 pointer ─▶ TRIGGER ─start/end─▶ DRIVE ─▶ progress 0..1 ─▶ EFFECT(s) ─▶ pixels
                                   ▲  │                     (resize, move, rotate, fade, color)
                  FEEL (timing) ───┘  └─ trigger ends ─▶ RELEASE (snap back, stay, nearest, fling)
                  RULES (clamp, axis lock) filter progress
```

A **trigger** (hover, press, click, long press, drag) only says when something starts and ends. A **drive** (play, hold, pull, map, step) turns that into one number, `progress`, from 0 to 1. **Effects** only read `progress`. They never see pointers or time. **Release** decides what `progress` does when the trigger ends. **Feel** sets the timing (tween or spring). **Rules** filter `progress`. Because the drive is the only part that creates `progress`, swapping the drive changes the feel and leaves everything else alone.

The scene (`Scene → Obj[] → Behaviour[] → ChipInstance{type, settings}`) is plain JSON. Runtime state lives only in `engine.ts`. Objects already have `parent` / `children` fields, and `// FUTURE:` notes in `model.ts` and `chips.ts` mark where layout, stagger, conditions and cross-object events plug in for a marking menu.

## Files

| file | job |
|---|---|
| `src/model.ts` | serialisable types |
| `src/chips.ts` | chip registry: category, label, settings schema, behaviour function |
| `src/engine.ts` | `createEngine()`: one per scene (board + each docs demo). Event dispatch, progress animation (tween / spring / fling), effect accumulation |
| `src/spring.ts` | spring integrator and easing curves |
| `src/scene.ts` | scene state, edits, JSON validation |
| `src/stage.ts` · `tray.ts` · `inspector.ts` · `drag.ts` · `knob.ts` | UI |
| `src/presets.ts` | the five example scenes |
| `src/docs.ts` · `src/demos.ts` | docs page; per-chip demo scenes and ghost-cursor scripts |

## Add a chip

Add one entry to `chips` in `src/chips.ts`. The tray, inspector controls, JSON validation and stage tags all come from that entry. Example effect:

```ts
scale: {
  category: 'effect', label: 'scale',
  settings: { amount: n(0.5, -1, 3, 0.05) },            // number: default, min, max, step
  apply(p, s, acc) { /* write into acc using progress p */ },
},
```

- **Triggers** implement `trigger(ev, state, settings, api)` and call `api.start()` / `api.end()`.
- **Drives** implement `drive: { start, move?, end? }` and call `c.set(p)` (direct) or `c.animateTo(p)`.
- **Releases** implement `release(c)`.
- **Rules** implement `filter(p, s)`.

The docs page lists the new chip automatically, with its category's default demo. If that demo doesn't show the chip well, add a custom one to `custom` in `src/demos.ts`. Add a longer explanation to `chipDocs` in the same file.

If an effect needs a new visual property, add a field to `Acc` and paint it in `stage.ts`.
