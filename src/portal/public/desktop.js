// The desktop: windows you can move, resize, minimise and maximise, icons you
// can drag around, a taskbar and a Start menu. What goes inside the windows is
// app.js, the visitors are folks.js, the animations are transitions.js.
import { $, clamp, drag, el, small } from './dom.js';
import { fly, launch, powerOff, powerOn, rollUp, shake } from './transitions.js';

const area = $('desktop');
const STORE = 'desktop';
const LEAST = { w: 290, h: 170 };
const CELL = { w: 104, h: 96 };

const windows = new Map(); // id -> { id, node, task, title, icon, dialog, offered, opener, state }
const watchers = [];
let saved = {};
try { saved = JSON.parse(localStorage.getItem(STORE)) ?? {}; } catch { /* nothing saved, or storage is off */ }
let cells = saved.icons ?? {}; // icon name -> [column, row], once somebody has moved an icon
let links = [];
let front = null; // id of the window in front
let height = 10; // z-index of the window in front
let booted = false;

const px = (n) => `${Math.round(n)}px`;
const changed = () => { for (const tell of watchers) tell(); };
const shown = () => [...windows.values()].filter((w) => !w.node.hidden);

function save() {
  if (!booted || small.matches) return; // a phone has one layout, so there is nothing to remember
  const states = Object.fromEntries([...windows.values()].filter((w) => !w.dialog).map((w) => [w.id, w.state]));
  try { localStorage.setItem(STORE, JSON.stringify({ windows: states, icons: cells })); } catch { /* private browsing */ }
}

// ---- windows

function place({ node, state }) {
  const width = Math.min(state.w, area.clientWidth - 12);
  // Keep enough of the title bar in reach to drag the window back.
  const x = clamp(state.x, 90 - width, area.clientWidth - 90);
  const y = clamp(state.y, 0, area.clientHeight - 50);
  node.classList.toggle('max', state.max);
  Object.assign(node.style, {
    left: px(x),
    top: px(y),
    width: px(width),
    height: state.h ? px(state.h) : '',
    maxHeight: state.h ? '' : px(Math.max(LEAST.h, area.clientHeight - y - 14)),
  });
}

function show(w) {
  w.node.hidden = !w.state.open || w.state.min;
  w.task.hidden = !w.state.open;
  if (!w.node.hidden) place(w);
}

function raise(id) {
  front = id;
  for (const w of windows.values()) {
    w.node.classList.toggle('front', w.id === id);
    w.task.setAttribute('aria-pressed', String(w.id === id));
  }
  if (id) windows.get(id).node.style.zIndex = String(height += 1);
  changed();
}

function raiseNext() {
  const [next] = shown().sort((a, b) => b.node.style.zIndex - a.node.style.zIndex);
  raise(next?.id ?? null);
}

/** Open a window or bring it back. It flies out of whatever was clicked. */
export async function open(id, opener = null) {
  const w = windows.get(id);
  if (!w?.offered) return;
  const from = (opener ?? w.task).getBoundingClientRect();
  const wasHidden = w.node.hidden;
  if (opener) w.opener = opener;
  Object.assign(w.state, { open: true, min: false });
  if (w.dialog && wasHidden) centre(w);
  show(w);
  raise(id);
  save();
  if (wasHidden) await fly(w.node, from.width ? from : w.task, w.node);
  if (front !== id) return;
  // On a phone, focusing a text field would pull up the keyboard.
  const field = small.matches ? null : w.node.querySelector('input[type="search"], input[type="text"]');
  (field ?? w.node.querySelector('.buttons button') ?? w.node).focus({ preventScroll: true });
}

function centre(w) {
  w.node.hidden = false;
  place(w);
  w.state.x = (area.clientWidth - w.node.offsetWidth) / 2;
  w.state.y = (area.clientHeight - w.node.offsetHeight) * 0.4;
}

async function minimise(id) {
  const w = windows.get(id);
  const from = w.node.getBoundingClientRect();
  w.state.min = true;
  show(w);
  raiseNext();
  save();
  await fly(w.node, from, w.task);
}

