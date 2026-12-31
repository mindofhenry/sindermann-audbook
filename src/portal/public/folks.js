// The visitors. They stand on the taskbar or on top of a window, can be picked
// up and dropped, and say something when clicked. Some are drawn for this page
// (CAST), others are pictures from the visitors folder on the server. Two of
// the cast are having a duel (duel.js), pictures that stand next to each other
// get into a fight as well (scuffle.js), and the rest came to watch.
import { $, clamp, drag, el, small, still } from './dom.js';
import { ledges, onChange, wallItem } from './desktop.js';
import { createDuel, GUARD } from './duel.js';
import { cutout, dot, drawn, figure, fitDots } from './figure.js';
import { apart, createScuffle } from './scuffle.js';
import { area, footing, pick, put, quietTime, slide, truceSwitch } from './stage.js';
import { returning } from './transitions.js';

const CAST = [
  {
    sprite: 'kettle', name: 'Brother Kettle',
    lines: ['I am calm. That whistling is a calm whistle.', 'Somebody has to hold the banner.', 'Boil first, ask questions later.'],
  },
  {
    sprite: 'pepper', name: 'Pepper, the Discord bot', fell: 'Whoa!',
    lines: ["I'm Pepper, the bot. Type /play in Discord and I'll read to you.", 'I am the only seasoning allowed in here.', 'I remember your place in every book.'],
  },
  {
    sprite: 'thyme', name: 'Father Thyme',
    lines: ['Take your time. I have nothing but thyme.', 'Unabridged, please. Always unabridged.', 'Shh. Chapter two.'],
  },
  {
    sprite: 'dill', name: 'Major Dill',
    lines: ['Major Dill. Yes, it is a big deal.', 'I am a pickle. We do not discuss the brine.', 'Stand straight. This is a taskbar, not a sofa.'],
  },
  {
    sprite: 'cullender', name: 'Sir Cullender', fighter: true, fell: 'I had the high ground.',
    lines: ['No salt gets past me. Some water does.', 'It is a bread knife. It has seen things.', 'One is on guard until the clock says otherwise.'],
  },
  {
    sprite: 'sodium', name: 'Count Sodium', fighter: true, fell: 'Mind the glass!',
    lines: ['A pinch. Just let me in for a pinch.', 'Everything tastes better with me around.', 'You will miss me when there are fries.'],
  },
];

const folks = [];
const scenes = []; // the fights
let moves = 0; // how many times somebody was dragged somewhere
const busy = (folk) => scenes.some((one) => one.busy(folk));
const present = () => folks.filter((folk) => folk.node.offsetWidth);

// Whoever fights stands in front of whoever is watching.
const taskbar = (folk) => ({ id: null, left: 0, right: area.clientWidth, top: area.clientHeight, z: folk?.fighter || folk?.guest ? 2 : 1 });
/** What somebody is standing on. */
const ground = (folk) => ledges().find((one) => one.id === folk.on) ?? taskbar(folk);

/** What is under somebody whose feet are at x, y: the first window edge in sight, or the taskbar. */
function under(folk, x, y) {
  const all = ledges();
  const [edge] = all
    .filter((one) => x > one.left + 6 && x < one.right - 6 && one.top > y - 24 && one.top > folk.node.offsetHeight * 0.6)
    .filter((one) => !all.some((other) => other.z > one.z && x > other.left && x < other.right && one.top > other.top && one.top < other.bottom))
    .sort((a, b) => a.top - b.top);
  return edge ?? taskbar(folk);
}

const inside = (folk, x) => clamp(x, 4 - folk.node.offsetWidth * 0.3, area.clientWidth - folk.node.offsetWidth * 0.7);

function land(folk, floor) {
  folk.on = floor.id;
  folk.offset = folk.home = footing(folk) - floor.left;
  folk.falling = false;
  put(folk, folk.x, floor.top, floor.z);
  if (folk.fighter) duel.at(); // they fight wherever they are put
}

