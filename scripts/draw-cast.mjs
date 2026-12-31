// Draws everybody who lives on the desktop, frame by frame.
//   node scripts/draw-cast.mjs                    draws the page's pictures again
//   node scripts/draw-cast.mjs preview <folder>   the frames side by side, enlarged
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Cel, png } from './pixels.mjs';

const RED = ['#E5383B', '#A4161A', '#FF8A80'], STEEL = ['#C9D2DE', '#8592A6', '#FFFFFF'], COAL = ['#3A4050', '#1E222C', '#626B80'];
const WOOD = ['#E8963A', '#A85A18', '#FFC57A'], LEATHER = ['#8F5428', '#5E3415', '#BD7A45'], GOLD = ['#FFD02E', '#C98A10', '#FFF0A0'];
const WHITE = ['#FFFFFF', '#C4CCDA', '#FFFFFF'], VIOLET = ['#7C63E6', '#4D38AE', '#AD9CFF'], PINK = ['#FF97C4', '#D4578F', '#FFD0E4'];
const GREEN = ['#58B947', '#2F7D32', '#A5E86F'], GLASS = ['#BFE6F5', '#8CC3DA', '#FFFFFF'];
const INK = '#000', NIGHT = '#171A22';

// ---- Sir Cullender, who holds the line. A colander for a helmet, a stock pot
// for a breastplate, a pot lid for a shield, and a bread knife.
const knife = (u, v) => {
  if (u >= -7 && u < 4 && Math.abs(v) <= 1.5) return v < -0.4 ? WOOD[2] : WOOD[0];
  if (u < 4 || u > 31 || v < -2.5 + Math.max(0, u - 27) * 0.8 || v > 2.5 || (v > 1.4 && Math.floor(u) % 3 === 0)) return null;
  return v < -0.5 ? '#FFFFFF' : v < 1.4 ? '#DCE4EE' : '#98A4B5';
};
function knight({ up = 0, dx = 0, tilt = dx, feet = [0, 0], lift = [0, 0], hand = [-13, 47], turn = 108, lid = [16, 47], eyes = 'set', slip = 0, sweep = null } = {}) {
  const o = new Cel(104, 64); const cx = 42, x = cx + dx, h = cx + tilt;
  if (sweep) smear(o, x - 2, 42 + up, ...sweep);
  // far arm and the lid
  const shield = () => {
    const [lx, ly] = [x + lid[0], lid[1] + up];
    o.part(o.limb(x + 6, 45 + up, lx - 2, ly, 5), COAL);
    o.part(o.oval(lx, ly, 5.4, 10.4), STEEL, { sx: 3 }); o.part(o.oval(lx + 1, ly, 3, 7.2), ['#DEE5EE', '#A9B5C6', '#FFFFFF'], { sx: 1, line: '#5B6679' });
    o.part(o.box(lx + 4, ly - 2, lx + 6, ly + 1), COAL, { sx: 1, sy: 1 });
  };
  shield();
  // legs
  for (const [i, side] of [-6, 4].entries()) {
    const fx = cx + side + feet[i], fy = 61 - lift[i];
    o.part(o.limb(x + side + 1, 53 + up, fx + 1, fy - 4, 4), COAL); o.part(o.join(o.box(fx - 2, fy - 4, fx + 3, fy), o.box(fx - 2, fy - 2, fx + 5, fy)), LEATHER, { sy: 1 });
  }
  // pot, belt and tea towel
  o.part(o.box(x - 10, 40 + up, x + 10, 54 + up, 2), STEEL, { sx: 3 }); o.part(o.box(x - 11, 39 + up, x + 11, 41 + up, 1), STEEL, { sx: 2, sy: 1 });
  o.dots('#5B6679', [x - 8, 44 + up], [x + 7, 44 + up], [x - 8, 51 + up], [x + 7, 51 + up]);
  const towel = o.poly([x - 5, 47 + up], [x + 6, 47 + up], [x + 7 + feet[1] * 0.4, 59], [x - 6 + feet[0] * 0.3, 59]);
  o.outline(towel); o.fill(towel, (a, b) => { const p = ((a - x + 40) % 4 < 2) + ((b - up + 40) % 4 < 2); return ['#FFFFFF', '#FF9C9C', '#E5383B'][p]; });
  o.part(o.box(x - 10, 45 + up, x + 10, 47 + up), LEATHER, { sy: 1 }); o.part(o.box(x - 1, 45 + up, x + 2, 47 + up), GOLD, { sx: 1, sy: 1 });
  // head
  o.part(o.box(h - 9, 28 + up, h + 9, 38 + up, 2), [NIGHT, NIGHT, NIGHT]);
  if (eyes === 'set') o.stamp(h + 1, 31 + up, ['W...W', 'WW.WW', 'WW.WW', 'WW.WW'], { W: '#FFFFFF' });
  else if (eyes === 'glad') o.stamp(h, 32 + up, ['.W...W.', 'W.W.W.W'], { W: '#FFFFFF' });
  else if (eyes === 'shut') o.stamp(h + 1, 34 + up, ['WW.WW'], { W: '#FFFFFF' });
  else o.stamp(h + 1, 31 + up, ['WW.WW', 'WW.WW', 'WW.WW', 'WW.WW'], { W: '#FFFFFF' });
  const s = up + slip;
  sprig(o, h - 2, 14 + s);
  for (const side of [-1, 1]) o.part(o.less(o.box(h + side * 17 - 2, 23 + s, h + side * 17 + 2, 28 + s, 1), o.box(h + side * 17, 25 + s, h + side * 17, 27 + s)), RED, { sx: 1, sy: 1 });
  o.part(o.box(h - 5, 13 + s, h + 5, 16 + s, 1), RED, { sy: 1 });
  o.part(o.rows(h, 16 + s, [6, 9, 11, 12, 13, 13, 14, 14, 14, 14, 14, 14]), RED, { sx: 4, sy: 3, light: 2 });
  for (const [row, xs] of [[18, [-4, 0, 4]], [21, [-8, -4, 0, 4, 8]], [24, [-10, -6, -2, 2, 6, 10]]]) for (const a of xs) { o.set(h + a, row + s, INK); o.set(h + a + 1, row + s, '#5A0F18'); }
  o.part(o.box(h - 16, 27 + s, h + 16, 29 + s, 1), RED, { sx: 3, sy: 1 });
  // near arm and the knife
  const [hx, hy] = [x + hand[0], hand[1] + up];
  o.tool(hx, hy, turn, knife);
  o.part(o.limb(x - 8, 43 + up, hx, hy, 5), COAL);
  o.part(o.join(o.oval(hx, hy, 3.6, 3.4)), GOLD, { sx: 1, sy: 1 });
  return o;
}
const sprig = (o, x, y) => {
  const leaf = o.join(o.oval(x - 2, y - 3, 4, 3), o.oval(x - 7, y - 4, 4, 3), o.oval(x - 12, y - 2, 3.4, 3), o.oval(x - 15, y + 2, 2.4, 2.4), o.oval(x - 4, y - 6, 3, 2.4));
  o.part(leaf, GREEN); o.dots(GREEN[1], [x - 4, y - 3], [x - 9, y - 3], [x - 6, y - 5], [x - 13, y]);
};
/** The streak behind a swinging blade, from one angle to another. */
function smear(o, cx, cy, from, to, near = 20, far = 37) {
  const span = to - from;
  o.fill(o.mask((x, y) => {
    const r = Math.hypot(x - cx, y - cy); let a = Math.atan2(cy - y, x - cx) * 180 / Math.PI;
    while ((a - from) * Math.sign(span) < -20) a += 360 * Math.sign(span);
    const t = (a - from) / span; if (t < 0 || t > 1) return false;
    return r <= far && r >= far - (far - near) * t * t - 1 && (t > 0.35 || (x + y) % 2 === 0);
  }), (x, y) => (Math.hypot(x - cx, y - cy) > far - 3 ? '#FFFFFF' : (x + y) % 2 ? '#FFFFFF' : '#FFF0A0'));
}