async function close(id) {
  const w = windows.get(id);
  await rollUp(w.node);
  Object.assign(w.state, { open: false, min: false, max: false });
  show(w);
  raiseNext();
  save();
  (w.opener?.isConnected && w.opener.offsetWidth ? w.opener : $('start')).focus({ preventScroll: true });
}

async function maximise(id) {
  const w = windows.get(id);
  const from = w.node.getBoundingClientRect();
  w.state.max = !w.state.max;
  show(w);
  name(w);
  changed();
  save();
  await fly(w.node, from, w.node);
}

function name(w) {
  w.node.querySelector('.maximise')?.setAttribute('aria-label', `${w.state.max ? 'Restore' : 'Maximise'} ${w.title}`);
}

function resize(event, w, edge) {
  if (event.button) return;
  event.stopPropagation();
  const { offsetLeft: x, offsetTop: y, offsetWidth: width, offsetHeight: tall } = w.node;
  raise(w.id);
  drag(event, {
    move(dx, dy) {
      const { state } = w;
      if (edge.includes('e')) state.w = Math.max(LEAST.w, width + dx);
      if (edge.includes('s')) state.h = Math.max(LEAST.h, tall + dy);
      if (edge.includes('w')) { state.w = Math.max(LEAST.w, width - dx); state.x = x + width - state.w; }
      if (edge.includes('n')) { state.h = clamp(tall - dy, LEAST.h, y + tall); state.y = y + tall - state.h; }
      place(w);
      changed();
    },
    end: save,
  });
}

for (const node of document.querySelectorAll('.window')) {
  const { window: id, icon, dialog, invited, tucked } = node.dataset;
  const w = {
    id, node, icon,
    title: node.querySelector('h2').textContent,
    dialog: dialog !== undefined,
    tucked: tucked !== undefined, // in the Start menu, but without an icon on the desktop
    offered: invited === undefined, // the others wait until the server says this person may use them
    opener: null,
    state: { open: false, min: false, max: false, x: 0, y: 0, w: 420, h: 0 },
  };
  windows.set(id, w);
  node.tabIndex = -1;

  const bar = node.querySelector('.bar');
  const controls = el('div', { className: 'controls' });
  const control = (kind, text, act) => {
    const button = el('button', { type: 'button', className: kind });
    button.setAttribute('aria-label', `${text} ${w.title}`);
    button.addEventListener('click', () => act(id));
    controls.append(button);
  };
  if (!w.dialog) {
    control('minimise', 'Minimise', minimise);
    control('maximise', 'Maximise', maximise);
    for (const edge of ['n', 'e', 's', 'w', 'ne', 'nw', 'sw', 'se']) {
      const grip = el('div', { className: `edge ${edge}` });
      grip.addEventListener('pointerdown', (event) => resize(event, w, edge));
      node.append(grip);
    }
    bar.addEventListener('dblclick', (event) => { if (!event.target.closest('button') && !small.matches) maximise(id); });
  }
  control('close', 'Close', close);
  bar.append(controls);
  bar.addEventListener('pointerdown', (event) => {
    if (event.button || small.matches || w.state.max || event.target.closest('button')) return;
    const { offsetLeft: x, offsetTop: y } = node;
    drag(event, {
      move(dx, dy) { Object.assign(w.state, { x: x + dx, y: y + dy }); place(w); changed(); },
      end() { Object.assign(w.state, { x: node.offsetLeft, y: node.offsetTop }); save(); },
    });
  });
  for (const button of node.querySelectorAll('[data-close]')) button.addEventListener('click', () => close(id));

  w.task = el('button', { type: 'button', className: 'task', hidden: true }, el('img', { src: `/icon-${icon}.svg`, alt: '' }), el('span', { textContent: w.title }));
  w.task.addEventListener('click', () => {
    if (front === id && !w.state.min) minimise(id);
    else if (w.state.min) open(id);
    else raise(id);
  });
  $('tasks').append(w.task);
  for (const type of ['pointerdown', 'focusin']) node.addEventListener(type, () => { if (front !== id && !node.hidden) raise(id); });
}

// ---- icons, the Start menu and everything else that starts a program

