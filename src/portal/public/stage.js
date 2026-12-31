// What everything that moves on the desktop shares: steps and hops, sparks,
// words, a truce, and scenes that can be broken off at any moment. Distances
// are in dots, the pixels of the drawings.
import { $, clamp, el, still } from './dom.js';
import { covered } from './desktop.js';
import { dot, figure } from './figure.js';

export const area = $('desktop');
export const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const between = (low, high) => low + Math.random() * (high - low);

export const footing = (folk) => folk.x + folk.node.offsetWidth / 2;

/** Stand somebody somewhere: x is their left side, y their feet, both in CSS pixels. */
export function put(folk, x, y, z = folk.z) {
  Object.assign(folk, { x, y, z });
  Object.assign(folk.node.style, { left: `${Math.round(x)}px`, top: `${Math.round(y - folk.node.offsetHeight)}px`, zIndex: String(z) });
}

/** Whether somebody can be seen, or is behind a window. */
export const seen = (folk) => folk.node.offsetWidth > 0 && !covered(footing(folk), folk.y - folk.node.offsetHeight / 2, folk.z);

/** Move somebody by so many dots, to the right if `by` is positive. `hop` is how high they leave the ground on the way. */
export function slide(folk, by, ms, { hop = 0, easing = 'ease-out' } = {}) {
  put(folk, folk.x + by * dot, folk.y);
  folk.offset += by * dot;
  const at = (part, up) => `${-by * dot * (1 - part)}px ${-up * dot}px`;
  folk.figure.animate(hop
    ? [{ translate: at(0, 0), easing: 'cubic-bezier(.2, .7, .5, 1)' }, { translate: at(0.5, hop), easing: 'cubic-bezier(.5, 0, .8, .3)' }, { translate: at(1, 0) }]
    : [{ translate: at(0, 0), easing }, { translate: at(1, 0) }], { duration: ms });
}

/** A small drawing that plays once, `up` dots above somebody's feet and `along` dots to the side. */
export function burst(kind, folk, along, up, ms = 55) {
  const { node, show, steps } = figure(kind);
  node.classList.add('burst');
  Object.assign(node.style, { left: `${Math.round(footing(folk) + along * dot)}px`, top: `${Math.round(folk.y - up * dot)}px`, zIndex: String(folk.z + 2) });
  area.append(node);
  for (let i = 0; i < steps; i += 1) setTimeout(() => show('burst', i), i * ms);
  setTimeout(() => node.remove(), steps * ms);
}

/** A word on a sign, for a moment. */
export function shout(text, folk, along, up) {
  if (!seen(folk)) return;
  const node = el('b', { className: 'shout', textContent: text });
  node.setAttribute('aria-hidden', 'true');
  area.append(node);
  Object.assign(node.style, {
    left: `${clamp(Math.round(footing(folk) + along * dot - node.offsetWidth / 2), 4, area.clientWidth - node.offsetWidth - 4)}px`,
    top: `${Math.max(4, Math.round(folk.y - up * dot - node.offsetHeight))}px`,
  });
  const tilt = `rotate(${between(-9, 9)}deg)`;
  node.animate({ transform: [`${tilt} scale(.4)`, `${tilt} scale(1.25)`, `${tilt} scale(1)`] }, { duration: 130, easing: 'steps(4, end)', fill: 'both' });
  setTimeout(() => node.remove(), 520);
}

const STOP = Symbol('broken off');

/**
 * Something that plays by itself. `play(beat)` starts over whenever it ends,
 * as long as `ready()`. Every `await beat(ms)` in it is a place where it can be
 * broken off, and then `calm()` has everybody in it, `who()`, stand still.
 */
export function scene({ who, ready, play, calm }) {
  let turn = 0;
  let running = false;
  async function run() {
    const mine = turn;
    running = true;
    try {
      await play(async (ms) => {
        await new Promise((resolve) => setTimeout(resolve, ms));
        if (mine !== turn) throw STOP;
      });
    } catch (why) {
      if (why !== STOP) throw why;
    } finally {
      running = false;
    }
  }
  const self = {
    get running() { return running; },
    busy: (folk) => running && who().includes(folk),
    stop() { turn += 1; calm(); },
    /** Call this often: it starts when it can and breaks off when it must. */
    tick() {
      if (ready()) { if (!running) run(); } else if (running) self.stop();
    },
  };
  return self;
}

// ---- the switch beside the clock

const STORE = 'truce';
let truce = false;
try { truce = localStorage.getItem(STORE) === 'yes'; } catch { /* storage is off */ }

/** Nothing moves by itself during a truce, with "reduce motion" on, or while nobody is looking. */
export const quietTime = () => truce || still.matches || document.hidden;

/** Set up the switch. `tell(truce)` hears about every change. */
export function truceSwitch(tell) {
  const button = $('truce');
  const label = () => {
    button.setAttribute('aria-pressed', String(truce));
    button.title = truce ? 'Let them fight' : 'Call a truce';
    button.setAttribute('aria-label', button.title);
    button.hidden = still.matches; // nothing moves anyway
  };
  still.addEventListener('change', label);
  button.addEventListener('click', () => {
    truce = !truce;
    try { localStorage.setItem(STORE, truce ? 'yes' : 'no'); } catch { /* storage is off */ }
    label();
    tell(truce);
  });
  label();
}
