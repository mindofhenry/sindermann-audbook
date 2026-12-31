import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createVisitors } from '../src/portal/visitors.js';

async function folder(files) {
  const dir = await mkdtemp(join(tmpdir(), 'visitors-'));
  for (const [name, body] of Object.entries(files)) await writeFile(join(dir, name), body);
  return { visitors: createVisitors(dir), dir, close: () => rm(dir, { recursive: true }) };
}

test('a picture in the folder is a visitor, named after the file, who says the lines beside it', async () => {
  const { visitors, close } = await folder({ 'uncle-bob.png': 'bob', 'aunt-may.png': 'may', 'aunt-may.txt': 'Tea?\r\n\n  Cake?  \n' });
  assert.deepEqual(await visitors.list(), [
    { name: 'Aunt May', src: '/visitors/aunt-may.png', lines: ['Tea?', 'Cake?'] },
    { name: 'Uncle Bob', src: '/visitors/uncle-bob.png', lines: [] },
  ]);
  assert.equal(String(await visitors.picture('aunt-may')), 'may');
  await close();
});

test('somebody added later shows up without a restart', async () => {
  const { visitors, dir, close } = await folder({});
  assert.deepEqual(await visitors.list(), []);
  await writeFile(join(dir, 'late.png'), 'x');
  assert.deepEqual((await visitors.list()).map(({ name }) => name), ['Late']);
  await close();
});

test('nobody is there without the folder', async () => {
  const visitors = createVisitors(join(tmpdir(), 'no-such-folder'));
  assert.deepEqual(await visitors.list(), []);
  assert.equal(await visitors.picture('aunt-may'), null);
});

test('other files are neither listed nor served', async () => {
  const { visitors, close } = await folder({ 'notes.txt': 'x', '.hidden.png': 'x', 'Shouting.png': 'x', 'two words.png': 'x', 'fine.png': 'x' });
  assert.deepEqual((await visitors.list()).map(({ src }) => src), ['/visitors/fine.png']);
  for (const name of ['../fine', '.hidden', 'Shouting', 'two words', 'notes', '', 'fine.png']) assert.equal(await visitors.picture(name), null, name);
  await close();
});

test('there is a limit to how many come and how big they are', async () => {
  const { visitors, close } = await folder({ ...Object.fromEntries(Array.from({ length: 15 }, (_, i) => [`guest-${i}.png`, 'x'])), 'huge.png': Buffer.alloc(2 * 1024 * 1024 + 1) });
  assert.equal((await visitors.list()).length, 12);
  assert.equal(await visitors.picture('huge'), null);
  await close();
});