/**
 * Let go of somebody. They drop, or fly on when thrown at vx, vy (pixels a
 * second), bounce off the sides of the screen and land on what is below them,
 * or on `onto` when that is known already.
 */
async function fall(folk, { vx = 0, vy = 0, onto = null, delay = 0 } = {}) {
  const below = () => onto?.() ?? under(folk, footing(folk), folk.y);
  if (still.matches || (!vx && !vy && below().top - folk.y < 2)) return land(folk, below());
  folk.falling = true;
  const body = folk.figure;
  body.getAnimations().forEach((one) => one.cancel());
  await new Promise((resolve) => {
    let last = null;
    const frame = (now) => {
      if (folk.held || !folk.falling) return resolve(); // caught, or sent somewhere else
      const time = Math.min(0.04, (now - (last ?? now)) / 1000);
      last = now;
      delay -= time * 1000;
      if (delay > 0) return requestAnimationFrame(frame);
      vy += 1800 * dot * time;
      const x = folk.x + vx * time;
      if (x !== inside(folk, x)) vx *= -0.45;
      const floor = below();
      const y = folk.y + vy * time;
      put(folk, inside(folk, x), y, onto ? floor.z : 9000);
      body.style.rotate = `${clamp(vx / 40, -25, 25)}deg`;
      if (vy < 0 || y < floor.top) return requestAnimationFrame(frame);
      land(folk, floor);
      resolve();
    };
    requestAnimationFrame(frame);
  });
  body.style.rotate = '';
  if (!folk.held && !folk.falling) body.animate({ transform: ['scale(1.12, .84)', 'scale(.96, 1.05)', 'none'] }, { duration: 200, easing: 'steps(4, end)' });
}

/** Something on the desktop moved. Whoever stands on it moves along, or falls. */
function follow() {
  const edges = new Map(ledges().map((one) => [one.id, one]));
  for (const folk of present()) {
    if (folk.held || folk.falling) continue;
    const edge = edges.get(folk.on);
    if (!folk.on) {
      put(folk, inside(folk, folk.x), area.clientHeight, taskbar(folk).z);
    } else if (edge && folk.offset > 0 && folk.offset < edge.right - edge.left) {
      put(folk, edge.left + folk.offset - folk.node.offsetWidth / 2, edge.top, edge.z);
    } else {
      fall(folk).then(() => { if (!folk.held) say(folk, folk.fell ?? folk.lines[0]); });
    }
  }
}

const wide = (list) => list.reduce((sum, folk) => sum + folk.node.offsetWidth, 0);

/** Next to each other, close to the fight: `ring` is the side it is on. When it is tight they overlap. */
function lineUp(list, start, room, ring = 'left') {
  const spare = room - wide(list);
  const gap = spare > 0 ? Math.min(spare / list.length, 26 * dot) : spare / Math.max(1, list.length - 1);
  let x = start;
  if (spare > 0) x += ring === 'left' ? gap / 2 : spare - gap * (list.length - 0.5);
  else if (ring === 'left' && list.length === 1) x += spare;
  for (const folk of list) { folk.x = x; x += folk.node.offsetWidth + gap; }
}

/**
 * Everybody to their place: the fights on the taskbar, two onlookers on top of
 * the shelf, the rest on both sides of the fights. Who does not fit stays home.
 */
