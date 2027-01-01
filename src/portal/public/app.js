// What the windows do: the way in to the other services, search, add to the
// shelf, show progress, list the shelf.
import { $, el } from './dom.js';
import { addLinks, boot, launcher, offer, open, rename } from './desktop.js';
import { welcomeBack } from './transitions.js';
import { invite } from './folks.js';
import { offerHelp } from './help.js';

const goHome = welcomeBack();
const form = $('search');
const statusLine = $('status');
const resultsList = $('results');
const shelfList = $('shelf');

let lastResults = [];
let lastType = 'audiobook';
let jobs = [];
let pollTimer = null;
const freshlyDone = new Set();

function say(text, problem = false) {
  statusLine.textContent = text;
  statusLine.classList.toggle('problem', problem);
}

async function api(path, options) {
  const res = await fetch(path, options);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'Something went wrong. Try again.');
  return body;
}

function duration(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}

const isMedia = (type) => type === 'movie' || type === 'tv';
const MEDIA_STAMPS = { available: 'On Jellyfin', partial: 'Partly on Jellyfin', requested: 'Requested' };

// Movies and TV: a Request button, or a stamp saying where the title stands.
function mediaAction(item) {
  if (item.state === 'blocked') return el('div', { className: 'act' }, el('span', { textContent: 'Not available' }));
  if (MEDIA_STAMPS[item.state]) {
    const stamp = el('span', { className: 'stamp', textContent: MEDIA_STAMPS[item.state] });
    if (item.fresh) { stamp.classList.add('fresh'); item.fresh = false; }
    return el('div', { className: 'act' }, stamp);
  }
  const button = el('button', { type: 'button', textContent: 'Request' });
  button.addEventListener('click', () => requestMedia(item, button));
  return el('div', { className: 'act' }, button);
}

async function requestMedia(item, button) {
  button.disabled = true;
  try {
    const { state } = await api('/api/request', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: lastType, id: item.id }),
    });
    item.state = 'requested';
    item.fresh = true;
    say(state === 'exists'
      ? `"${item.title}" was already requested.`
      : `Requested "${item.title}". It appears on Jellyfin once it has downloaded.`);
    renderResults();
  } catch (err) {
    button.disabled = false;
    say(err.message, true);
  }
}

function actionFor(item) {
  if (isMedia(lastType)) return mediaAction(item);
  const job = jobs.find((j) => j.key === `${lastType}:${item.id}`);
  if (!job || job.state === 'failed') {
    const button = el('button', { type: 'button', textContent: 'Add to shelf' });
    button.addEventListener('click', () => add(item, button));
    return job ? el('div', { className: 'act' }, button, el('span', { className: 'problem', textContent: job.error })) : el('div', { className: 'act' }, button);
  }
  if (job.state === 'queued') return el('div', { className: 'act' }, el('span', { textContent: 'Waiting its turn' }));
  if (job.state === 'working') {
    const p = job.progress;
    return el('div', { className: 'act' }, el('span', { textContent: p ? `Adding, file ${p.done} of ${p.total}` : 'Adding' }));
  }
  const stamp = el('span', { className: 'stamp', textContent: 'On the shelf' });
  if (freshlyDone.delete(job.key)) stamp.classList.add('fresh');
  return el('div', { className: 'act' }, stamp);
}

function renderResults() {
  resultsList.replaceChildren(...lastResults.map((item) =>
    el('li', {},
      el('p', { className: 'title', textContent: item.title }),
      el('p', { className: 'meta', textContent: [item.author, item.detail].filter(Boolean).join(', ') }),
      actionFor(item))));
}