/** A link or button that starts something: a service, a window, or the "coming soon" box. */
export function launcher(program, className) {
  const inside = [el('img', { src: `/icon-${program.icon}.svg`, alt: '', draggable: false }), el('span', { className: 'name', textContent: program.name })];
  if (program.url) {
    const link = el('a', { href: program.url, className, draggable: false }, ...inside);
    link.addEventListener('click', (event) => {
      // Asking for a new tab or window still gets one.
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      launch(program, link);
    });
    return link;
  }
  const button = el('button', { type: 'button', className }, ...inside);
  button.addEventListener('click', async () => {
    if (program.window) return open(program.window, button);
    $('soon-name').textContent = program.name;
    await open('soon', button);
    shake(windows.get('soon').node);
  });
  return button;
}

const programsHere = () => [...windows.values()]
  .filter((w) => w.offered && !w.dialog)
  .map((w) => ({ name: w.title, icon: w.icon, window: w.id, tucked: w.tucked }));

function renderPrograms() {
  $('icons').replaceChildren(...[...links, ...programsHere().filter((program) => !program.tucked)].map((program) => {
    const icon = launcher(program, 'icon');
    const item = el('li', {}, icon);
    item.dataset.name = program.name;
    icon.addEventListener('pointerdown', (event) => moveIcon(event, item));
    return item;
  }));
  const entry = (program) => el('li', {}, launcher(program, 'entry'));
  const line = () => el('li', { className: 'rule' });
  $('start-menu').querySelector('ul').replaceChildren(
    ...links.map(entry), ...(links.length ? [line()] : []),
    ...programsHere().map(entry), line(),
    entry({ name: 'Shut down…', icon: 'shutdown', window: 'shutdown' }));
  lineUp();
}

const grid = () => ({
  columns: Math.max(1, Math.floor((area.clientWidth - 10) / CELL.w)),
  rows: Math.max(1, Math.floor((area.clientHeight - 12) / CELL.h)),
});

/** Icons stand on a grid: where somebody left them, and otherwise in columns from the top left. */
function lineUp() {
  const { columns, rows } = grid();
  const taken = new Set();
  const put = (item, column, row) => {
    taken.add(`${column},${row}`);
    item.cell = [column, row];
    Object.assign(item.style, { left: px(10 + column * CELL.w), top: px(12 + row * CELL.h) });
  };
  const homeless = [];
  for (const item of $('icons').children) {
    const [column, row] = cells[item.dataset.name] ?? [];
    if (column < columns && row < rows && !taken.has(`${column},${row}`)) put(item, column, row);
    else homeless.push(item);
  }
  let next = 0;
  for (const item of homeless) {
    while (taken.has(`${Math.floor(next / rows)},${next % rows}`)) next += 1;
    put(item, Math.floor(next / rows), next % rows);
  }
}

function moveIcon(event, item) {
  if (event.button || small.matches) return;
  const { offsetLeft: x, offsetTop: y } = item;
  pick([item]);
  drag(event, {
    move(dx, dy) {
      item.classList.add('held');
      Object.assign(item.style, { left: px(x + dx), top: px(y + dy) });
    },
    end() {
      item.classList.remove('held');
      const { columns, rows } = grid();
      const cell = [
        clamp(Math.round((item.offsetLeft - 10) / CELL.w), 0, columns - 1),
        clamp(Math.round((item.offsetTop - 12) / CELL.h), 0, rows - 1),
      ];
      const all = [...$('icons').children];
      const other = all.find((one) => one !== item && String(one.cell) === String(cell));
      if (other) other.cell = item.cell; // two icons on one spot trade places
      item.cell = cell;
      cells = Object.fromEntries(all.map((one) => [one.dataset.name, one.cell]));
      lineUp();
      save();
    },
  });
}

function pick(items) {
  for (const item of $('icons').children) item.classList.toggle('picked', items.includes(item));
}

