// Everything that moves by itself: title bars that fly, a launch for each
// service, and the power switch. With "reduce motion" on, none of it runs.
import { el, still } from './dom.js';
import { figure } from './figure.js';

const LEFT_FOR = 'left-for'; // which service this tab went to, for the way back
const SMOOTH = 'cubic-bezier(.2, .75, .25, 1)';
const rect = (thing) => (thing.getBoundingClientRect ? thing.getBoundingClientRect() : thing);
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---- windows

/** A window's title bar flies from one place to another, outlines trailing after it. */
export async function fly(node, from, to) {
  if (still.matches) return;
  const at = ({ left, top, width, height }) => ({ left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
  const path = [at(rect(from)), at(rect(to))];
  const bar = node.querySelector('.bar').cloneNode(true);
  bar.querySelector('.controls')?.remove();
  const ghosts = [90, 60, 30, 0].map((delay) => {
    const ghost = el('div', { className: 'ghost' }, delay ? null : bar);
    document.body.append(ghost);
    return { ghost, flight: ghost.animate(path, { duration: 210, delay, easing: SMOOTH, fill: 'both' }) };
  });
  node.classList.add('flying');
  try {
    await ghosts.at(-1).flight.finished;
  } finally {
    node.classList.remove('flying');
    for (const { ghost, flight } of ghosts) flight.finished.then(() => ghost.remove(), () => ghost.remove());
  }
}

/** Closing: the window rolls up into its title bar. */
export async function rollUp(node) {
  if (still.matches || node.hidden) return;
  await node.animate({ clipPath: ['inset(0 -12px -12px 0)', 'inset(0 -12px 100% 0)'] }, { duration: 130, easing: 'steps(6, end)' }).finished;
}

export function shake(node) {
  if (still.matches) return;
  node.animate({ transform: ['none', 'translateX(-9px)', 'translateX(8px)', 'translateX(-5px)', 'translateX(3px)', 'none'] }, { duration: 260 });
}

// ---- services

// Each service opens its own way. `ride` is who hops along the loading bar.
const SHOWS = {
  watch: { opening: switchOn, ride: 'kettle', wait: 'Warming up the tube' },
  request: { opening: growPlus, ride: 'dill', wait: 'Passing it up the chain of command' },
  listen: { opening: raiseBars, ride: 'thyme', wait: 'Finding your page' },
  games: { opening: dropBlocks, ride: 'cullender', wait: 'Blowing on the cartridge' },
  link: { opening: dropBlocks, ride: 'pepper', wait: 'On the way' },
};

/** The service's window, filling the screen. It stays up while the service itself loads. */
function curtain(name, icon) {
  const { ride, wait } = SHOWS[icon];
  const rider = figure(ride);
  const cancel = el('button', { type: 'button', className: 'close' });
  cancel.setAttribute('aria-label', `Close ${name}`);
  const node = el('div', { className: `curtain ${icon}` },
    el('div', { className: 'bar' }, el('img', { src: `/icon-${icon}.svg`, alt: '' }), el('h2', { textContent: name }), el('div', { className: 'controls' }, cancel)),
    el('div', { className: 'loading' },
      el('img', { src: `/icon-${icon}.svg`, alt: '' }),
      el('p', { textContent: `${wait}…` }),
      el('div', { className: 'road' }, el('div', { className: 'rider' }, rider.node), el('div', { className: 'track' }, el('i')))));
  // Changed your mind, or the service does not answer.
  cancel.addEventListener('click', () => { window.stop(); node.remove(); });
  document.body.append(node);
  let step = 0;
  const march = setInterval(() => { if (node.isConnected) rider.show('walk', step += 1); else clearInterval(march); }, 130);
  return node;
}

/** Go to a service, with a bit of a show. */
export async function launch({ name, url, icon }, from) {
  try { sessionStorage.setItem(LEFT_FOR, JSON.stringify({ name, icon })); } catch { /* no way back animation, then */ }
  if (!still.matches) {
    const { left, top, width, height } = rect(from);
    const node = curtain(name, icon);
    await SHOWS[icon].opening(node, { x: left + width / 2, y: top + height / 2 });
    node.classList.add('open');
  }
  location.assign(url);
}

/** Watch: an old TV. A bright line, static, then the picture. */
async function switchOn(node) {
  const tube = el('canvas', { className: 'static', width: Math.ceil(innerWidth / 10), height: Math.ceil(innerHeight / 10) });
  const paint = tube.getContext('2d');
  const snow = paint.createImageData(tube.width, tube.height);
  const dots = new Uint32Array(snow.data.buffer);
  // Slow and grey on purpose: fast black and white flicker can cause seizures.
  const hiss = () => {
    for (let i = 0; i < dots.length; i += 1) dots[i] = [0xff4a4a4a, 0xff8a8a8a, 0xffd0d0d0][Math.floor(Math.random() * 3)];
    paint.putImageData(snow, 0, 0);
    if (tube.isConnected) setTimeout(hiss, 90);
  };
  node.classList.add('dark');
  node.append(tube);
  hiss();
  await tube.animate([
    { clipPath: 'inset(49.6% 50%)', filter: 'brightness(4)' },
    { clipPath: 'inset(49.6% 0%)', filter: 'brightness(4)', offset: 0.28 },
    { clipPath: 'inset(0% 0%)', filter: 'brightness(1.5)', offset: 0.55 },
    { clipPath: 'inset(0% 0%)', filter: 'brightness(1)' },
  ], { duration: 520, delay: 50, fill: 'both' }).finished;
  tube.remove();
  node.classList.remove('dark');
}

/** Request: the plus on its icon grows until it is the whole screen. */
async function growPlus(node, { x, y }) {
  const far = Math.max(x, y, innerWidth - x, innerHeight - y);
  const plus = (long, thick) => `polygon(${[
    [-thick, -long], [thick, -long], [thick, -thick], [long, -thick], [long, thick], [thick, thick],
    [thick, long], [-thick, long], [-thick, thick], [-long, thick], [-long, -thick], [-thick, -thick],
  ].map(([dx, dy]) => `${x + dx}px ${y + dy}px`).join(',')})`;
  const steps = (edge) => [
    { clipPath: plus(0, 0) },
    { clipPath: plus(far * 0.5 - edge, far * 0.12 - edge), offset: 0.35, easing: 'cubic-bezier(.5, 0, .8, .5)' },
    { clipPath: plus(far * 2, far + 20) },
  ];
  const sheets = [['ink', 0], ['paint', 9]].map(([className, edge]) => {
    const sheet = el('div', { className: `sheet ${className}` });
    node.append(sheet);
    return sheet.animate(steps(edge), { duration: 440, delay: edge * 5, fill: 'both' }).finished;
  });
  await Promise.all(sheets);
}

/** Listen: equaliser bars bounce, then rise until they fill the screen. */
async function raiseBars(node) {
  const count = Math.max(7, Math.round(innerWidth / 96));
  const to = (part) => `translateY(${100 - part * 100}%)`;
  await Promise.all(Array.from({ length: count }, (_, i) => {
    const bar = el('i', { className: 'equaliser' });
    node.append(bar);
    return bar.animate([
      { transform: to(0) },
      { transform: to(0.3 + Math.random() * 0.45), offset: 0.32 },
      { transform: to(0.12 + Math.random() * 0.25), offset: 0.58 },
      { transform: to(1) },
    ], { duration: 560, delay: Math.abs(i - count / 2) * 14, easing: 'ease-in-out', fill: 'both' }).finished;
  }));
}

/** Games, and any service without a show of its own: blocks drop and pile up. */
function dropBlocks(node) {
  const sheet = el('canvas', { className: 'sheet' });
  const scale = Math.min(devicePixelRatio, 2);
  Object.assign(sheet, { width: innerWidth * scale, height: innerHeight * scale });
  node.append(sheet);
  const paint = sheet.getContext('2d');
  paint.scale(scale, scale);
  const base = getComputedStyle(node).getPropertyValue('--paint');
  const side = Math.max(44, Math.max(innerWidth, innerHeight) / 18);
  const [columns, rows] = [Math.ceil(innerWidth / side), Math.ceil(innerHeight / side)];
  const blocks = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      blocks.push({ column, row, start: (rows - 1 - row) * 30 + Math.random() * 90, shade: Math.random() * 0.22 });
    }
  }
  return new Promise((resolve) => {
    let began = null;
    const frame = (now) => {
      began ??= now;
      let falling = false;
      paint.clearRect(0, 0, innerWidth, innerHeight);
      for (const { column, row, start, shade } of blocks) {
        const part = Math.min(1, (now - began - start) / 210);
        if (part < 1) falling = true;
        if (part <= 0) continue;
        const [x, y] = [column * side, (row * side + side) * part * part - side];
        paint.fillStyle = base;
        paint.fillRect(x, y, side, side);
        paint.fillStyle = `rgb(0 0 0 / ${shade})`;
        paint.fillRect(x, y, side, side);
        paint.fillStyle = 'rgb(255 255 255 / .55)';
        paint.fillRect(x + 4, y + 4, side - 8, 4);
        paint.fillRect(x + 4, y + 4, 4, side - 8);
        paint.lineWidth = 3;
        paint.strokeRect(x, y, side, side);
      }
      if (falling) requestAnimationFrame(frame); else resolve();
    };
    requestAnimationFrame(frame);
  });
}