// With links set up, this page is the way in to every service, not only the shelf.
const LINK_ICONS = { watch: /^watch/i, request: /^request/i, listen: /^listen/i, games: /^games?\b/i };
function renderHome({ title, tagline, links }, help) {
  if (title) {
    $('page-title').textContent = title;
    document.title = title;
  }
  $('strip').textContent = $('page-title').textContent;
  if (tagline || links.length) $('lede').textContent = tagline ?? 'Pick where you want to go.';
  const programs = links.map(({ name, url, detail }) => {
    const [icon = 'link'] = Object.entries(LINK_ICONS).find(([, known]) => known.test(name)) ?? [];
    return { name, url, detail, icon };
  });
  addLinks(programs);
  $('services').hidden = links.length === 0;
  $('services').querySelector('ul').replaceChildren(...programs.map((program) => {
    const tile = launcher(program, 'tile');
    tile.dataset.name = program.name;
    tile.append(el('span', { className: 'detail', textContent: program.url ? program.detail : 'Coming soon' }));
    return el('li', {}, tile);
  }));
  if (!help) return;
  const tile = launcher({ name: 'Help', icon: 'help', window: 'help' }, 'tile');
  tile.append(el('span', { className: 'detail', textContent: help }));
  $('services').querySelector('ul').append(el('li', { className: 'wide' }, tile));
}
const tileFor = (name) => [...document.querySelectorAll('.tile')].find((tile) => tile.dataset.name === name);

/** A little book cover: a colour, and the first letter that matters. */
function cover(title) {
  const letter = title.replace(/^(the|an?)\s+/i, '').charAt(0).toUpperCase();
  const colour = [...title].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 5;
  const node = el('span', { className: `cover c${colour}`, textContent: letter });
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function bookRow(book) {
  const command = `/play ${book.title}`;
  const meta = el('p', { className: 'meta', textContent: `${duration(book.duration)}, ${book.chapters} ${book.chapters === 1 ? 'chapter' : 'chapters'}` });
  const copy = el('button', { type: 'button', className: 'quiet', textContent: 'Copy', title: command });
  copy.setAttribute('aria-label', `Copy the command that plays ${book.title}`);
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(command);
      copy.textContent = 'Copied';
      setTimeout(() => { copy.textContent = 'Copy'; }, 1500);
    } catch {
      // The browser said no, so show what to type instead.
      copy.remove();
      meta.append('. Type ', el('code', { textContent: command }), ' in Discord.');
    }
  });
  return el('li', { className: 'book' }, cover(book.title),
    el('div', {}, el('p', { className: 'title', textContent: book.title }), meta), copy);
}

function renderListen(listenUrl) {
  const link = listenUrl && launcher({ name: 'listen in your browser', url: listenUrl, icon: 'listen' }, 'inline');
  $('listen').replaceChildren('Copy gives you the /play command for Discord.', ...(link ? [' Or ', link, '.'] : []));
}

// What is kept about people who use this site, in the owner's words.
function renderNotice(parts) {
  offer('data', Boolean(parts));
  $('notice-line').hidden = !parts;
  if (!parts) return;
  const more = el('button', { type: 'button', className: 'inline', textContent: 'What is kept about you' });
  more.addEventListener('click', () => open('data', more));
  $('notice-line').replaceChildren(parts[0].words, ' ', more);
  const nodes = [];
  for (const { kind, words } of parts) {
    if (kind !== 'item') nodes.push(el(kind === 'heading' ? 'h3' : 'p', { textContent: words }));
    else {
      if (nodes.at(-1)?.tagName !== 'UL') nodes.push(el('ul'));
      // "Name: the rest" gets a bold name.
      const [, name, rest] = /^([^:]{1,24}:)\s(.+)$/.exec(words) ?? [null, null, words];
      nodes.at(-1).append(el('li', {}, name && el('b', { textContent: name }), name ? ` ${rest}` : rest));
    }
  }
  $('notice').replaceChildren(...nodes);
}

