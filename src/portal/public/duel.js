// The duel on the taskbar. Sir Cullender keeps Count Sodium out of the Salt
// Free Zone. Every hit spills salt, and an empty shaker is shut down until he
// comes back refilled. Distances are in dots, the pixels of the drawings.
import { clamp, el } from './dom.js';
import { dot } from './figure.js';
import { area, between, burst, footing, pick, put, quietTime, scene, seen, shout, slide } from './stage.js';

export const GUARD = 84; // how far apart they wait
const FULL = 5; // hits until the shaker is empty

const TAUNTS = ['En garde, saucepan!', 'You are full of holes!', 'One pinch! One!', 'I season whom I please!'];
const RETURNS = ['There is always more salt.', 'I have been refilled.', 'Where were we?', 'I shall take this with a grain of me.'];
const ERRORS = [
  'This condiment has performed an illegal operation and will be shut down.',
  'SALT.EXE has stopped seasoning.',
  'Not enough sodium to complete this duel.',
  'The shaker is empty. Please do not refill it.',
];

export function createDuel({ knight, rival, say, cheer, quiet }) {
  const both = [knight, rival];
  let salt = FULL;
  let facing = 1; // 1 when the count is on the right
  let middle = null; // where on the taskbar they fight

  const pose = (folk, name, step = 0) => folk.show(name, step, folk === rival ? FULL - salt : 0);
  const gap = () => Math.abs(footing(rival) - footing(knight)) / dot;
  /** Forward, towards the other one. */
  const ahead = (folk, by, ms, how) => slide(folk, (folk === knight ? facing : -facing) * by, ms, how);

  function face() {
    facing = footing(rival) >= footing(knight) ? 1 : -1;
    for (const folk of both) folk.node.classList.toggle('turned', facing < 0);
  }

  async function fight(beat) {
    /** Walk to these places on the taskbar, both at once. */
    async function walk(places) {
      const trips = places.map(([folk, x]) => ({ folk, by: (x - footing(folk)) / dot })).filter(({ by }) => Math.abs(by) > 1.5);
      if (!trips.length) return;
      const ms = Math.max(140, ...trips.map(({ by }) => Math.abs(by) * 9));
      for (const { folk, by } of trips) slide(folk, by, ms, { easing: 'linear' });
      for (let step = 0, left = ms; left > 0; step += 1, left -= 110) {
        for (const { folk } of trips) pose(folk, 'walk', step);
        await beat(Math.min(110, left));
      }
    }

    async function breathe(ms) {
      for (let left = ms, step = 0; left > 0; left -= 260, step += 1) {
        pose(knight, step % 9 === 8 ? 'blink' : 'idle', step);
        pose(rival, 'idle', step + 1);
        await beat(Math.min(260, left));
      }
    }

    async function enGarde() {
      face();
      const now = (footing(knight) + footing(rival)) / 2;
      const to = clamp(now + clamp(middle - now, -30 * dot, 30 * dot), 62 * dot, Math.max(62 * dot, area.clientWidth - 62 * dot));
      const half = (facing * (GUARD + between(-2, 8)) * dot) / 2;
      await walk([[knight, to - half], [rival, to + half]]);
      await breathe(between(90, 420));
    }

    const tip = (up, ms) => burst('spark', knight, facing * 52, up, ms); // where the point of the knife ends up

    function wound(amount, word) {
      salt = Math.max(0, salt - amount);
      quiet(rival);
      pose(rival, 'hit', 0);
      burst('spark', rival, -facing * 9, 32);
      burst('puff', rival, facing * 3, 54, 80);
      spill(rival, facing, 9 + amount * 7);
      shout(word, rival, 0, 62);
    }

    // ---- exchanges. The first four hurt nobody.

    async function clash() {
      pose(knight, 'raise');
      await beat(170);
      ahead(knight, gap() - 64, 100);
      await beat(70);
      pose(rival, 'block');
      pose(knight, 'slash', 0);
      tip(28);
      await beat(85); // everything stands still for a moment when steel meets steel
      pose(knight, 'slash', 1);
      ahead(rival, -7, 130);
      await beat(180);
    }

    async function parry() {
      pose(rival, 'raise');
      await beat(190);
      ahead(rival, gap() - 80, 80);
      pose(rival, 'lunge', 0);
      pose(knight, 'block');
      await beat(60);
      burst('spark', knight, facing * 23, 24);
      ahead(knight, -5, 120);
      await beat(90);
      pose(rival, 'lunge', 1);
      await beat(150);
    }

    async function flurry() {
      ahead(knight, gap() - 64, 110);
      for (let i = 0, blows = 3 + Math.floor(Math.random() * 3); i < blows; i += 1) {
        pose(knight, 'raise');
        pose(rival, i % 2 ? 'raise' : 'idle');
        await beat(75);
        pose(knight, 'slash', 0);
        pose(rival, 'block');
        tip(between(22, 38), 40);
        ahead(rival, -4, 70);
        ahead(knight, 4, 70);
        await beat(75);
      }
      pose(knight, 'slash', 1);
      ahead(rival, -8, 150, { hop: 4 });
      await beat(170);
    }

    async function lockBlades() {
      const crossed = (up, ms) => burst('spark', knight, facing * 46, up, ms);
      pose(knight, 'raise');
      await beat(150);
      ahead(knight, gap() - 58, 90);
      pose(knight, 'slash', 1);
      pose(rival, 'block');
      crossed(22);
      for (let i = 0; i < 12; i += 1) {
        const push = (i < 6 ? -1 : 1) * (i % 2 ? 2 : -1);
        for (const folk of both) slide(folk, push * facing, 60);
        if (i % 4 === 3) crossed(between(18, 30), 35);
        await beat(75);
      }
      crossed(24);
      shout('KRRNG', knight, facing * 46, 48);
      for (const folk of both) ahead(folk, -12, 190, { hop: 6 });
      pose(knight, 'block');
      await beat(210);
    }

    /** The count gets through: the colander slides over the knight's eyes. */
    async function touche() {
      pose(rival, 'raise');
      await beat(210);
      ahead(rival, gap() - 70, 80);
      pose(rival, 'lunge', 0);
      await beat(55);
      pose(knight, 'hit', 0);
      burst('spark', knight, facing * 10, 22);
      shout('BONK', knight, 0, 60);
      ahead(knight, -11, 180, { hop: 6 });
      await beat(100);
      pose(rival, 'lunge', 1);
      await beat(90);
      if (Math.random() < 0.6) say(rival, pick(TAUNTS), { quietly: true });
      for (let i = 0; i < 9; i += 1) {
        pose(knight, 'hit', 1);
        pose(rival, 'laugh', i);
        await beat(110);
      }
    }

    async function cut() {
      pose(knight, 'raise');
      await beat(170);
      ahead(knight, gap() - 54, 100);
      await beat(70);
      pose(knight, 'slash', 0);
      wound(1, pick(['CLANG', 'TINK', 'CRACK']));
      await beat(100);
      ahead(rival, -15, 220, { hop: 9 });
      pose(knight, 'slash', 1);
      cheer(3);
      await beat(210);
      pose(rival, 'hit', 1);
      await beat(180);
    }

    async function leap() {
      pose(knight, 'raise');
      await beat(120);
      pose(knight, 'leap');
      ahead(knight, gap() - 52, 380, { hop: 34 });
      await beat(200);
      pose(rival, 'block');
      await beat(150);
      pose(knight, 'slash', 0);
      wound(salt > 2 ? 2 : 1, 'KABONK');
      await beat(130);
      pose(knight, 'slash', 1);
      ahead(rival, -20, 260, { hop: 13 });
      cheer(5);
      await beat(270);
      pose(rival, 'hit', 1);
      await beat(230);
    }

    /** Empty. He goes down, an error box says so, and he is gone for a while. */
    async function shutDown() {
      ahead(rival, -12, 260, { hop: 15 });
      await beat(230);
      pose(rival, 'down', 0);
      burst('puff', rival, 0, 14, 80);
      spill(rival, facing, 6);
      await beat(80);
      pose(rival, 'down', 1);
      cheer(12);
      const box = seen(rival) ? errorBox(rival) : null;
      try {
        for (let i = 0; i < 20; i += 1) {
          pose(knight, i < 13 ? 'cheer' : 'idle', i);
          await beat(150);
        }
        box?.classList.add('pressed');
        await beat(170);
      } finally {
        box?.remove();
      }
      burst('puff', rival, 0, 14, 90);
      rival.node.classList.add('away');
      salt = FULL;
      for (let step = 0, breaks = between(21, 35); step < breaks; step += 1) {
        pose(knight, step % 7 === 6 ? 'blink' : 'idle', step);
        await beat(420);
      }
      // Back in from the side of the screen he was thrown towards.
      put(rival, (facing > 0 ? area.clientWidth + 30 * dot : -30 * dot) - rival.node.offsetWidth / 2, rival.y);
      rival.node.classList.remove('away');
      await walk([[rival, footing(knight) + facing * (GUARD + 6) * dot]]);
      say(rival, pick(RETURNS), { quietly: true });
      await breathe(1500);
    }

    for (;;) {
      await enGarde();
      while (salt > 0) {
        for (let i = Math.floor(Math.random() * 3); i > 0; i -= 1) { await pick([clash, parry, flurry, lockBlades])(); await enGarde(); }
        if (Math.random() < 0.25) { await touche(); await enGarde(); }
        await pick([cut, cut, leap])();
        if (salt > 0) await enGarde();
      }
      await shutDown();
    }
  }

  const duel = scene({
    who: () => both,
    ready: () => !quietTime() && both.every((folk) => folk.on === null && !folk.held && !folk.falling) && both.some(seen),
    play(beat) {
      middle ??= (footing(knight) + footing(rival)) / 2;
      return fight(beat);
    },
    calm() {
      for (const folk of both) {
        folk.figure.getAnimations().forEach((one) => one.cancel());
        pose(folk, 'idle');
      }
      rival.node.classList.remove('away');
      if (salt === 0) salt = FULL;
      face();
    },
  });
  return Object.assign(duel, {
    /** Fight around this place from now on, or around wherever they stand. */
    at(x = null) { middle = x; },
  });
}