const KNIGHT = {
  idle: [{}, { up: 1, hand: [-13, 47] }],
  walk: [{ feet: [-2, 3], lift: [0, 2], up: 0 }, { feet: [3, -2], lift: [2, 0], up: -1 }],
  raise: [{ dx: -2, feet: [-3, 1], hand: [-11, 27], turn: 135, lid: [18, 45], up: 1 }],
  slash: [{ dx: 5, feet: [-3, 7], hand: [17, 40], turn: 12, lid: [8, 50], up: 1, sweep: [140, 5] }, { dx: 6, feet: [-3, 8], hand: [16, 49], turn: -27, lid: [6, 50], up: 2 }],
  block: [{ dx: -2, feet: [-3, 2], hand: [-13, 48], turn: 117, lid: [18, 39], up: 1 }],
  hit: [{ dx: -4, tilt: -6, feet: [-4, 1], lift: [0, 1], hand: [-10, 34], turn: 117, lid: [17, 34], eyes: 'wide', slip: 0 }, { dx: -3, tilt: -4, feet: [-3, 1], hand: [-13, 48], turn: 90, lid: [15, 50], slip: 7, up: 1 }],
  leap: [{ up: -1, feet: [-3, 2], lift: [4, 6], hand: [-10, 28], turn: 126, lid: [18, 42] }],
  blink: [{ eyes: 'shut' }],
  cheer: [{ hand: [-14, 34], turn: 90, lid: [18, 34], eyes: 'glad', up: 0 }, { hand: [-15, 38], turn: 99, lid: [18, 38], eyes: 'glad', up: 1 }],
};