async function renderShelf() {
  try {
    const { books, listenUrl, home, help, helpText, notice, types, prowlarr, upload, visitors } = await api('/api/library');
    offerHelp(help);
    offer('prowlarr', prowlarr);
    offer('upload', Boolean(upload));
    uploadLimit = upload ? upload.maxBytes : 0;
    $('upload-limit').textContent = upload ? `Up to ${size(upload.maxBytes)} a book.` : '';
    // Offer the audiobook/ebook choice only when both are switched on.
    const kinds = document.querySelector('.kinds');
    kinds.hidden = types.length < 2;
    for (const radio of kinds.querySelectorAll('input')) radio.closest('label').hidden = !types.includes(radio.value);
    if (types.includes('movie')) {
      rename('add', 'Add or request');
      $('lede').textContent = 'Audiobooks, movies and TV in one place.';
    }
    renderHome(home, help && (helpText ?? 'Something not working? Say what is wrong here.'));
    renderNotice(notice);
    renderListen(listenUrl);
    invite(visitors);
    if (books.length) shelfList.replaceChildren(...books.map(bookRow));
    else {
      const add = el('button', { type: 'button', textContent: 'Add the first book' });
      add.addEventListener('click', () => open('add', add));
      shelfList.replaceChildren(el('li', {}, el('p', { className: 'meta', textContent: 'No books here yet.' }), el('div', { className: 'act' }, add)));
    }
  } catch (err) {
    shelfList.replaceChildren(el('li', {}, el('p', { className: 'problem', textContent: err.message })));
  }
}

async function refreshJobs() {
  const before = new Map(jobs.map((j) => [j.key, j.state]));
  jobs = (await api('/api/jobs')).jobs;
  let finished = false;
  for (const job of jobs) {
    const was = before.get(job.key);
    if ((job.state === 'done' || job.state === 'exists') && was && was !== job.state) {
      freshlyDone.add(job.key);
      finished = true;
    }
  }
  renderResults();
  if (finished) renderShelf();
  const active = jobs.some((j) => j.state === 'queued' || j.state === 'working');
  clearTimeout(pollTimer);
  if (active) pollTimer = setTimeout(() => refreshJobs().catch(() => {}), 2000);
}

async function add(item, button) {
  button.disabled = true;
  try {
    await api('/api/add', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: lastType, id: item.id }),
    });
    say(`Adding "${item.title}". Big books take a few minutes.`);
    await refreshJobs();
  } catch (err) {
    button.disabled = false;
    say(err.message, true);
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const q = String(data.get('q')).trim();
  if (!q) return;
  lastType = String(data.get('type'));
  say(isMedia(lastType) ? 'Searching' : 'Searching the catalog');
  try {
    lastResults = (await api(`/api/search?type=${encodeURIComponent(lastType)}&q=${encodeURIComponent(q)}`)).results;
    const nothing = isMedia(lastType) ? `Nothing matches "${q}".` : `Nothing in the catalog matches "${q}". Try the author's last name.`;
    say(lastResults.length ? '' : nothing);
    renderResults();
  } catch (err) {
    lastResults = [];
    renderResults();
    say(err.message, true);
  }
});

// Prowlarr: a read-only lookup. Results are plain text with no links or buttons.
function size(bytes) {
  if (!bytes) return '';
  return bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`;
}

function age(days) {
  if (days === null) return '';
  if (days < 1) return 'today';
  return days < 365 ? `${days} d old` : `${Math.floor(days / 365)} y old`;
}

$('prowlarr-search').addEventListener('submit', async (event) => {
  event.preventDefault();
  const line = $('prowlarr-status');
  const list = $('prowlarr-results');
  const tell = (text, problem = false) => {
    line.textContent = text;
    line.classList.toggle('problem', problem);
  };
  const q = String(new FormData(event.target).get('q')).trim();
  if (!q) return;
  tell('Asking the indexers. This can take half a minute.');
  list.replaceChildren();
  try {
    const { results } = await api(`/api/prowlarr?q=${encodeURIComponent(q)}`);
    tell(results.length ? `${results.length} found` : `No indexer lists anything for "${q}".`);
    list.replaceChildren(...results.map((r) =>
      el('li', {},
        el('p', { className: 'title', textContent: r.title }),
        el('p', {
          className: 'meta',
          textContent: [r.indexer, size(r.size), r.seeders === null ? r.protocol : `${r.seeders} seeding`, age(r.age)].filter(Boolean).join(', '),
        }))));
  } catch (err) {
    tell(err.message, true);
  }
});

// Uploading your own book. Cloudflare refuses large request bodies, so each
// file goes up in pieces; a piece that fails is sent again a few times.
let uploadLimit = 0;
let uploadId = null;
let uploadStopped = false;
const TRIES = 4;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function sendPiece(id, index, offset, blob) {
  let problem;
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    if (uploadStopped) throw new Error('Upload cancelled.');
    try {
      const res = await fetch(`/api/upload/chunk?id=${encodeURIComponent(id)}&file=${index}&offset=${offset}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/octet-stream' },
        body: blob,
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) return body.received;
      // The server already has this piece (our last answer got lost): carry on from there.
      if (res.status === 409 && Number.isInteger(body.received) && body.received > offset) return body.received;
      problem = new Error(body.error || 'The upload was interrupted.');
      if (res.status < 500 && res.status !== 409 && res.status !== 408) throw Object.assign(problem, { final: true });
    } catch (err) {
      if (err.final) throw err;
      problem = err instanceof TypeError ? new Error('The connection dropped during the upload.') : err;
    }
    await pause(1500 * attempt);
  }
  throw problem;
}