/** True when this visit is somebody coming back from a service. */
export let returning = false;

/**
 * Coming home from a service: its window is still filling the screen. The
 * function returned sends it into its icon, once the desktop is ready.
 */
export function welcomeBack() {
  let left = null;
  try {
    left = JSON.parse(sessionStorage.getItem(LEFT_FOR));
    sessionStorage.removeItem(LEFT_FOR);
  } catch { /* storage is off */ }
  // The Back button can bring the page back exactly as it was, curtain and all.
  document.querySelector('.curtain')?.remove();
  returning = Boolean(left);
  if (!SHOWS[left?.icon] || still.matches) return () => {};
  const node = curtain(left.name, left.icon);
  node.classList.add('open', 'leaving');
  return async (find) => {
    node.remove();
    const icon = find(left.name);
    if (icon?.offsetWidth) await fly(node, { left: 0, top: 0, width: innerWidth, height: innerHeight }, icon);
  };
}

// ---- power

const screen = document.getElementById('screen');
const squash = (direction) => screen.animate([
  { transform: 'none', filter: 'none' },
  { transform: 'scaleY(.006)', filter: 'brightness(5)' },
], { duration: 230, easing: 'ease-in', direction }).finished;

/** An old screen going dark: the picture shrinks to a bright line, the line to nothing. */
export async function powerOff() {
  document.documentElement.classList.add('off');
  if (!still.matches) await squash('normal');
  screen.hidden = true;
  if (still.matches) return;
  const beam = el('div', { className: 'beam' });
  document.body.append(beam);
  await beam.animate({ transform: ['none', 'scaleX(0)'] }, { duration: 210, easing: 'ease-in', fill: 'forwards' }).finished;
  await pause(240);
  beam.remove();
}

export async function powerOn() {
  screen.hidden = false;
  if (!still.matches) await squash('reverse');
  document.documentElement.classList.remove('off');
}