// ---- Count Sodium, who wants in. A salt shaker in a cape. The rapier is a
// skewer with an olive for a hand guard. `salt` is how full the glass is, 0 to 5.
const skewer = (u, v) => {
  if (u < -4 || u > 29 || Math.abs(v) > (u > 26 ? 0.6 : 1)) return null;
  return v < 0 ? '#FFFFFF' : '#B4BFCE';
};
function count({ up = 0, dx = 0, tilt = dx, feet = [0, 0], lift = [0, 0], hand = [-17, 41], turn = 172, off = [17, 29], eyes = 'set', swirl = 0, salt = 5, streak = 0, down = null } = {}) {
  if (down !== null) return fallen(salt, down);
  return standing({ up, dx, tilt, feet, lift, hand, turn, off, eyes, swirl, salt, streak });
}
function standing({ up, dx, tilt, feet, lift, hand, turn, off, eyes, swirl, salt, streak, bare = false }) {
  const o = new Cel(104, 64); const cx = 62, x = cx + dx, h = cx + tilt;
  // cape
  const s = swirl;
  if (!bare) o.part(o.poly([x + 2, 34 + up], [x + 12, 35 + up], [x + 20 + s, 45], [x + 25 + s * 2, 58], [x + 21 + s * 2, 57], [x + 18 + s, 61], [x + 14 + s, 58], [x + 9, 62], [x + 5, 58], [x, 60]), VIOLET, { sx: 3 });
  if (!bare) o.fill(o.poly([x + 9, 40 + up], [x + 13 + s, 48], [x + 14 + s, 57], [x + 11, 56]), VIOLET[1]);
  o.part(o.poly([h - 17, 15 + up], [h - 8, 24 + up], [h - 4, 38 + up], [h - 12, 37 + up]), PINK, { light: 0 });
  o.part(o.poly([h + 20, 13 + up], [h + 8, 23 + up], [h + 3, 38 + up], [h + 14, 38 + up]), PINK, { light: 0 });
  // legs
  for (const [i, side] of [5, -5].entries()) {
    const spread = i ? -3 : 3, fx = cx + side + spread + feet[i], fy = 61 - lift[i];
    o.part(o.limb(x + side, 54 + up, fx + 1, fy - 3, 3.4), COAL); o.part(o.join(o.box(fx - 1, fy - 3, fx + 3, fy), o.box(fx - 5, fy - 1, fx + 3, fy)), COAL, { sy: 1, sx: 1 });
  }
  // off hand, up behind him like a fencer
  o.part(o.limb(x + 7, 39 + up, x + off[0], off[1] + up, 4.6), VIOLET); o.part(o.oval(x + off[0], off[1] + up - 1, 3, 3), WHITE, { sx: 1, sy: 1 });
  // glass and what is left in it
  const jar = o.poly([x - 8, 34 + up], [x + 9, 34 + up], [x + 12, 56 + up], [x - 11, 56 + up]);
  const top = 53 + up - salt * 3.2;
  o.outline(jar); o.fill(jar, (a, b) => (b > 53 + up ? GLASS[1] : b >= top + (salt && (a + (b & 1)) % 5 === 0 ? 1 : 0) ? (a > x + 6 || b === 53 + up ? '#C4CCDA' : '#FFFFFF') : a > x + 6 ? GLASS[1] : GLASS[0]));
  for (const side of [-1, 1]) o.fill(o.limb(x + side * 3.6, 36 + up, x + side * 4.8, 52 + up, 1), (a, b) => (b >= top ? '#DDE3EC' : GLASS[1]));
  o.fill(o.limb(x - 7, 38 + up, x - 8.6, 50 + up, 1.2), '#FFFFFF');
  // cap: a band with ridges, a dome with holes
  o.part(o.box(h - 10, 26 + up, h + 10, 35 + up, 1), STEEL, { sx: 3 });
  o.part(o.rows(h, 12 + up, [4, 6, 8, 9, 10, 11, 11, 11, 11, 11, 11, 11, 11, 11]), STEEL, { sx: 4, sy: 2, light: 2 });
  for (let a = -9; a <= 9; a += 3) o.dots('#8592A6', [h + a, 34 + up], [h + a, 35 + up]);
  for (const [a, b] of [[-3, 14], [1, 14], [5, 14], [-1, 16], [3, 16], [7, 17]]) o.dots(INK, [h + a, b + up], [h + a + 1, b + up]);
  // face, looking left: eyes at the front, the monocle on the near one
  const f = [h - 11, 18 + up];
  const FACE = {
    set: ['.KK......KKK.', '..KKK.KKKK...', '.WWWK.WWWWK..', '.WKKW.WKKWW..', '.WKKW.WKKWW..', '..WW...WWW...'],
    hit: ['.............', '.K..K..K..K..', '..KK....KK...', '..KK....KK...', '.K..K..K..K..', '.............'],
    out: ['.............', '.K..K..K..K..', '..KK....KK...', '..KK....KK...', '.K..K..K..K..', '.............'],
    glad: ['KK.........KK', '.KK.......KK.', '..KK....KK...', '.K..K..K..K..', '.............', '.............'],
  };
  o.stamp(...f, FACE[eyes], { K: INK, W: '#FFFFFF' });
  if (eyes === 'set' || eyes === 'glad') {
    o.part(o.less(o.oval(h - 3, 21 + up, 4.6, 4.2), o.oval(h - 3, 21 + up, 3.6, 3.2)), GOLD, { line: null, sx: 0, sy: 0 });
    o.dots(GOLD[1], [h + 2, 23 + up], [h + 4, 25 + up], [h + 6, 27 + up], [h + 8, 29 + up], [h + 9, 31 + up]);
  }
  // mouth with two fangs, and a moustache he is proud of
  const open = eyes === 'hit' || eyes === 'glad' ? 4 : 2;
  o.fill(o.box(h - 9, 28 + up, h - 1, 28 + open + up, 1), NIGHT); o.dots('#FFFFFF', [h - 8, 28 + up], [h - 3, 28 + up], [h - 8, 29 + up], [h - 3, 29 + up]);
  o.stamp(h - 16, 22 + up, ['.KKK.................', 'KK..............KKK..', 'KK.................KK', '.KKK..KKKK.KKKK...KK.', '..KKKKKKKKKKKKKKKKK..', '....KKKKK...KKKKK....'], { K: INK });
  // bow tie
  o.part(o.join(o.poly([x - 6, 34 + up], [x - 1, 37 + up], [x - 6, 41 + up]), o.poly([x + 5, 34 + up], [x - 0.5, 37 + up], [x + 5, 41 + up]), o.box(x - 1, 36 + up, x, 38 + up)), PINK, { sx: 1, sy: 1 });
  // sword arm
  const [hx, hy] = [x + hand[0], hand[1] + up];
  if (streak) for (const [d, long] of [[-4, 0.6], [4, 0.8], [7, 0.5]]) o.fill(o.box(Math.round(hx - 22), hy + d, Math.round(hx - 22 + streak * long), hy + d), '#FFFFFF');
  o.part(o.limb(x - 6, 40 + up, hx + 2, hy, 5), VIOLET);
  if (bare) { o.part(o.oval(hx, hy, 3, 3), WHITE, { sx: 1, sy: 1 }); return o; }
  o.tool(hx, hy, turn, skewer);
  const c = Math.cos(turn * Math.PI / 180), n = Math.sin(turn * Math.PI / 180);
  const [gx, gy] = [Math.round(hx + c * 5), Math.round(hy - n * 5)];
  o.part(o.oval(gx, gy, 3.2, 3.6), GREEN, { sx: 1, sy: 1 }); o.fill(o.oval(gx, gy, 1.1, 1.1), RED[0]);
  o.part(o.oval(hx, hy, 3, 3), WHITE, { sx: 1, sy: 1 });
  return o;
}
/** Flat on his back on his own cape, the skewer still standing in the floor. */
function fallen(salt, lift) {
  const o = new Cel(104, 64);
  o.tool(19, 33, 270, skewer); o.part(o.oval(19, 38, 3.6, 3.2), GREEN, { sx: 1, sy: 1 }); o.fill(o.oval(19, 38, 1.1, 1.1), RED[0]);
  o.part(o.poly([44, 58], [96, 57], [101, 62], [38, 62]), VIOLET, { sy: 1 });
  const him = standing({ up: 0, dx: 0, tilt: 0, feet: [-2, 2], lift: [0, 3], hand: [-15, 33], turn: 180, off: [15, 40], eyes: 'out', swirl: 0, salt, streak: 0, bare: true });
  return o.put(him.toppled(), 35, -14 - lift);
}
const COUNT = {
  idle: [{}, { up: 1, off: [17, 30] }],
  walk: [{ feet: [2, -3], lift: [0, 2], swirl: 2 }, { feet: [-3, 2], lift: [2, 0], up: -1, swirl: 3 }],
  raise: [{ dx: 4, feet: [2, 0], hand: [-7, 42], turn: 176, off: [15, 27], up: 1 }],
  lunge: [{ dx: -8, feet: [0, -11], hand: [-23, 40], turn: 180, off: [18, 40], up: 3, swirl: 7, streak: 26 }, { dx: -7, feet: [0, -10], hand: [-20, 41], turn: 180, off: [18, 38], up: 3, swirl: 4 }],
  block: [{ dx: 2, feet: [2, 0], hand: [-15, 38], turn: 99, up: 1 }],
  hit: [{ dx: 5, tilt: 8, feet: [3, 1], lift: [0, 2], hand: [-13, 33], turn: 135, off: [16, 36], eyes: 'hit', swirl: -3 }, { dx: 3, tilt: 5, feet: [3, 1], hand: [-14, 45], turn: 198, off: [16, 40], eyes: 'hit', up: 1, swirl: 2 }],
  down: [{ down: 4 }, { down: 0 }],
  laugh: [{ hand: [-15, 46], turn: 207, off: [14, 45], eyes: 'glad', up: 0 }, { hand: [-15, 46], turn: 207, off: [14, 45], eyes: 'glad', up: 1, tilt: 1 }],
};

