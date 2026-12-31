// Pictures that stand around on the home page. Put one in data/visitors:
// aunt-may.png is Aunt May. What she says when somebody clicks her goes in
// aunt-may.txt beside it, one line each. New pictures show up right away.
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MOST = 12; // the desktop is only so wide
const LARGEST = 2 * 1024 * 1024;
const MOST_LINES = 20;

const nameOf = (file) => file.split('-').map((word) => word[0].toUpperCase() + word.slice(1)).join(' ');

/** @param {string} dir folder with the pictures; it does not have to exist */
export function createVisitors(dir) {
  return {
    /** Everybody who is there: what they are called, where their picture is and what they say. */
    async list() {
      const files = await readdir(dir).catch(() => []);
      const names = files.filter((file) => file.endsWith('.png')).map((file) => file.slice(0, -4)).filter((name) => NAME.test(name)).sort().slice(0, MOST);
      return Promise.all(names.map(async (name) => {
        const text = await readFile(join(dir, `${name}.txt`), 'utf8').catch(() => '');
        const lines = text.split(/\r?\n/).map((line) => line.trim().slice(0, 200)).filter(Boolean).slice(0, MOST_LINES);
        return { name: nameOf(name), src: `/visitors/${name}.png`, lines };
      }));
    },

    /** The picture itself, or null when there is none by that name. */
    async picture(name) {
      if (!NAME.test(name)) return null;
      const file = join(dir, `${name}.png`);
      try {
        return (await stat(file)).size <= LARGEST ? await readFile(file) : null;
      } catch {
        return null;
      }
    },
  };
}
