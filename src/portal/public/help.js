// The Help window: a chat page from another address, shown in a frame. A
// sign-in page refuses to be framed, and the frame can't tell us so. The chat
// page therefore says when it is ready. Until it does, the frame stays hidden,
// and after a while there is a link to the whole page instead.
import { $, el } from './dom.js';
import { badge, isOpen, offer, onChange, toFront } from './desktop.js';

const PATIENCE = 8000;
const STATES = { idle: null, working: 'working', 'needs-you': 'needs you', done: 'done' };
let address = null;
let frame = null;
let timer = null;
let ready = false;

function show(part) {
  $('help-wait').hidden = part !== 'wait';
  $('help-door').hidden = part !== 'door';
  frame?.classList.toggle('ready', part === 'chat');
}

function hangUp() {
  clearTimeout(timer);
  frame?.remove();
  frame = null;
  ready = false;
  badge('help', null);
}

function connect() {
  hangUp();
  frame = el('iframe', { src: address, title: 'Help chat' });
  $('help').append(frame);
  show('wait');
  timer = setTimeout(() => show('door'), PATIENCE);
}

/** The server says whether there is a Help page, and where. */
export function offerHelp(url) {
  if (url === address) return;
  hangUp();
  address = url;
  if (url) $('help-link').href = url;
  offer('help', Boolean(url));
}

// Closing the window ends the chat here. On the taskbar it keeps going.
onChange(() => {
  const wanted = Boolean(address) && isOpen('help');
  if (wanted && !frame) connect();
  else if (!wanted && frame) hangUp();
});

addEventListener('message', (event) => {
  if (!frame || event.source !== frame.contentWindow || event.origin !== new URL(address).origin) return;
  const { type, state } = event.data ?? {};
  if (type === 'help-ready') {
    clearTimeout(timer);
    ready = true;
    show('chat');
  }
  if (type === 'help-status' && Object.hasOwn(STATES, state)) badge('help', STATES[state] && state, STATES[state]);
});

// Back from signing in on the other tab: try again.
addEventListener('focus', () => { if (frame && !ready && !$('help-door').hidden) connect(); });

// A click inside the frame never reaches this page, but it does take the focus.
addEventListener('blur', () => setTimeout(() => { if (frame && document.activeElement === frame) toFront('help'); }));