// Dragging across the empty desktop draws a box and picks the icons in it.
area.addEventListener('pointerdown', (event) => {
  if (event.target !== area || event.button) return;
  pick([]);
  if (small.matches) return;
  const { clientX: x, clientY: y } = event;
  const band = el('div', { className: 'band' });
  drag(event, {
    move(dx, dy) {
      const [left, top, right, bottom] = [Math.min(x, x + dx), Math.min(y, y + dy), Math.max(x, x + dx), Math.max(y, y + dy)];
      area.append(band);
      Object.assign(band.style, { left: px(left), top: px(top), width: px(right - left), height: px(bottom - top) });
      pick([...$('icons').children].filter((item) => {
        const box = item.getBoundingClientRect();
        return box.left < right && box.right > left && box.top < bottom && box.bottom > top;
      }));
    },
    end() { band.remove(); },
  });
});

// ---- menus

const popups = [];
/** A menu that goes away on Escape, on a click elsewhere, and once something in it is picked. */
function popup(menu, opener = null) {
  const items = () => [...menu.querySelectorAll('a, button')];
  const self = {
    get open() { return !menu.hidden; },
    set(on, { focus = false } = {}) {
      menu.hidden = !on;
      opener?.setAttribute('aria-expanded', String(on));
      if (focus) (on ? items()[0] : opener)?.focus({ preventScroll: true });
    },
  };
  document.addEventListener('pointerdown', (event) => {
    if (self.open && !menu.contains(event.target) && !opener?.contains(event.target)) self.set(false);
  });
  menu.addEventListener('click', (event) => { if (event.target.closest('a, button')) self.set(false); });
  menu.addEventListener('keydown', (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const all = items();
    all[(all.indexOf(document.activeElement) + step + all.length) % all.length].focus();
  });
  popups.push(self);
  return self;
}

const startMenu = popup($('start-menu'), $('start'));
$('start').addEventListener('click', () => startMenu.set(!startMenu.open, { focus: true }));

const wallMenu = popup($('wall-menu'));
/** Add a line to the menu you get by right-clicking the desktop. */
export function wallItem(text, act) {
  const button = el('button', { type: 'button', className: 'entry', textContent: text });
  button.addEventListener('click', act);
  $('wall-menu').append(el('li', {}, button));
}
area.addEventListener('contextmenu', (event) => {
  if (event.target !== area) return;
  event.preventDefault();
  wallMenu.set(true, { focus: true });
  const { offsetWidth, offsetHeight } = $('wall-menu');
  Object.assign($('wall-menu').style, {
    left: px(clamp(event.clientX, 4, innerWidth - offsetWidth - 4)),
    top: px(clamp(event.clientY, 4, area.clientHeight - offsetHeight - 4)),
  });
});
wallItem('Cascade windows', () => {
  const { x, y } = layout().home;
  shown().forEach((w, i) => { Object.assign(w.state, { max: false, x: x + i * 36, y: y + i * 36 }); place(w); raise(w.id); });
  save();
});
wallItem('Minimise all windows', () => { for (const w of shown()) minimise(w.id); });
wallItem('Line up icons', () => { cells = {}; lineUp(); save(); });

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  const menu = popups.find((one) => one.open);
  if (menu) menu.set(false, { focus: true });
  else if (windows.get(front)?.dialog) close(front);
});

// ---- clock and power

function tick() {
  const now = new Date();
  $('clock').textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  $('clock').title = now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  setTimeout(tick, 60_000 - (now.getSeconds() * 1000 + now.getMilliseconds()));
}
tick();

$('shutdown-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const next = new FormData(event.target).get('next');
  await close('shutdown');
  await powerOff();
  if (next === 'restart') {
    booted = false; // so nothing is saved again on the way out
    try { localStorage.removeItem(STORE); } catch { /* storage is off */ }
    location.reload();
    return;
  }
  $('off').hidden = false;
  $('off').focus();
});
async function wake() {
  $('off').hidden = true;
  await powerOn();
  $('start').focus();
}
$('off').addEventListener('click', wake);
$('off').addEventListener('keydown', (event) => { if (!['Enter', ' ', 'Tab', 'Shift'].includes(event.key)) wake(); });

// ---- starting up