// ---- the neighbours, who watch
const DILL = ['#7DBE3C', '#477F1D', '#BDEB78'], CLAY = ['#E0703A', '#A54420', '#FFA874'], SKY = ['#6EA0FF', '#3C66CF', '#B7D0FF'], PAPER = ['#FFF3D6', '#D9C08E', '#FFFFFF'], BEARD = ['#E4F4D3', '#A3C98A', '#FFFFFF'], ROPE = ['#F2D9A0', '#B98F4A', '#FFF3D0'];
const eye = (o, x, y, how) => { if (how === 'shut') o.dots(INK, [x, y + 2], [x + 1, y + 2]); else if (how === 'glad') o.dots(INK, [x - 1, y + 2], [x, y + 1], [x + 1, y + 1], [x + 2, y + 2]); else { o.fill(o.box(x, y, x + 1, y + 3), INK); o.dots('#FFFFFF', [x, y]); } };
const shoes = (o, x, gap, feet, lift, ramp, y = 61) => { for (const [i, side] of [-1, 1].entries()) { const fx = x + side * gap + feet[i]; o.part(o.box(fx - 3, y - 3 - lift[i], fx + 3, y - lift[i], 1), ramp, { sy: 1 }); } };
const WALK = [{ feet: [-2, 2], lift: [0, 2] }, { feet: [2, -2], lift: [2, 0], up: -1 }];

