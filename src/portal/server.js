// The friends homepage: search the public-domain catalogs, add a book to the
// shelf, see what is there. Meant to sit behind Cloudflare Access, which is
// what decides who may open it.
import { createHash } from 'node:crypto';
import http from 'node:http';
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { UploadError } from './upload.js';

// Every file in public/ of a known kind is served, read once at startup.
const PUBLIC = fileURLToPath(new URL('./public/', import.meta.url));
const KINDS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};
// Browsers keep a copy and ask each time whether it is still the right one.
const tagged = (body, type) => ({ body, type, etag: `"${createHash('sha256').update(body).digest('base64url').slice(0, 20)}"` });
const STATIC = Object.fromEntries(readdirSync(PUBLIC).filter((name) => KINDS[extname(name)])
  .map((name) => [name === 'index.html' ? '/' : `/${name}`, tagged(readFileSync(join(PUBLIC, name)), KINDS[extname(name)])]));
const SECURITY = {
  'content-security-policy': "default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};
const MAX_WAITING = 5;
const KEEP_JOBS = 30;
const MAX_PROWLARR_SEARCHES = 2; // at once, so the page cannot hammer the indexers
const MEDIA_TYPES = ['movie', 'tv'];
const MAX_REQUESTS_PER_DAY = 10; // per person, so one click-happy friend cannot fill the disk
const DAY_MS = 24 * 60 * 60 * 1000;

class HttpError extends Error {
  constructor(status, message, extra = undefined) { super(message); this.status = status; this.extra = extra; }
}

/**
 * @param {{ catalog: object, library: object, listenUrl?: string|null,
 *           home?: { title: string|null, tagline: string|null, links: { name: string, url: string|null, detail: string }[] },
 *           help?: { url: string, login: string|null, text?: string|null } | null,
 *           addBook: (type: string, plan: object, onProgress: Function) => Promise<{status: string}>,
 *           prowlarr?: { search: (query: string) => Promise<object[]> } | null,
 *           seerr?: { search: Function, request: Function } | null,
 *           uploads?: object | null, uploaders?: string[],
 *           visitors?: { list: Function, picture: Function } | null, notice?: { parts: Function } | null,
 *           now?: () => number, log?: Function }} deps
 */
export function createPortal({ catalog, library, addBook, listenUrl = null, home = { title: null, tagline: null, links: [] }, help = null, prowlarr = null, seerr = null, uploads = null, uploaders = [], visitors = null, notice = null, now = Date.now, log = () => {} }) {
  // The page may show one thing from elsewhere: the Help window, and the sign-in in front of it.
  const security = help ? { ...SECURITY,
    'content-security-policy': `${SECURITY['content-security-policy']}; frame-src ${[new URL(help.url).origin, help.login].filter(Boolean).join(' ')}` } : SECURITY;
  const jobs = new Map(); // key -> job, insertion order = age
  let chain = Promise.resolve(); // downloads run one at a time
  let prowlarrSearches = 0;
  const requestTimes = new Map(); // person -> times of their requests in the last day

  // A browser on another site must not be able to trigger anything here.
  function guardOrigin(req) {
    if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) {
      throw new HttpError(403, 'Requests from other sites are not allowed.');
    }
  }
  function guardPost(req) {
    if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) throw new HttpError(415, 'Send JSON.');
    guardOrigin(req);
  }

  // Uploading is for the people named in UPLOAD_EMAILS ("*" means everybody
  // Cloudflare Access lets in). Access puts the person's email on the request.
  const emailOf = (req) => String(req.headers['cf-access-authenticated-user-email'] ?? '').trim().toLowerCase();
  const mayUpload = (req) => Boolean(uploads) && (uploaders.includes('*') || (emailOf(req) !== '' && uploaders.includes(emailOf(req))));
  function uploader(req) {
    if (!uploads) throw new HttpError(404, 'Uploads are not set up.');
    if (!mayUpload(req)) throw new HttpError(403, 'You are not allowed to upload books.');
    return emailOf(req) || 'unknown';
  }
  // Upload problems carry their own status, and sometimes where to resume.
  async function uploading(work) {
    try {
      return await work();
    } catch (err) {
      if (err instanceof UploadError) throw new HttpError(err.status, err.message, err.extra);
      // The browser went away mid-piece. Nothing to report: it will send the piece again.
      if (err?.code === 'ECONNRESET' || err?.code === 'ERR_STREAM_PREMATURE_CLOSE') throw new HttpError(400, 'The connection dropped during the upload.');
      throw err;
    }
  }

  function enqueue(type, id, plan, by) {
    const key = `${type}:${id}`;
    const current = jobs.get(key);
    if (current && (current.state === 'queued' || current.state === 'working')) return current;
    const waiting = [...jobs.values()].filter((j) => j.state === 'queued').length;
    if (waiting >= MAX_WAITING) throw new HttpError(429, 'Several books are already downloading. Try again in a few minutes.');

    const job = { key, type, title: plan.title, author: plan.author, state: 'queued', progress: null, error: null, by };
    jobs.delete(key);
    jobs.set(key, job);
    while (jobs.size > KEEP_JOBS) jobs.delete(jobs.keys().next().value);

    chain = chain.then(async () => {
      job.state = 'working';
      try {
        const result = await addBook(type, plan, (progress) => { job.progress = progress; });
        if (result.status === 'added') await library.rescan();
        job.state = result.status === 'exists' ? 'exists' : 'done';
        log(`[portal] ${job.state}: "${job.title}" (${type}) for ${by ?? 'unknown'}`);
      } catch (err) {
        job.state = 'failed';
        job.error = err.message;
        log(`[portal] failed: "${job.title}" (${type}): ${err.message}`);
      }
    });
    return job;
  }

  const routes = {
    'GET /api/search': async (req, url) => {
      const type = url.searchParams.get('type');
      const source = seerr && MEDIA_TYPES.includes(type) ? seerr : catalog;
      try {
        return { results: await source.search(type, url.searchParams.get('q')) };
      } catch (err) {
        throw new HttpError(/type/i.test(err.message) ? 400 : 502, err.message);
      }
    },

    // Movies and TV: file a request with Seerr. What happens next is Seerr's business.
    'POST /api/request': async (req) => {
      if (!seerr) throw new HttpError(404, 'Movie and TV requests are not set up.');
      guardPost(req);
      const { type, id } = await readJson(req);
      const who = req.headers['cf-access-authenticated-user-email'] ?? 'unknown';
      const recent = (requestTimes.get(who) ?? []).filter((at) => now() - at < DAY_MS);
      if (recent.length >= MAX_REQUESTS_PER_DAY) {
        throw new HttpError(429, `You have made ${MAX_REQUESTS_PER_DAY} requests in the last day. Try again tomorrow.`);
      }
      let result;
      try {
        result = await seerr.request(type, id);
      } catch (err) {
        log(`[portal] request failed: ${type} ${id} for ${who}: ${err.message}`);
        throw new HttpError(502, err.message);
      }
      if (result.status === 'requested') {
        requestTimes.set(who, [...recent, now()]);
        log(`[portal] requested: ${type} ${id} for ${who}`);
      }
      // "state", not "status": the latter is how a route sets its HTTP status.
      return { state: result.status };
    },

    'POST /api/add': async (req) => {
      guardPost(req);
      const { type, id } = await readJson(req);
      let plan;
      try {
        plan = await catalog.plan(type, id);
      } catch (err) {
        throw new HttpError(400, err.message);
      }
      const job = enqueue(type, id, plan, req.headers['cf-access-authenticated-user-email'] ?? null);
      return { status: 202, job };
    },

    'GET /api/jobs': async () => ({ jobs: [...jobs.values()].reverse() }),

    // Your own audiobooks, sent in pieces (see upload.js).
    'POST /api/upload/start': async (req) => {
      const by = uploader(req);
      guardPost(req);
      const { title, files } = await readJson(req, 256 * 1024);
      const started = await uploading(() => uploads.start({ title, files, by }));
      log(`[portal] upload started: "${title}" (${started.files.length} files) for ${by}`);
      return { status: 201, ...started };
    },

    'PUT /api/upload/chunk': async (req, url) => {
      const by = uploader(req);
      guardOrigin(req);
      if (!/^application\/octet-stream\b/i.test(req.headers['content-type'] ?? '')) throw new HttpError(415, 'Send the bytes as application/octet-stream.');
      const number = (name) => (/^\d{1,15}$/.test(url.searchParams.get(name) ?? '') ? Number(url.searchParams.get(name)) : NaN);
      const [file, offset] = [number('file'), number('offset')];
      if (Number.isNaN(file) || Number.isNaN(offset)) throw new HttpError(400, 'Say which file and where the piece starts.');
      // Refuse an oversized piece before reading it, while we can still answer.
      if (Number(req.headers['content-length'] ?? 0) > uploads.chunkBytes) throw new HttpError(413, `Send at most ${uploads.chunkBytes} bytes per chunk.`);
      return uploading(() => uploads.chunk({ id: url.searchParams.get('id'), file, offset, by }, req));
    },

    'POST /api/upload/finish': async (req) => {
      const by = uploader(req);
      guardPost(req);
      const { id } = await readJson(req);
      const { title } = await uploading(() => uploads.finish({ id, by }));
      await library.rescan();
      log(`[portal] uploaded: "${title}" for ${by}`);
      return { state: 'added', title };
    },

    'POST /api/upload/cancel': async (req) => {
      const by = uploader(req);
      guardPost(req);
      const { id } = await readJson(req);
      await uploading(() => uploads.cancel({ id, by }));
      return { state: 'cancelled' };
    },

    // Read-only: lists what Prowlarr's indexers have. Nothing can be added from it.
    'GET /api/prowlarr': async (req, url) => {
      if (!prowlarr) throw new HttpError(404, 'Prowlarr search is not set up.');
      if (prowlarrSearches >= MAX_PROWLARR_SEARCHES) throw new HttpError(429, 'A search is already running. Try again in a moment.');
      prowlarrSearches += 1;
      try {
        return { results: await prowlarr.search(url.searchParams.get('q')) };
      } catch (err) {
        throw new HttpError(502, err.message);
      } finally {
        prowlarrSearches -= 1;
      }
    },

    'GET /api/library': async (req) => ({
      listenUrl,
      home,
      help: help?.url ?? null,
      helpText: help?.text ?? null,
      visitors: await visitors?.list() ?? [],
      notice: await notice?.parts() ?? null,
      prowlarr: Boolean(prowlarr),
      upload: mayUpload(req) ? { maxBytes: uploads.maxBytes } : null,
      types: [...catalog.types, ...(seerr ? MEDIA_TYPES : [])],
      books: library.books.map((b) => ({ title: b.title, duration: Math.round(b.timeline.duration), chapters: b.timeline.chapters.length })),
    }),

    'GET /healthz': async () => ({ ok: true }),
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://local');
    const send = (status, type, body, headers = { 'cache-control': 'no-store' }) => {
      res.writeHead(status, { ...security, 'content-type': type, ...headers });
      res.end(body);
    };

    const sendFile = ({ body, type, etag }) => {
      const same = (req.headers['if-none-match'] ?? '').includes(etag); // a proxy may have made it W/"..."
      return send(same ? 304 : 200, type, same ? undefined : body, { 'cache-control': 'private, no-cache', etag });
    };
    if (req.method === 'GET') {
      if (Object.hasOwn(STATIC, url.pathname)) return sendFile(STATIC[url.pathname]);
      const [, visitor] = /^\/visitors\/([^/]+)\.png$/.exec(url.pathname) ?? [];
      const picture = visitor && await visitors?.picture(visitor);
      if (picture) return sendFile(tagged(picture, KINDS['.png']));
    }

    const handler = routes[`${req.method} ${url.pathname}`];
    if (!handler) return send(404, 'application/json', JSON.stringify({ error: 'Not found.' }));
    try {
      const { status = 200, ...body } = await handler(req, url);
      send(status, 'application/json', JSON.stringify(body));
    } catch (err) {
      if (!(err instanceof HttpError)) log(`[portal] ${req.method} ${url.pathname}: ${err.stack ?? err}`);
      const known = err instanceof HttpError;
      send(known ? err.status : 500, 'application/json', JSON.stringify({ ...(known ? err.extra : null), error: known ? err.message : 'Something went wrong on the server.' }));
    }
  });

  return { server };
}

async function readJson(req, limit = 2048) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > limit) throw new HttpError(413, 'Request too large.');
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'That was not valid JSON.');
  }
}