function gather({ above = 26, stagger = 0 } = {}) {
  for (const one of scenes) one.stop();
  for (const folk of folks) Object.assign(folk, { moved: 0 }).node.hidden = false;
  const all = present().sort((a, b) => a.rank - b.rank);
  const guests = all.filter((folk) => folk.guest);
  const pairs = [guests.slice(0, 2), all.filter((folk) => folk.fighter)].filter((pair) => pair.length === 2);
  const crowd = all.filter((folk) => !pairs.flat().includes(folk));
  const shelf = () => ledges().find((one) => one.id === 'shelf');
  const ledge = shelf();

  const up = [];
  const clear = ledge && under(crowd[0], ledge.left + 40, ledge.top).id === 'shelf'; // no window in front of its edge
  for (const folk of clear ? crowd : []) {
    if (up.length < 2 && folk.node.offsetHeight + 4 <= ledge.top && wide([...up, folk]) < ledge.right - ledge.left - 16) up.push(folk);
  }
  if (up.length) lineUp(up, ledge.left, ledge.right - ledge.left);

  // The taskbar, clear of the icons that come down that far and of a shelf that hangs low.
  const icons = [...$('icons').children].filter((item) => item.offsetLeft < 230 && item.offsetTop + item.offsetHeight > area.clientHeight - 80 * dot);
  const from = 4 + (small.matches ? 0 : Math.max(0, ...icons.map((item) => item.offsetLeft + item.offsetWidth)));
  const to = ledge && ledge.bottom > area.clientHeight - 54 * dot ? ledge.left - 6 : area.clientWidth - 4;
  const below = crowd.filter((folk) => !up.includes(folk));
  const invitees = wide(below.filter((folk) => folk.guest)) * 0.85; // they come before the cast
  const rings = [];
  let taken = 0;
  for (const pair of pairs) {
    const guard = pair[0].fighter ? GUARD : apart(...pair);
    const across = (guard + 48) * dot;
    if (rings.length && taken + across + invitees > (to - from) * 1.1) for (const folk of pair) folk.node.hidden = true;
    else { rings.push({ pair, guard, across }); taken += across; }
  }
  const squeeze = Math.min(1, (to - from) / taken);
  const spare = to - from - taken * squeeze;
  const [left, right] = [[], []];
  for (const folk of below) {
    if (wide([...left, ...right, folk]) * 0.85 > spare) folk.node.hidden = true;
    else (wide(left) <= wide(right) ? left : right).push(folk);
  }
  // With company on one side only, the fight stands in the middle, not against the other edge.
  const share = right.length ? spare * (wide(left) / wide([...left, ...right])) : left.length ? Math.max(spare / 2, wide(left) * 0.85) : 0;
  lineUp(left, from, share, 'right');
  lineUp(right, to - spare + share, spare - share);
  const gap = left.length + right.length ? 0 : spare / (rings.length + 1);
  let x = from + share;
  for (const { pair, guard, across } of rings) {
    x += gap + (across * squeeze) / 2;
    pair.forEach((folk, i) => { folk.x = x + (i ? 0.5 : -0.5) * guard * dot - folk.node.offsetWidth / 2; });
    x += (across * squeeze) / 2;
  }

  const here = [...left, ...rings.flatMap(({ pair }) => pair), ...right, ...up];
  here.forEach((folk, i) => { folk.node.tabIndex = i ? -1 : 0; }); // one stop for the Tab key, arrow keys from there
  return Promise.all(here.map((folk, i) => {
    const onto = () => (up.includes(folk) ? shelf() : null) ?? taskbar(folk);
    folk.falling = false;
    put(folk, folk.x, onto().top - above, onto().z);
    return fall(folk, { onto, delay: i * stagger });
  }));
}

// ---- talking

const bubble = el('p', { id: 'speech', hidden: true });
bubble.setAttribute('role', 'status');
let hush = null;
let speaker = null;

/** `quietly`: part of the fight. It does not interrupt anybody, and a screen reader need not read it out. */
function say(folk, text, { quietly = false } = {}) {
  if (quietly && speaker && speaker !== folk) return;
  speaker = folk;
  bubble.setAttribute('aria-live', quietly ? 'off' : 'polite');
  bubble.textContent = text;
  bubble.hidden = false;
  bubble.classList.remove('left', 'right');
  const { offsetWidth, offsetHeight } = bubble;
  const top = folk.y - folk.node.offsetHeight;
  const middle = footing(folk);
  let [x, y] = [clamp(middle - offsetWidth / 2, 8, area.clientWidth - offsetWidth - 8), top - offsetHeight - 13];
  if (y < 6) { // no room overhead, so beside the head
    const toRight = middle + folk.node.offsetWidth * 0.6 + offsetWidth < area.clientWidth;
    x = toRight ? middle + folk.node.offsetWidth * 0.6 : middle - folk.node.offsetWidth * 0.6 - offsetWidth;
    y = Math.max(6, top + folk.node.offsetHeight * 0.12);
    bubble.classList.add(toRight ? 'right' : 'left');
  }
  Object.assign(bubble.style, { left: `${Math.round(x)}px`, top: `${Math.round(y)}px` });
  bubble.style.setProperty('--tail', `${Math.round(middle - x)}px`);
  clearTimeout(hush);
  hush = setTimeout(() => quiet(), 1800 + text.length * 60);
}
/** Stop talking: whoever it is, or only this one. */
function quiet(folk = speaker) {
  if (folk !== speaker) return;
  speaker = null;
  bubble.hidden = true;
}