/** Brother Kettle: always on the boil, always carrying the banner. */
function kettle({ up = 0, eyes = 'open', feet = [0, 0], lift = [0, 0], flag = 0 } = {}) {
  const o = new Cel(76, 64), x = 30, y = up;
  const px = x + 22;
  o.part(o.box(px, 9 + flag, px + 2, 61), WOOD, { sx: 1 }); o.part(o.oval(px + 1, 7 + flag, 3.4, 4.4), WOOD, { sx: 2 });
  const cloth = o.poly([px - 10, 14 + flag], [px + 14, 14 + flag], [px + 14, 38 + flag], [px + 8, 35 + flag], [px + 2, 39 + flag], [px - 4, 35 + flag], [px - 10, 38 + flag]);
  o.part(cloth, WHITE, { sx: 2, sy: 2 }); o.fill(o.box(px - 10, 16 + flag, px + 13, 16 + flag), RED[0]);
  o.fill(o.less(o.oval(px + 2, 26 + flag, 7.6, 7.6), o.oval(px + 2, 26 + flag, 5.4, 5.4)), RED[0]);
  o.fill(o.box(px, 25 + flag, px + 4, 29 + flag), '#98A4B5'); o.fill(o.box(px, 22 + flag, px + 4, 24 + flag, 1), INK); o.fill(o.limb(px - 3, 21 + flag, px + 7, 31 + flag, 1.6), RED[0]);
  o.part(o.box(px - 12, 12 + flag, px + 15, 13 + flag), GOLD, { sx: 1, sy: 1 });
  o.part(o.mask((a, b) => { const r = Math.hypot((a - x) / 14, (b - 36 - y) / 17); return r <= 1 && r >= 0.82 && b < 37 + y; }), COAL, { sx: 1, sy: 1 });
  o.part(o.box(x - 6, 18 + y, x + 6, 21 + y, 1), WOOD, { sy: 1 });
  shoes(o, x, 7, feet, lift, LEATHER);
  o.part(o.poly([x - 11, 53 + y], [x - 21, 44 + y], [x - 24, 35 + y], [x - 28, 34 + y], [x - 23, 29 + y], [x - 18, 34 + y], [x - 15, 41 + y], [x - 8, 44 + y]), SKY);
  o.part(o.join(o.oval(x, 46 + y, 16, 11.5), o.box(x - 11, 52 + y, x + 11, 58 + y, 1)), SKY, { sx: 4, sy: 3, light: 2 });
  for (const [a, b] of [[-11, 42], [-8, 39], [9, 40], [12, 46], [-13, 47], [7, 55], [-6, 55], [13, 42]]) o.set(x + a, b + y, '#FFFFFF');
  o.part(o.rows(x, 32 + y, [6, 9, 11, 12]), SKY, { sx: 3, sy: 1 }); o.part(o.oval(x, 30 + y, 2.6, 2.4), COAL, { sx: 1, sy: 1 });
  const belly = o.join(o.oval(x, 46 + y, 16, 11.5), o.box(x - 11, 52 + y, x + 11, 58 + y, 1));
  o.fill(o.both(belly, o.box(x - 16, 51 + y, x + 16, 51 + y)), INK); o.fill(o.both(belly, o.box(x - 16, 54 + y, x + 16, 54 + y)), INK); o.fill(o.both(belly, o.box(x - 16, 52 + y, x + 16, 53 + y)), (a, b) => ROPE[(a + b) % 3 ? 0 : 1]);
  o.part(o.box(x + 4, 52 + y, x + 7, 55 + y, 1), ROPE, { sx: 1, sy: 1 }); o.part(o.box(x + 5, 57 + y, x + 6, 60 + y), ROPE, { sx: 0 });
  eye(o, x - 6, 42 + y, eyes); eye(o, x + 4, 42 + y, eyes);
  o.dots(INK, [x - 8, 40 + y], [x - 7, 40 + y], [x - 6, 41 + y], [x + 7, 40 + y], [x + 6, 40 + y], [x + 5, 41 + y]);
  o.fill(o.box(x - 1, 46 + y, x + 1, eyes === 'glad' ? 49 + y : 47 + y, eyes === 'glad' ? 1 : 0), eyes === 'glad' ? '#A4161A' : INK); o.dots(PINK[0], [x - 9, 46 + y], [x - 8, 46 + y], [x + 7, 46 + y], [x + 8, 46 + y]);
  o.part(o.limb(x + 14, 47 + y, px - 1, 44 + y, 4.4), SKY, { sx: 1, sy: 1 }); o.part(o.oval(px + 1, 44 + y, 3.2, 3.2), COAL, { sx: 1, sy: 1 });
  return o;
}

/** Father Thyme: a herb in a pot, with a book and an egg timer. */
function thyme({ up = 0, eyes = 'open', feet = [0, 0], lift = [0, 0], timer = 0 } = {}) {
  const o = new Cel(72, 64), x = 35, y = up;
  shoes(o, x, 6, feet, lift, VIOLET);
  const bush = [[-10, 24, 6, 5], [10, 24, 6, 5], [-13, 17, 5, 5], [13, 17, 5, 5], [-7, 13, 6, 6], [7, 12, 6, 6], [0, 20, 9, 8], [0, 9, 5, 5], [-3, 26, 8, 4]];
  const all = o.join(...bush.map(([a, b, r, q]) => o.oval(x + a, b + y, r, q)));
  o.part(all, GREEN, { sx: 3, sy: 3, light: 2 });
  for (const [a, b] of [[-12, 16], [-6, 12], [1, 8], [8, 13], [13, 18], [-1, 17], [5, 21], [-7, 21], [9, 25], [-12, 24], [0, 25]]) { o.dots(GREEN[1], [x + a, b + y], [x + a + 1, b + 1 + y], [x + a + 2, b + y]); o.dots(GREEN[2], [x + a, b - 1 + y], [x + a + 2, b - 1 + y]); }
  for (const [a, b] of [[-14, 13], [-4, 7], [4, 15], [12, 10], [-9, 18], [15, 22], [-2, 21]]) { o.dots('#FFD0E4', [x + a, b + y], [x + a + 1, b + y]); o.dots(PINK[1], [x + a, b + 1 + y], [x + a + 1, b + 1 + y]); }
  o.part(o.poly([x - 12, 35 + y], [x + 13, 35 + y], [x + 10, 59 + y], [x - 9, 59 + y]), CLAY, { sx: 4, sy: 2, light: 2 }); o.part(o.box(x - 15, 30 + y, x + 15, 35 + y, 1), CLAY, { sx: 3, sy: 2 });
  o.part(o.rows(x, 46 + y, [9, 10, 10, 10, 9, 9, 8, 8, 7, 6, 5, 4, 3, 1]), BEARD, { sx: 3, sy: 2 });
  for (const [a, b] of [[-6, 49], [-1, 51], [4, 49], [-4, 54], [2, 55], [7, 51], [0, 47]]) o.dots(BEARD[1], [x + a, b + y], [x + a + 1, b + 1 + y], [x + a + 2, b + y]);
  o.dots('#A4161A', [x - 1, 47 + y], [x, 47 + y], [x + 1, 47 + y]);
  for (const side of [-5, 5]) { o.fill(o.oval(x + side, 41 + y, 4.6, 4.6), INK); o.fill(o.oval(x + side, 41 + y, 3.8, 3.8), GOLD[0]); o.fill(o.oval(x + side, 41 + y, 2.6, 2.6), '#FFFFFF'); if (eyes === 'open') o.fill(o.box(x + side - 1, 41 + y, x + side, 42 + y), INK); else o.fill(o.box(x + side - 1, 42 + y, x + side + 1, 42 + y), INK); }
  o.part(o.box(x - 10, 35 + y, x - 3, 36 + y), GREEN, { sx: 1, sy: 1 }); o.part(o.box(x + 3, 35 + y, x + 10, 36 + y), GREEN, { sx: 1, sy: 1 });
  // the book he never puts down
  const [bx, by] = [x - 21, 50 + y];
  o.part(o.poly([bx - 10, by - 7], [bx, by - 4], [bx + 11, by - 7], [bx + 11, by + 6], [bx, by + 9], [bx - 10, by + 6]), RED, { sx: 1, sy: 2 });
  o.part(o.join(o.poly([bx - 8, by - 9], [bx, by - 6], [bx, by + 6], [bx - 8, by + 3]), o.poly([bx + 1, by - 6], [bx + 9, by - 9], [bx + 9, by + 3], [bx + 1, by + 6])), PAPER, { sx: 1, sy: 1 });
  o.fill(o.box(bx, by - 6, bx, by + 6), INK); for (const r of [-5, -2, 1]) { o.dots('#8C7B52', [bx - 6, by + r - 1], [bx - 5, by + r - 1], [bx - 4, by + r], [bx - 3, by + r], [bx + 3, by + r], [bx + 4, by + r], [bx + 5, by + r - 1], [bx + 6, by + r - 1]); }
  o.part(o.limb(x - 12, 45 + y, bx + 9, by + 4, 3), LEATHER, { sx: 1, sy: 1 });
  // egg timer: sand, not salt
  const [tx, ty] = [x + 21, 43 + y + timer];
  o.part(o.limb(x + 13, 45 + y, tx - 2, ty + 3, 3), LEATHER, { sx: 1, sy: 1 });
  o.part(o.join(o.poly([tx - 4, ty - 6], [tx + 4, ty - 6], [tx + 0.6, ty + 0.4], [tx - 0.6, ty + 0.4]), o.poly([tx - 0.6, ty - 0.4], [tx + 0.6, ty - 0.4], [tx + 4, ty + 6], [tx - 4, ty + 6]), o.box(tx, ty - 1, tx, ty + 1)), GLASS, { sx: 1, sy: 1 });
  o.dots(GOLD[0], [tx - 1, ty - 3], [tx, ty - 3], [tx + 1, ty - 3], [tx, ty - 2], [tx, ty + 1], [tx, ty + 3], [tx - 1, ty + 4], [tx, ty + 4], [tx + 1, ty + 4], [tx - 2, ty + 5], [tx - 1, ty + 5], [tx, ty + 5], [tx + 1, ty + 5], [tx + 2, ty + 5]);
  for (const b of [-8, 7]) o.part(o.box(tx - 5, ty + b, tx + 5, ty + b + 1), WOOD, { sx: 1, sy: 1 });
  return o;
}