$('upload-files').addEventListener('change', (event) => {
  const [first] = event.target.files;
  const title = $('upload-title');
  if (first && event.target.files.length === 1 && !title.value.trim()) title.value = first.name.replace(/\.[^.]+$/, '');
});

$('upload-cancel').addEventListener('click', () => { uploadStopped = true; });

$('upload-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const line = $('upload-status');
  const bar = $('upload-progress');
  const submit = event.target.querySelector('button[type="submit"]');
  const cancel = $('upload-cancel');
  const tell = (text, problem = false) => {
    line.textContent = text;
    line.classList.toggle('problem', problem);
  };
  const title = $('upload-title').value.trim();
  const files = [...$('upload-files').files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const total = files.reduce((sum, file) => sum + file.size, 0);
  if (!title || files.length === 0) return;
  if (uploadLimit && total > uploadLimit) return tell(`These files add up to ${size(total)}. The limit is ${size(uploadLimit)} a book.`, true);

  submit.disabled = true;
  cancel.hidden = false;
  bar.hidden = false;
  bar.value = 0;
  uploadStopped = false;
  const warn = (leave) => { leave.preventDefault(); };
  window.addEventListener('beforeunload', warn);
  try {
    tell('Starting the upload');
    const started = await api('/api/upload/start', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title, files: files.map((file) => ({ name: file.name, size: file.size })) }),
    });
    uploadId = started.id;
    let sent = 0;
    for (const [index, file] of files.entries()) {
      let offset = 0;
      while (offset < file.size) {
        const next = await sendPiece(started.id, index, offset, file.slice(offset, offset + started.chunkBytes));
        sent += next - offset;
        offset = next;
        bar.value = sent / total;
        tell(`Uploading file ${index + 1} of ${files.length}: ${Math.floor((sent / total) * 100)}% (${size(sent)} of ${size(total)})`);
      }
    }
    tell('Putting it on the shelf');
    const done = await api('/api/upload/finish', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: started.id }),
    });
    uploadId = null;
    tell(`"${done.title}" is on the shelf. In Discord, type: /play ${done.title}`);
    event.target.reset();
    renderShelf();
  } catch (err) {
    tell(err.message, true);
    if (uploadId) {
      // Free the server's half-finished copy; if this fails it expires by itself.
      api('/api/upload/cancel', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: uploadId }),
      }).catch(() => {});
      uploadId = null;
    }
  } finally {
    window.removeEventListener('beforeunload', warn);
    submit.disabled = false;
    cancel.hidden = true;
    bar.hidden = true;
  }
});

// The search box hint follows the kind being searched.
for (const radio of form.querySelectorAll('input[name="type"]')) {
  radio.addEventListener('change', () => {
    $('q').placeholder = isMedia(radio.value) ? 'Title' : 'Title or author';
  });
}

// Home's own shortcuts, for when the icons on the desktop are out of sight.
$('shortcuts').append(
  launcher({ name: 'On the shelf', icon: 'shelf', window: 'shelf' }, 'shortcut'),
  launcher({ name: 'Add a book', icon: 'add', window: 'add' }, 'shortcut'));

refreshJobs().catch(() => {});
await renderShelf();
boot();
goHome(tileFor);

// The Back button may bring this page back exactly as it was left.
addEventListener('pageshow', (event) => {
  if (!event.persisted) return;
  welcomeBack()(tileFor);
  renderShelf();
});
