// A small door for the Help page's server: "tell this friend how it went".
// The caller picks one of four results and never writes the text, so a stolen
// key can't make the bot say anything else. Keep the port off the internet.
import http from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const PER_PERSON = 6; // DMs in an hour
const IN_TOTAL = 30;
const MAX_BODY = 2048;
const DMS_CLOSED = 50007; // Discord: "Cannot send messages to this user"

const digest = (text) => createHash('sha256').update(text).digest();

/** A server's name as plain words: no links, mentions or formatting. */
export function plainName(name) {
  const words = String(name).normalize('NFKC').replace(/[^\p{L}\p{N} '.()&+-]/gu, ' ').replace(/\s+/g, ' ').trim();
  return [...words].slice(0, 40).join('').trim() || 'your game server';
}

/** The four things the bot can say, by the name of the result. */
export function sentences({ owner, link }) {
  const end = `\n<${link}>`;
  return {
    fixed: (name) => `Help is done: **${name}** is running again.${end}`,
    answered: (name) => `Help has answered your question about **${name}**. Nothing needed fixing. Open Help to read it.${end}`,
    [`passed-to-${owner.toLowerCase()}`]: (name) => `Help couldn't fix **${name}** this time. ${owner} has been told and will take a look.${end}`,
    'needs-answer': (name) => `Help has a question about **${name}** before it can go on. Open Help to answer it.${end}`,
  };
}

/**
 * @param {{ owner: string, link: string, mayGet: (user: string) => Promise<boolean>,
 *           send: (user: string, text: string) => Promise<unknown>, now?: () => number, log?: Function }} deps
 */
export function createHelpDm({ owner, link, mayGet, send, now = Date.now, log = () => {} }) {
  const say = sentences({ owner, link });
  const told = new Map(); // "job result" -> when
  let recent = []; // { user, at } of the last hour

  return async ({ user, result, server, job } = {}) => {
    if (typeof user !== 'string' || !/^\d{17,20}$/.test(user)) throw new TypeError('user must be a Discord ID.');
    if (typeof result !== 'string' || !Object.hasOwn(say, result)) throw new TypeError(`result must be one of ${Object.keys(say).join(', ')}.`);
    if (typeof server !== 'string' || !server.trim()) throw new TypeError('server must be a name.');
    if (typeof job !== 'string' || !/^[\w-]{1,64}$/.test(job)) throw new TypeError('job must be up to 64 letters, digits, - or _.');

    const at = now();
    for (const [key, when] of told) if (at - when > DAY_MS) told.delete(key);
    recent = recent.filter((one) => at - one.at < HOUR_MS);
    const key = `${job} ${result}`;
    if (told.has(key)) return 'sent'; // asked twice, told once
    if (recent.length >= IN_TOTAL || recent.filter((one) => one.user === user).length >= PER_PERSON) return 'too-many';

    // Taken before anything is awaited, so two calls at once can't both pass.
    const turn = { user, at };
    told.set(key, at);
    recent.push(turn);
    try {
      if (!await mayGet(user)) { told.delete(key); return 'not-allowed'; }
      await send(user, say[result](plainName(server)));
      log(`[help] told ${user}: ${result}`);
      return 'sent';
    } catch (err) {
      told.delete(key);
      if (err?.code === DMS_CLOSED) return 'dms-closed';
      throw err;
    }
  };
}

/** POST /help-dm with "Authorization: Bearer <key>" and JSON. Nothing else is here. */
export function createHelpDmServer({ key, tell, log = () => {} }) {
  const wanted = digest(`Bearer ${key}`);
  return http.createServer(async (req, res) => {
    const reply = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', connection: 'close' });
      res.end(JSON.stringify(body));
    };
    if (!timingSafeEqual(digest(req.headers.authorization ?? ''), wanted)) return reply(401, { error: 'Wrong key.' });
    if (req.method !== 'POST' || req.url !== '/help-dm') return reply(404, { error: 'Nothing here.' });
    let body = '';
    try {
      for await (const piece of req) {
        body += piece;
        if (body.length > MAX_BODY) return reply(413, { error: 'Too long.' });
      }
      body = JSON.parse(body);
    } catch {
      return reply(400, { error: 'Send JSON.' });
    }
    try {
      return reply(200, { answer: await tell(body ?? {}) });
    } catch (err) {
      if (err instanceof TypeError && /must be/.test(err.message)) return reply(400, { error: err.message });
      log(`[help] could not send a DM: ${err.message}`);
      return reply(502, { error: 'Discord did not take the message.' });
    }
  });
}
