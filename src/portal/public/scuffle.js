// Two pictures that stand next to each other get into a fight. Nobody drew any
// poses for them, so each is moved as a whole, like a paper puppet: it leans
// back, charges, bumps into the other one and tumbles. Any two visitors will
// do. Distances are in dots.
import { clamp } from './dom.js';
import { dot } from './figure.js';
import { between, burst, footing, pick, quietTime, scene, shout, slide } from './stage.js';

const CLASH = ['KRRNG', 'CLANG', 'SKREE', 'KLANK'];
const SLAM = ['KRAKOOM', 'THOOM', 'WHUMP'];

const size = (folk) => ({ wide: folk.node.offsetWidth / dot, tall: folk.node.offsetHeight / dot });
/** How far apart their feet are when they touch, both leaning in, and while they wait. */
const touching = (a, b) => (size(a).wide + size(b).wide) / 2 + 8;
export const apart = (a, b) => touching(a, b) + 20;

/**
 * `rivals()` finds the two that are close enough, the left one first. `ground`
 * is what somebody stands on, `jolt` shakes it.
 */
export function createScuffle({ rivals, ground, jolt, say, cheer }) {
  let pair = [];
  let known = ''; // who fought last

  async function fight(beat) {
    const [a, b] = pair;
    const other = (folk) => (folk === a ? b : a);
    const side = (folk) => (folk === a ? 1 : -1);
    const pose = (folk, name, step = 0) => folk.show(name, step, side(folk));
    const both = (act) => pair.forEach(act);
    const gap = () => (footing(b) - footing(a)) / dot;
    const reach = touching(a, b);
    const short = Math.min(size(a).tall, size(b).tall);

    /** The nearest spot to x that is not off the edge of what they stand on. */
    const safe = (folk, x) => {
      const { left, right } = ground(folk);
      return clamp(x, left + 12 * dot, right - 12 * dot);
    };
    /** Forward, towards the other one. */
    const move = (folk, by, ms, how) => slide(folk, (safe(folk, footing(folk) + side(folk) * by * dot) - footing(folk)) / dot, ms, how);
    const spark = (up = between(0.4, 0.85), ms = 50) => burst('spark', a, gap() / 2, short * up, ms);
    const dust = (folk, ms = 70) => [-0.4, 0.4].forEach((part) => burst('puff', folk, part * size(folk).wide, 4, ms));

    /** Back to where they were put, hopping from one foot to the other. */
    async function square() {
      const { left } = ground(a);
      const middle = left + (a.home + b.home) / 2;
      const goals = pair.map((folk) => [folk, safe(folk, middle - (side(folk) * (reach + 20 + between(-3, 5)) * dot) / 2)]);
      for (let step = 0; step < 40; step += 1) {
        const trips = goals.map(([folk, x]) => [folk, clamp((x - footing(folk)) / dot, -9, 9)]).filter(([, by]) => Math.abs(by) > 2);
        if (!trips.length) break;
        for (const [folk, by] of trips) {
          pose(folk, 'walk', step);
          move(folk, by * side(folk), 140, { hop: 4 });
        }
        await beat(140);
      }
      both((folk) => pose(folk, 'idle'));
      await beat(between(120, 420));
    }

    async function rest(ms) {
      for (let left = ms, step = 0; left > 0; left -= 300, step += 1) {
        both((folk, i) => {
          pose(folk, 'idle', Math.floor(step / 2) + i);
          if (Math.random() < 0.05) slide(folk, 0, 230, { hop: between(5, 12) });
        });
        await beat(Math.min(300, left));
      }
    }

    // ---- exchanges

    /** Both at once, and both bounce off. */
    async function clash() {
      both((folk) => { pose(folk, 'windup'); move(folk, -5, 170); });
      await beat(230);
      const by = (gap() - reach) / 2;
      both((folk) => { pose(folk, 'press'); move(folk, by, 90); });
      await beat(80);
      spark();
      if (Math.random() < 0.5) shout(pick(CLASH), a, gap() / 2, short + 2);
      await beat(90); // everything stands still for a moment
      both((folk) => { pose(folk, 'hit'); move(folk, -13, 210, { hop: 9 }); });
      await beat(230);
      both((folk) => pose(folk, 'idle'));
      await beat(110);
    }

    async function strike() {
      const one = pick(pair);
      const foe = other(one);
      pose(one, 'windup');
      move(one, -6, 200);
      await beat(270);
      pose(one, 'strike');
      move(one, gap() - reach, 110, { hop: 9 });
      await beat(95);
      pose(foe, 'hit');
      spark(0.7);
      shout(pick(CLASH), foe, 0, size(foe).tall);
      await beat(85);
      move(foe, -13, 230, { hop: 11 });
      await beat(150);
      pose(one, 'idle');
      cheer(2);
      await beat(120);
      pose(foe, 'idle');
      await beat(130);
    }

    /** One swings, the other jumps, lands on top and hops off again. */
    async function stomp() {
      const one = pick(pair);
      const foe = other(one);
      pose(one, 'windup');
      pose(foe, 'crouch');
      await beat(260);
      const along = -side(one) * (reach - 6);
      pose(one, 'strike');
      move(one, gap() - reach + 4, 130);
      const [ms, land] = [980, size(one).tall * 0.5];
      const at = (x, up) => `${x * dot}px ${-up * dot}px`;
      foe.figure.animate([
        { translate: at(0, 0), easing: 'cubic-bezier(.2, .7, .5, 1)' },
        { translate: at(along * 0.55, land + 28), offset: 0.3, easing: 'cubic-bezier(.5, 0, .8, .3)' },
        { translate: at(along, land), offset: 0.5, easing: 'cubic-bezier(.2, .7, .5, 1)' },
        { translate: at(along * 0.45, land + 15), offset: 0.72, easing: 'cubic-bezier(.5, 0, .8, .3)' },
        { translate: at(0, 0) },
      ], { duration: ms });
      pose(foe, 'cheer', 1);
      await beat(ms * 0.5);
      pose(one, 'flat');
      pose(foe, 'crouch');
      shout('BONK', one, -side(one) * 34, 40);
      dust(one);
      cheer(3);
      await beat(ms * 0.14);
      pose(foe, 'idle');
      await beat(ms * 0.36);
      pose(foe, 'crouch');
      await beat(90);
      pose(foe, 'idle');
      pose(one, 'cheer', 1);
      await beat(120);
      for (let step = 0; step < 4; step += 1) { pose(one, 'dizzy', step); await beat(120); }
      pose(one, 'idle');
      await beat(140);
    }

    async function flurry() {
      const by = (gap() - reach) / 2 + 2;
      both((folk) => { pose(folk, 'press'); move(folk, by, 120); });
      await beat(110);
      for (let i = 0, blows = 4 + Math.floor(Math.random() * 3); i < blows; i += 1) {
        const [one, foe] = i % 2 ? [a, b] : [b, a];
        pose(one, 'strike');
        pose(foe, 'windup');
        spark(between(0.35, 0.9), 35);
        move(one, 4, 70);
        move(foe, -4, 70);
        await beat(115);
      }
      shout(pick(CLASH), a, gap() / 2, short + 2);
      both((folk) => { pose(folk, 'hit'); move(folk, -11, 220, { hop: 11 }); });
      await beat(240);
      both((folk) => pose(folk, 'idle'));
      await beat(120);
    }

    /** Shoulder to shoulder: first one gives way, then the other. */
    async function shove() {
      both((folk) => pose(folk, 'windup'));
      await beat(200);
      const by = (gap() - reach) / 2;
      both((folk) => { pose(folk, 'press'); move(folk, by, 90); });
      await beat(90);
      spark(0.6);
      let push = pick([1, -1]);
      for (let i = 0; i < 12; i += 1) {
        if (i === 5) push = -push;
        both((folk) => { slide(folk, push * (i % 3 ? 2.4 : -1), 70); pose(folk, side(folk) === push ? 'press' : 'give'); });
        if (i % 3 === 1) spark(between(0.4, 0.8), 35);
        await beat(80);
      }
      spark(0.6);
      shout('KRRNG', a, gap() / 2, short + 2);
      both((folk) => { pose(folk, 'hit'); move(folk, -14, 240, { hop: 13 }); });
      await beat(260);
      both((folk) => pose(folk, 'idle'));
      await beat(120);
    }

    // ---- the last blow of a round

    /** Up in the air and down on top of the other one, who is flat for a moment. */
    async function slam(one, foe) {
      pose(one, 'crouch');
      await beat(300);
      pose(one, 'windup');
      move(one, gap() - reach + 14, 520, { hop: 48 });
      await beat(300);
      pose(one, 'strike');
      await beat(200);
      pose(foe, 'flat');
      pose(one, 'crouch');
      spark(0.3);
      dust(foe);
      shout(pick(SLAM), foe, -side(one) * 6, short * 0.8);
      jolt(foe);
      cheer(6);
      await beat(170);
      pose(one, 'idle');
      move(one, -16, 320, { hop: 15 });
      await beat(420);
    }

    /** A low charge, and the other one tumbles through the air. */
    async function launch(one, foe) {
      pose(one, 'windup');
      move(one, -9, 260);
      await beat(360);
      pose(one, 'strike');
      move(one, gap() - reach + 4, 120);
      await beat(105);
      spark(0.5);
      spark(0.8);
      shout(pick(CLASH), foe, 0, size(foe).tall);
      await beat(90);
      const ms = 860;
      pose(foe, 'idle');
      foe.figure.classList.add('tumbling');
      foe.figure.animate({ rotate: ['0deg', `${side(one) * 360}deg`] }, { duration: ms, easing: 'linear' });
      move(foe, -14, ms, { hop: 54 });
      cheer(6);
      await beat(230);
      pose(one, 'windup'); // looking up
      await beat(ms - 240);
      foe.figure.classList.remove('tumbling');
      pose(foe, 'flat');
      pose(one, 'idle');
      dust(foe);
      shout(pick(SLAM), foe, 0, 34);
      jolt(foe);
      await beat(420);
    }

    // ---- a round

    const names = pair.map((folk) => folk.name).join();
    await rest(known === names ? between(4500, 8000) : 1100);
    known = names;
    await square();
    for (let i = 3 + Math.floor(Math.random() * 3); i > 0; i -= 1) {
      await pick([clash, clash, strike, strike, stomp, flurry, shove])();
      await square();
    }
    const winner = pick(pair);
    const loser = other(winner);
    await pick([slam, launch])(winner, loser);
    pose(loser, 'cheer', 1); // pops back into shape
    await beat(110);
    if (winner.talks) say(winner, pick(winner.lines), { quietly: true });
    for (let step = 0; step < 10; step += 1) {
      pose(winner, 'cheer', step);
      pose(loser, step < 7 ? 'dizzy' : 'idle', step);
      await beat(130);
    }
    await square();
  }

  const free = (folk) => !folk.held && !folk.falling && folk.node.offsetWidth > 0;
  const scuffle = scene({
    who: () => pair,
    ready: () => !quietTime() && (scuffle.running ? pair.every(free) && pair[0]?.on === pair[1]?.on : rivals() !== null),
    play(beat) {
      pair = rivals();
      return fight(beat);
    },
    calm() {
      for (const folk of pair) {
        folk.figure.getAnimations().forEach((one) => one.cancel());
        folk.figure.classList.remove('tumbling');
        folk.show('idle');
      }
      pair = [];
    },
  });
  return scuffle;
}