/** Major Dill: a pickle of rank. Do not ask about the brine. */
function dill({ up = 0, eyes = 'open', feet = [0, 0], lift = [0, 0], salute = 0 } = {}) {
  const o = new Cel(52, 64), x = 25, y = up;
  shoes(o, x, 5, feet, lift, COAL);
  o.part(o.limb(x - 8, 34 + y, x - 14, 43 + y, 4.4), DILL, { sx: 1, sy: 1 });
  o.tool(x - 14, 43 + y, 118, (u, v) => (u < -7 || u > 13 || Math.abs(v) > 0.9 ? (u > 8 && u < 14 && Math.abs(v) < 2.6 ? (Math.round(u + v) % 2 ? RED[0] : RED[2]) : null) : u > 8 ? RED[0] : WOOD[0]));
  o.part(o.oval(x - 14, 43 + y, 2.6, 2.6), WHITE, { sx: 1, sy: 1 });
  const body = o.rows(x, 17 + y, [8, 9, 9, 9, 9, 9, 9, 9, 9, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 9, 9, 9, 8, 8, 7, 6, 4]);
  o.part(body, DILL, { sx: 4, sy: 3, light: 2 });
  for (const [a, b] of [[-6, 38], [3, 36], [-2, 44], [6, 46], [-7, 50], [1, 52], [5, 41], [-5, 33], [-8, 44], [3, 56]]) { o.dots(DILL[1], [x + a, b + y], [x + a + 1, b + y]); o.dots(DILL[2], [x + a, b - 1 + y]); }
  const sash = o.both(body, o.poly([x - 11, 32 + y], [x - 11, 38 + y], [x + 11, 53 + y], [x + 11, 47 + y]));
  o.part(sash, RED, { sx: 0, sy: 2, light: 0 });
  o.part(o.oval(x + 6, 51 + y, 3, 3), GOLD, { sx: 1, sy: 1 }); o.part(o.box(x - 6, 41 + y, x - 4, 43 + y), GOLD, { sx: 1, sy: 1 });
  for (const side of [-1, 1]) { const a = x + side * 11; o.part(o.box(a - 3, 30 + y, a + 3, 32 + y), GOLD, { sx: 1, sy: 1 }); for (let k = -3; k <= 3; k += 2) { o.dots(GOLD[0], [a + k, 33 + y], [a + k, 34 + y]); o.dots(INK, [a + k, 35 + y]); if (k < 3) o.dots(INK, [a + k + 1, 33 + y], [a + k + 1, 34 + y]); } }
  // saluting arm
  o.part(o.limb(x + 12, 36 + y, x + 17, 31 + y, 4.2), DILL, { sx: 1, sy: 1 }); o.part(o.limb(x + 17, 31 + y, x + 12 - salute, 21 + y + salute, 4), DILL, { sx: 1, sy: 1 }); o.part(o.limb(x + 13 - salute, 21 + y + salute, x + 9 - salute, 18 + y + salute, 3.6), WHITE, { sx: 1, sy: 1 });
  // face
  eye(o, x - 6, 21 + y, eyes); eye(o, x + 2, 21 + y, eyes);
  o.stamp(x - 8, 18 + y, ['.WWWW...WWWW.', 'WWWW.....WWWW'], { W: '#FFFFFF' });
  const tash = o.join(o.oval(x - 5, 27 + y, 5, 2.4), o.oval(x + 3, 27 + y, 5, 2.4), o.oval(x - 10, 25 + y, 2.4, 1.8), o.oval(x + 8, 25 + y, 2.4, 1.8)); o.part(tash, WHITE, { sx: 1, sy: 1 });
  // cap
  o.part(o.poly([x - 14, 7 + y], [x + 15, 7 + y], [x + 11, 14 + y], [x - 10, 14 + y]), COAL, { sx: 3, sy: 2, light: 1 }); o.part(o.box(x - 10, 13 + y, x + 10, 15 + y), RED, { sx: 2, sy: 1 });
  o.part(o.rows(x - 1, 17 + y, [10, 8]), COAL, { sx: 2, sy: 1 }); o.part(o.oval(x - 1, 11 + y, 2.6, 3), GOLD, { sx: 1, sy: 1 });
  return o;
}

