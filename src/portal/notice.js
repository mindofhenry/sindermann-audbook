// What friends are told about their data. The words are the owner's own, in
// data/your-data.txt, because only the owner knows what else is running.
// "# " starts a heading, "- " a line of a list, anything else is a paragraph.
// The first line also stands at the foot of the Home window.
import { readFile } from 'node:fs/promises';

const LONGEST = 20_000;

export function createNotice(file) {
  return {
    /** Read each time, so that a change shows right away. Null when there is none. */
    async parts() {
      const text = (await readFile(file, 'utf8').catch(() => '')).slice(0, LONGEST);
      const parts = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
        const [, mark, words] = /^([#-])\s+(.+)$/.exec(line) ?? [null, '', line];
        return { kind: { '#': 'heading', '-': 'item' }[mark] ?? 'text', words };
      });
      return parts.length ? parts : null;
    },
  };
}