// ---- setting up

/** `body` is what they look like. `rank`: who gets a place first when there is not enough room for everybody. */
function welcome({ sprite = null, body = figure(sprite), name, lines, fell = null, fighter = false, guest = false, talks = false, rank = folks.length }) {
  const node = el('button', { type: 'button', className: `folk ${sprite ?? 'guest'}`, title: name }, body.node);
  node.setAttribute('aria-label', name);
  const folk = {
    sprite, name, lines, fell, fighter, guest, talks, rank, node, figure: body.node, show: body.show,
    on: null, offset: 0, home: 0, x: 0, y: 0, z: 1, held: false, falling: false, moved: 0, cheering: 0, next: 0,
  };
  node.addEventListener('click', () => {
    say(folk, folk.lines[folk.next++ % folk.lines.length]);
    if (!still.matches && !busy(folk)) folk.figure.animate({ transform: ['none', 'translateY(-14px)', 'none'] }, { duration: 200, easing: 'ease-out' });
  });
  node.addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const all = present().sort((a, b) => a.x - b.x);
    all[(all.indexOf(folk) + step + all.length) % all.length].node.focus({ preventScroll: true });
  });
  node.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    let from = null;
    let trail = [];
    drag(event, {
      move(dx, dy) {
        if (!folk.held) {
          // Where they are to be seen: they may be in the middle of a jump.
          const [box, seen] = [node, folk.figure].map((one) => one.getBoundingClientRect());
          from = [folk.x + (seen.left + seen.right - box.left - box.right) / 2, folk.y + (seen.top + seen.bottom - box.top - box.bottom) / 2];
          folk.held = true;
          for (const one of scenes) if (one.busy(folk)) one.stop();
          node.classList.add('held');
          quiet();
        }
        const now = performance.now();
        trail = [...trail.filter(([at]) => now - at < 90), [now, dx, dy]];
        put(folk, from[0] + dx, Math.min(from[1] + dy, area.clientHeight), 9000);
      },
      end() {
        folk.held = false;
        node.classList.remove('held');
        area.append(node); // in front of the others from now on
        folk.x = inside(folk, folk.x);
        // How fast the pointer was going when it let go.
        const recent = trail.filter(([at]) => performance.now() - at < 90);
        const [first, last] = [recent[0], recent.at(-1)];
        const speed = (i) => (recent.length > 1 ? clamp(((last[i] - first[i]) / Math.max(16, last[0] - first[0])) * 1000, -1900, 1900) : 0);
        const [vx, vy] = [speed(1), speed(2)];
        folk.moved = moves += 1;
        fall(folk, Math.hypot(vx, vy) > 250 ? { vx, vy: Math.min(vy, 0) } : {}).then(() => {
          if (neighbours()?.includes(folk)) scuffle.stop(); // whoever is fighting has company
        });
      },
    });
  });
  area.append(node);
  folks.push(folk);
  return folk;
}
for (const one of CAST) welcome(one);
area.append(bubble);

const invited = new Map(); // address of the picture -> a promise that settles once it is there