/** Pepper, the Discord bot. */
function pepper({ up = 0, eyes = 'open', feet = [0, 0], lift = [0, 0], wave = 0 } = {}) {
  const o = new Cel(52, 64), x = 24, y = up;
  shoes(o, x, 6, feet, lift, COAL);
  o.part(o.limb(x - 9, 45 + y, x - 15, 50 + y - wave * 2, 4.4), WOOD, { sx: 1, sy: 1 }); if (wave) o.part(o.limb(x - 15, 50 + y - wave * 2, x - 17, 42 + y - wave, 4), WOOD, { sx: 1, sy: 1 });
  o.part(o.rows(x, 37 + y, [8, 8, 8, 9, 10, 10, 11, 11, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 11]), WOOD, { sx: 4, sy: 2, light: 2 });
  o.part(o.rows(x, 20 + y, [5, 7, 8, 9, 10, 10, 11, 11, 11, 11, 10, 10, 9]), WOOD, { sx: 4, sy: 2, light: 2 });
  o.part(o.box(x - 10, 33 + y, x + 10, 36 + y, 1), STEEL, { sx: 3, sy: 1 });
  o.part(o.box(x - 2, 17 + y, x + 2, 19 + y), STEEL, { sx: 1, sy: 1 }); o.part(o.oval(x, 13 + y, 3.6, 3.6), GOLD, { sx: 2, sy: 1 });
  o.part(o.mask((a, b) => { const r = Math.hypot((a - x) / 13.6, (b - 28 - y) / 12); return r <= 1 && r >= 0.82 && b < 28 + y; }), SKY, { sx: 1, sy: 1 });
  for (const side of [-1, 1]) o.part(o.box(x + side * 13 - 2, 24 + y, x + side * 13 + 2, 31 + y, 1), SKY, { sx: 2, sy: 1 });
  eye(o, x - 6, 44 + y, eyes); eye(o, x + 4, 44 + y, eyes);
  if (eyes === 'glad') o.stamp(x - 4, 49 + y, ['KKKKKKKK', 'KRRRRRRK', '.KRPPRK.', '..KKKK..'], { K: INK, R: '#A4161A', P: PINK[0] }); else o.stamp(x - 3, 49 + y, ['K....K', '.KKKK.'], { K: INK });
  o.dots('#FF7F5C', [x - 9, 48 + y], [x - 8, 48 + y], [x + 7, 48 + y], [x + 8, 48 + y]);
  // the book under the arm
  o.part(o.box(x + 11, 43 + y, x + 19, 54 + y, 0), RED, { sx: 1, sy: 1 }); o.fill(o.box(x + 13, 43 + y, x + 13, 54 + y), INK); o.fill(o.box(x + 15, 46 + y, x + 18, 48 + y), PAPER[0]);
  o.part(o.limb(x + 11, 45 + y, x + 17, 51 + y, 4.2), WOOD, { sx: 1, sy: 1 });
  return o;
}
const NEIGHBOURS = {
  kettle: [kettle, { idle: [{}, { up: 1 }], blink: [{ eyes: 'shut' }], walk: WALK, cheer: [{ eyes: 'glad', up: -1, flag: -3 }, { eyes: 'glad', up: 1 }] }],
  thyme: [thyme, { idle: [{}, { up: 1 }], blink: [{ eyes: 'shut' }], walk: WALK, cheer: [{ up: -1, timer: -5 }, { up: 1, timer: 0 }] }],
  dill: [dill, { idle: [{}, { up: 1 }], blink: [{ eyes: 'shut' }], walk: WALK, cheer: [{ eyes: 'glad', up: -1, salute: 1 }, { eyes: 'glad', up: 1 }] }],
  pepper: [pepper, { idle: [{}, { up: 1 }], blink: [{ eyes: 'shut' }], walk: WALK, cheer: [{ eyes: 'glad', up: -1, wave: 3 }, { eyes: 'glad', up: 1, wave: 2 }] }],
};

export function sheet(poses, draw, rows = [{}]) {
  const frames = Object.values(poses).flat(); const first = draw(frames[0]);
  const out = new Cel(first.w * frames.length, first.h * rows.length);
  rows.forEach((row, r) => frames.forEach((pose, i) => out.put(draw({ ...pose, ...row }), i * first.w, r * first.h)));
  return out;
}
export function preview(cels, k, columns) {
  const w = Math.max(...cels.map((c) => c.w)), h = Math.max(...cels.map((c) => c.h));
  const out = new Cel(w * columns, h * Math.ceil(cels.length / columns)); out.px.fill('#22A699');
  cels.forEach((c, i) => { out.put(c, (i % columns) * w, Math.floor(i / columns) * h); }); 
  return out.scaled(k);
}