/** Salt flies out of the shaker, bounces once and lies on the taskbar for a while. */
function spill(folk, facing, count) {
  const [x, y] = [footing(folk), folk.y - 48 * dot];
  for (let i = 0; i < count; i += 1) {
    const size = Math.random() < 0.25 ? 2 : 1;
    const grain = el('i', { className: 'grain' });
    grain.style.setProperty('--size', size);
    area.append(grain);
    const [vx, vy, pull] = [facing * between(-26, 74) * dot, -between(30, 130) * dot, 430 * dot];
    const deep = (48 - size) * dot;
    const flight = (-vy + Math.sqrt(vy * vy + 2 * pull * deep)) / pull;
    const path = Array.from({ length: 9 }, (_, k) => {
      const t = (flight * k) / 8;
      return `translate(${x + vx * t}px, ${y + vy * t + (pull * t * t) / 2}px)`;
    });
    const land = x + vx * flight;
    path.push(`translate(${land + vx * 0.05}px, ${y + deep - 5 * dot}px)`, `translate(${land + vx * 0.1}px, ${y + deep}px)`);
    grain.animate({ transform: path }, { duration: flight * 1250, fill: 'forwards' });
    setTimeout(() => grain.remove(), between(3500, 6500));
  }
}

function errorBox(folk) {
  const box = el('div', { className: 'oops' },
    el('div', { className: 'bar' }, el('h2', { textContent: folk.name })),
    el('p', { textContent: pick(ERRORS) }), el('span', { textContent: 'OK' }));
  box.setAttribute('aria-hidden', 'true');
  area.append(box);
  Object.assign(box.style, {
    left: `${clamp(Math.round(footing(folk) - box.offsetWidth / 2), 6, area.clientWidth - box.offsetWidth - 10)}px`,
    top: `${Math.round(folk.y - 38 * dot - box.offsetHeight)}px`,
  });
  return box;
}