/** Pictures somebody put in the visitors folder on the server. They get a place before the cast does. */
export function invite(guests) {
  for (const { name, src, lines } of guests) {
    if (invited.has(src)) continue;
    const picture = el('img', { src, alt: '', draggable: false });
    invited.set(src, picture.decode().then(() => {
      const pixels = picture.naturalHeight <= 128; // small enough to be pixel art, so one dot is one dot
      const tall = pixels ? picture.naturalHeight : 60;
      // The tallest come first. Without lines of their own they say who they are.
      const folk = welcome({ guest: true, name, body: cutout(picture, tall), lines: lines.length ? lines : [`${name}.`], talks: lines.length > 0, rank: -tall });
      folk.node.classList.toggle('pixels', pixels);
      if (arrived) gather();
    }, () => {})); // not a picture after all
  }
}

// ---- everybody else, and who fights whom

/** Nobody in a fight, in the air or in somebody's hand. */
const watching = () => present().filter((folk) => !folk.held && !folk.falling && !busy(folk));
const cheer = (beats) => { for (const folk of watching()) if (!folk.fighter && Math.random() < 0.75) folk.cheering = beats + Math.floor(Math.random() * 3); };

/** What somebody stands on shakes for a moment. */
function jolt({ on }) {
  const node = on ? document.querySelector(`[data-window="${on}"]`) : $('taskbar');
  node.animate({ translate: ['0 0', '0 5px', '0 -3px', '0 0'] }, 170);
}

/**
 * Two pictures that stand next to each other, the left one first. Null when
 * they are all too far apart. Whoever was put somewhere last comes first, then
 * the tallest.
 */
function neighbours() {
  const guests = present().filter((folk) => folk.guest && !folk.held && !folk.falling).sort((a, b) => b.moved - a.moved || a.rank - b.rank);
  let closest = null;
  for (const [i, one] of guests.entries()) {
    for (const other of guests.slice(i + 1)) {
      const gap = Math.max(0, Math.abs(footing(one) - footing(other)) / dot - apart(one, other));
      if (one.on === other.on && gap < 40 && !(closest?.gap <= gap)) closest = { gap, pair: [one, other] };
    }
  }
  return closest?.pair.sort((a, b) => footing(a) - footing(b)) ?? null;
}

const [knight, rival] = ['cullender', 'sodium'].map((sprite) => folks.find((folk) => folk.sprite === sprite));
const duel = createDuel({ knight, rival, say, cheer, quiet });
const scuffle = createScuffle({ rivals: neighbours, ground, jolt, say, cheer });
scenes.push(duel, scuffle);

truceSwitch((truce) => {
  for (const one of scenes) one.stop();
  for (const folk of present()) folk.show('idle');
  const herald = [rival, ...folks].find((folk) => folk.sprite && folk.node.offsetWidth);
  if (truce && herald) say(herald, 'A truce. For now.'); else quiet();
});

/** While nothing else happens they breathe, blink, hop about, and cheer when somebody lands a hit. */
let beat = 0;
let arrived = false;
setInterval(() => {
  if (!arrived) return;
  for (const one of scenes) one.tick();
  if (quietTime()) return;
  beat += 1;
  watching().forEach((folk, i) => {
    if (folk.cheering > 0) {
      folk.cheering -= 1;
      folk.show('cheer', beat);
    } else if ((beat + i * 7) % 23 === 0) {
      folk.show('blink');
    } else {
      folk.show('idle', Math.floor((beat + i * 2) / 4));
      if (!folk.guest || Math.random() > 0.012) return;
      slide(folk, 0, 240, { hop: 9 });
      if (folk.talks && Math.random() < 0.4) say(folk, pick(folk.lines), { quietly: true });
    }
  });
}, 150);

wallItem('Put everyone back', () => gather());
small.addEventListener('change', () => gather());

let width = innerWidth;
let coming = false;
onChange(async () => {
  const resized = fitDots() || innerWidth !== width;
  width = innerWidth;
  if (arrived) return resized ? gather({ above: 0 }) : follow();
  if (coming) return;
  coming = true;
  await Promise.all([drawn(CAST.map((one) => one.sprite)), ...invited.values()]);
  area.classList.add('peopled');
  arrived = true;
  // They drop in from above, one after another.
  gather(returning ? { above: 0 } : { above: area.clientHeight + 90, stagger: 80 });
});
