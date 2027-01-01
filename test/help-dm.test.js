import test from 'node:test';
import assert from 'node:assert/strict';
import { createHelpDm, createHelpDmServer, plainName } from '../src/help-dm.js';
import { loadConfig } from '../src/config.js';

const ANN = '100000000000000001';
const BOB = '100000000000000002';
const KEY = 'k'.repeat(40);

function setup({ send, mayGet = async () => true } = {}) {
  const sent = [];
  const clock = { at: 1_000_000 };
  const tell = createHelpDm({ owner: 'Sam', link: 'https://example.com', mayGet, now: () => clock.at,
    send: send ?? (async (user, text) => { sent.push([user, text]); }) });
  const ask = (more = {}) => tell({ user: ANN, result: 'fixed', server: 'Castle', job: 'j1', ...more });
  return { sent, clock, ask, tell };
}

test('each result has its own fixed sentence', async () => {
  const { ask, sent } = setup();
  for (const result of ['fixed', 'answered', 'passed-to-sam', 'needs-answer']) assert.equal(await ask({ result }), 'sent');
  assert.equal(new Set(sent.map(([, text]) => text)).size, 4);
  for (const [user, text] of sent) {
    assert.equal(user, ANN);
    assert.match(text, /\*\*Castle\*\*/);
    assert.match(text, /<https:\/\/example\.com>$/);
  }
});

test('a server name cannot carry links, mentions or formatting', () => {
  assert.equal(plainName('@everyone **hi** [x](https://evil.example/a) <@1> `c`'), 'everyone hi x (https evil.example a) 1 c');
  assert.equal(plainName('a\n# big\u202e\u200b'), 'a big');
  assert.equal(plainName('***'), 'your game server');
  assert.equal([...plainName('é'.repeat(90))].length, 40);
});

test('the same job and result is told once, also when asked twice at the same moment', async () => {
  const { ask, sent } = setup();
  assert.deepEqual(await Promise.all([ask(), ask()]), ['sent', 'sent']);
  assert.equal(await ask(), 'sent');
  assert.equal(sent.length, 1);
});

test('six an hour for one person, thirty for everybody', async () => {
  const { ask, sent, clock } = setup();
  for (let i = 0; i < 6; i += 1) assert.equal(await ask({ job: `a${i}` }), 'sent');
  assert.equal(await ask({ job: 'a6' }), 'too-many');
  assert.equal(await ask({ job: 'b', user: BOB }), 'sent');
  for (let i = 0; i < 23; i += 1) assert.equal(await ask({ job: `c${i}`, user: String(200000000000000000n + BigInt(i)) }), 'sent');
  assert.equal(await ask({ job: 'd', user: BOB }), 'too-many');
  assert.equal(sent.length, 30);
  clock.at += 61 * 60 * 1000;
  assert.equal(await ask({ job: 'a6' }), 'sent');
});

test('people without the role get nothing, and closed DMs are reported', async () => {
  const outsider = setup({ mayGet: async () => false });
  assert.equal(await outsider.ask(), 'not-allowed');
  assert.equal(outsider.sent.length, 0);
  const closed = setup({ send: async () => { throw Object.assign(new Error('Cannot send'), { code: 50007 }); } });
  assert.equal(await closed.ask(), 'dms-closed');
});

test('after a failure the same message can be asked for again', async () => {
  let broken = true;
  const { ask } = setup({ send: async () => { if (broken) throw new Error('503'); } });
  await assert.rejects(ask(), /503/);
  broken = false;
  assert.equal(await ask(), 'sent');
});

test('odd requests are refused', async () => {
  const { ask, tell } = setup();
  for (const wrong of [{ user: '12' }, { user: 100 }, { result: 'hello' }, { result: 'constructor' }, { server: ' ' }, { server: 5 }, { job: '' }, { job: 'a b' }, { job: 'x'.repeat(65) }]) {
    await assert.rejects(ask(wrong), /must be/);
  }
  await assert.rejects(tell(), /must be/);
});

test('the door needs the key, takes one kind of request, and hides what went wrong', async () => {
  const logged = [];
  const { tell, sent } = setup({ mayGet: async (user) => { if (user === BOB) throw new Error('secret detail'); return true; } });
  const server = createHelpDmServer({ key: KEY, tell, log: (line) => logged.push(line) });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const at = `http://127.0.0.1:${server.address().port}`;
  const post = (body, { key = KEY, path = '/help-dm', method = 'POST' } = {}) =>
    fetch(at + path, { method, headers: key ? { authorization: `Bearer ${key}` } : {}, body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
  const good = { user: ANN, result: 'fixed', server: 'Castle', job: 'j1', text: 'free text' };
  assert.equal((await post(good, { key: null })).status, 401);
  assert.equal((await post(good, { key: 'wrong' })).status, 401);
  assert.equal((await post(good, { path: '/' })).status, 404);
  assert.equal((await post(good, { method: 'GET' })).status, 404);
  assert.equal((await post('{')).status, 400);
  assert.equal((await post('null')).status, 400);
  assert.equal((await post({ ...good, result: 'x' })).status, 400);
  assert.equal((await post('x'.repeat(5000))).status, 413);
  assert.equal(sent.length, 0);
  const res = await post(good);
  assert.deepEqual([res.status, await res.json()], [200, { answer: 'sent' }]);
  assert.doesNotMatch(sent[0][1], /free text/);
  const failed = await post({ ...good, user: BOB, job: 'j2' });
  assert.equal(failed.status, 502);
  assert.doesNotMatch(await failed.text(), /secret/);
  assert.match(logged[0], /secret detail/);
  server.close();
});

test('the settings for DMs are checked at the start', () => {
  const good = { DISCORD_TOKEN: 'abc', HELP_DM_KEY: KEY, HELP_DM_ROLE: `${ANN}/${BOB}`, HELP_DM_OWNER: 'Sam', HELP_DM_LINK: 'https://example.com' };
  assert.equal(loadConfig({ DISCORD_TOKEN: 'abc' }).helpDm, null);
  assert.deepEqual(loadConfig(good).helpDm, { key: KEY, guild: ANN, role: BOB, owner: 'Sam', link: 'https://example.com', port: 8081 });
  for (const wrong of [{ HELP_DM_KEY: 'short' }, { HELP_DM_ROLE: '' }, { HELP_DM_ROLE: ANN }, { HELP_DM_OWNER: 'a b' }, { HELP_DM_LINK: 'http://x' }]) {
    assert.throws(() => loadConfig({ ...good, ...wrong }), /HELP_DM_/);
  }
});
