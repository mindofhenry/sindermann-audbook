// How somebody looks: a sprite, which is one picture with every pose on it, or a
// cut-out, which is a picture nobody drew any poses for.
import { clamp, el } from './dom.js';
import { SPRITES } from './sprites.js';

/** The width of one drawn pixel on the page, in CSS pixels. */
export let dot = 1.5;

/**
 * Pick a size that is a whole or a half number of the screen's own pixels. At a
 * half the browser may smooth the drawings, which are stored three times as
 * large, so every dot comes out equally wide.
 */
export function fitDots() {
  const before = dot;
  const own = devicePixelRatio || 1;
  const halves = Math.max(2, Math.round(clamp(Math.min(innerWidth / 440, innerHeight / 260), 1.65, 6) * own));
  dot = halves / 2 / own;
  document.documentElement.style.setProperty('--dot', `${dot}px`);
  document.documentElement.classList.toggle('half-dots', halves % 2 === 1);
  return dot !== before;
}
fitDots();

/** `node` shows somebody from sprites.js; `show('walk', 1)` changes the pose, `row` the version of the drawing. */
export function figure(name) {
  const { w, h, across, box: [x, y, wide, tall], frames } = SPRITES[name];
  const sprite = el('span', { className: 'sprite' });
  const node = el('span', { className: 'figure' }, sprite);
  sprite.style.backgroundImage = `url("/cast-${name}.png")`;
  for (const [key, value] of Object.entries({ w, h, across, x, y, wide, tall })) node.style.setProperty(`--${key}`, value);
  const show = (pose, step = 0, row = 0) => {
    const list = frames[pose] ?? frames.idle; // the count never blinks
    sprite.style.setProperty('--frame', list[step % list.length]);
    sprite.style.setProperty('--row', row);
  };
  show(Object.keys(frames)[0]);
  return { node, show, steps: Object.values(frames)[0].length };
}

// A cut-out moves as a whole, like a paper puppet. Its tilt in degrees (towards
// whoever it faces), width, height, dots off the ground, and how many
// milliseconds it takes to get there.
const PUPPET = {
  idle: [[0, 1, 1, 0, 160]],
  walk: [[-7, 1, 1, 0, 120], [7, 1, 1, 0, 120]],
  cheer: [[0, 1.06, 0.92, 0, 80], [0, 0.96, 1.05, 7, 80]],
  crouch: [[-6, 1.1, 0.84, 0, 170]],
  windup: [[-17, 1.03, 0.96, 0, 170]],
  press: [[17, 1, 1, 0, 80]],
  give: [[4, 1.03, 0.96, 0, 80]],
  strike: [[33, 0.98, 1.03, 0, 80]],
  hit: [[-25, 0.95, 1.04, 0, 70]],
  flat: [[0, 1.45, 0.4, 0, 50]],
  dizzy: [[-9, 1, 1, 0, 120], [9, 1, 1, 0, 120]],
};

/** The same for a picture that is `tall` dots high. The side is 1 when it faces right and -1 when it faces left. */
export function cutout(picture, tall) {
  const chest = picture.cloneNode();
  chest.className = 'chest';
  const node = el('span', { className: 'figure cutout' }, picture, chest);
  const sizes = { tall, wide: tall * (picture.naturalWidth / picture.naturalHeight), waist: Math.round(tall * 0.55) };
  for (const [key, value] of Object.entries(sizes)) node.style.setProperty(`--${key}`, value);
  const show = (pose, step = 0, side = 1) => {
    const list = PUPPET[pose] ?? PUPPET.idle;
    const [tilt, wide, high, up, ms] = list[step % list.length];
    Object.assign(node.style, { rotate: `${tilt * side}deg`, scale: `${wide} ${high}`, translate: `0 ${-up * dot}px`, transitionDuration: `${ms}ms` });
    node.style.setProperty('--breath', pose === 'idle' ? step % 2 : 0); // the upper half sinks one dot and comes back
  };
  return { node, show };
}

/** Resolves once the drawings are there, or have failed. */
export const drawn = (names) => Promise.all(names.map((name) => {
  const picture = new Image();
  picture.src = `/cast-${name}.png`;
  return picture.decode().catch(() => {});
}));