// ---- sparks, puffs, and the switch for a truce
const star = (r, inner, points, turn = 0) => (o, c) => o.poly(...Array.from({ length: points * 2 }, (_, i) => { const a = (i * Math.PI) / points + turn, d = i % 2 ? inner : r; return [c + Math.sin(a) * d, c - Math.cos(a) * d]; }));
const spark = ({ n }) => { const o = new Cel(25, 25); if (n < 2) { o.part(star([7, 11.6][n], [2.4, 4][n], [4, 8][n], n * 0.2)(o, 12), GOLD, { light: 0, sx: 1, sy: 1 }); o.fill(star([4, 7][n], [1.5, 2.6][n], [4, 8][n], n * 0.2)(o, 12), '#FFFFFF'); } else for (const [x, y] of [[3, 5], [20, 4], [22, 17], [5, 20], [12, 1], [12, 23]]) o.part(o.box(x, y, x + 1, y + 1), GOLD, { light: 0, sx: 0, sy: 0 }); return o; };
const puff = ({ n }) => { const o = new Cel(27, 25); const blobs = [[[13, 14, 5]], [[9, 14, 6], [17, 13, 7], [13, 9, 5]], [[6, 13, 5], [20, 12, 5], [13, 7, 4], [13, 18, 4]], [[4, 11, 2.4], [22, 10, 2.4], [13, 4, 2]]][n]; for (const [x, y, r] of blobs) o.outline(o.oval(x, y, r, r)); for (const [x, y, r] of blobs) o.fill(o.oval(x, y, r, r), (a, b) => (b > y + r * 0.45 ? '#C4CCDA' : '#FFFFFF')); return o; };
const crossed = () => { const o = new Cel(16, 16); const blade = (u, v) => (u >= 0 && u < 4 && Math.abs(v) < 1.2 ? WOOD[0] : u >= 4 && u < 14.5 && Math.abs(v) < 1.4 ? (v < 0 ? '#FFFFFF' : '#B4BFCE') : null); const pick = (u, v) => (u >= 3 && u < 6.4 && Math.abs(v) < 2 ? GREEN[0] : u >= 0 && u < 14.5 && Math.abs(v) < 0.8 ? '#DCE4EE' : null); o.tool(13, 13, 135, pick); o.tool(2, 13, 45, blade); return o; };
const EXTRAS = { spark: [spark, { burst: [{ n: 0 }, { n: 1 }, { n: 2 }] }], puff: [puff, { burst: [{ n: 0 }, { n: 1 }, { n: 2 }, { n: 3 }] }] };

// ---- everything to files
function bounds(cels) { let [l, t, r, b] = [1e9, 1e9, -1, -1]; for (const c of cels) c.each((x, y) => { if (c.get(x, y)) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); } }); return [l, t, r - l + 1, b - t + 1]; }
const ALL = {
  cullender: { draw: knight, poses: KNIGHT, box: [25, 7, 35, 56] },
  sodium: { draw: count, poses: COUNT, rows: [5, 4, 3, 2, 1, 0].map((salt) => ({ salt })), box: [45, 11, 35, 52] },
  ...Object.fromEntries(Object.entries({ ...NEIGHBOURS, ...EXTRAS }).map(([name, [draw, poses]]) => [name, { draw, poses }])),
};
const [what, folder = '.'] = process.argv.slice(2);
if (what === 'preview') {
  const save = (name, cels, scale) => writeFileSync(`${folder}/${name}.png`, png(preview(cels, scale, 4)));
  save('knight', Object.values(KNIGHT).flat().map(knight), 4);
  save('count', [...Object.values(COUNT).flat().map(count), ...[4, 3, 2, 1, 0].map((salt) => count({ salt }))], 4);
  save('neighbours', Object.values(NEIGHBOURS).flatMap(([draw, poses]) => [poses.idle[0], poses.walk[1], poses.cheer[0]].map(draw)), 5);
  save('extras', [...EXTRAS.spark[1].burst.map(spark), crossed(), ...EXTRAS.puff[1].burst.map(puff)], 8);
} else {
  const out = fileURLToPath(new URL('../src/portal/public', import.meta.url));
  const facts = {};
  for (const [name, { draw, poses, rows = [{}], box }] of Object.entries(ALL)) {
    const picture = sheet(poses, draw, rows); let at = 0;
    writeFileSync(`${out}/cast-${name}.png`, png(picture.scaled(3))); // see fitDots in figure.js
    const frames = Object.fromEntries(Object.entries(poses).map(([pose, all]) => [pose, all.map(() => at++)]));
    const first = draw(Object.values(poses)[0][0]);
    facts[name] = { w: first.w, h: first.h, across: at, box: box ?? (name in NEIGHBOURS ? bounds(poses.idle.slice(0, 1).map(draw)) : [0, 0, first.w, first.h]), frames };
  }
  writeFileSync(`${out}/icon-duel.png`, png(crossed()));
  const list = Object.entries(facts).map(([name, f]) => `  ${name}: ${JSON.stringify(f).replace(/"/g, '').replace(/([:,])(?=[^\s])/g, '$1 ').replace(/^\{/, '{ ').replace(/\}$/, ' }')},`).join('\n');
  writeFileSync(`${out}/sprites.js`, `// Made together with the cast-*.png pictures by scripts/draw-cast.mjs. Change it there.\n// w and h: one frame. across: frames in a row. box: the body in a frame, as x, y, width, height.\nexport const SPRITES = {\n${list}\n};\n`);
}