/** Where windows go until somebody moves them: Home beside the icons, the shelf next to it and lower. */
function layout() {
  const { clientWidth: across, clientHeight: down } = area;
  const icons = 26 + Math.ceil($('icons').children.length / grid().rows) * CELL.w;
  const roomy = clamp(across / 1600, 1, 1.4); // bigger windows on a big screen
  const x = icons + clamp((across - icons - 1280 * roomy) * 0.3, 0, 260);
  const y = clamp((down - 560) * 0.14, 14, 64);
  const beside = across - x >= 1040; // enough room for the shelf next to Home
  const home = { x, y, w: clamp(across - x - (beside ? 440 : 26), LEAST.w, 780 * roomy) };
  const next = home.x + home.w + 28;
  return {
    home,
    shelf: { x: beside ? next : x + 60, y: clamp(Math.min(down * 0.335, down - 420), 150, 460), // room for two visitors on top
      w: beside ? clamp(across - next - 28, 330, 470 * Math.min(roomy, 1.15)) : 470, open: beside },
    add: { x: x + 70, y: y + 46, w: 600 },
    upload: { x: x + 100, y: y + 70, w: 580 },
    prowlarr: { x: x + 130, y: y + 94, w: 620 },
    help: { x: x + 160, y: y + 30, w: 480, h: clamp(down - y - 70, LEAST.h, 620) },
    data: { x: x + 50, y: y + 20, w: 600, h: clamp(down - y - 60, LEAST.h, 640) },
    soon: { w: 420 },
    shutdown: { w: 470 },
  };
}

/** Service links from the server. They become icons and lines in the Start menu. */
export function addLinks(programs) {
  links = programs;
}

/** Switch a window on or off that only some people may use. */
export function offer(id, yes) {
  const w = windows.get(id);
  if (w.offered === yes) return;
  w.offered = yes;
  if (!booted) return;
  if (!yes) { w.state.open = false; show(w); }
  renderPrograms();
}

export function rename(id, title) {
  const w = windows.get(id);
  w.title = title;
  for (const node of [w.node.querySelector('h2'), w.task.querySelector('span')]) node.textContent = title;
}

/** Everything is known now: put the icons out and open the windows that were open last time. */
export function boot() {
  if (booted) return;
  renderPrograms();
  const places = layout();
  const before = small.matches ? null : saved.windows;
  for (const w of windows.values()) {
    Object.assign(w.state, places[w.id], before?.[w.id]);
    if (!before) w.state.open = w.id === 'home' || (w.id === 'shelf' && places.shelf.open && !small.matches);
    if (!w.offered) w.state.open = false;
    name(w);
  }
  booted = true;
  document.body.classList.remove('busy');
  for (const w of [...windows.values()].reverse()) {
    show(w);
    if (!w.node.hidden) raise(w.id); // Home comes first in the page, so it ends up in front
  }
  changed();
}

addEventListener('resize', () => {
  if (!booted) return;
  for (const w of shown()) place(w);
  lineUp();
  changed();
});

// ---- for the visitors

/** The top edges somebody could stand on: every open window that does not fill the screen. */
export function ledges() {
  if (small.matches) return [];
  return shown().filter((w) => !w.state.max).map(({ id, node }) => ({
    id,
    left: node.offsetLeft,
    right: node.offsetLeft + node.offsetWidth,
    top: node.offsetTop,
    bottom: node.offsetTop + node.offsetHeight,
    z: Number(node.style.zIndex),
  }));
}

/** Is there a window at x, y in front of something with this z-index? */
export function covered(x, y, z) {
  return shown().some(({ node }) => Number(node.style.zIndex) > z
    && x >= node.offsetLeft && x <= node.offsetLeft + node.offsetWidth && y >= node.offsetTop && y <= node.offsetTop + node.offsetHeight);
}

/** Is this window open, in front of you or down on the taskbar? */
export const isOpen = (id) => windows.get(id).state.open;

/** Bring an open window to the front and leave the cursor where it is. */
export function toFront(id) {
  if (front !== id && !windows.get(id).node.hidden) raise(id);
}

/** Show on the taskbar how something in a window is going, or nothing with null. */
export function badge(id, state, words) {
  const { task, title } = windows.get(id);
  if (state) task.dataset.state = state;
  else delete task.dataset.state;
  task.querySelector('span').textContent = state ? `${title}: ${words}` : title;
}

/** Call `tell` whenever a window opens, closes, moves or changes places with another. */
export function onChange(tell) {
  watchers.push(tell);
}
