// Small helpers the other files share.
export const $ = (id) => document.getElementById(id);
export const clamp = (n, low, high) => Math.max(low, Math.min(n, high));
export const small = matchMedia('(max-width: 760px)');
export const still = matchMedia('(prefers-reduced-motion: reduce)');

export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((child) => child !== null && child !== undefined));
  return node;
}

/**
 * Follow the pointer from a pointerdown until it lets go. A press that hardly
 * moves is a click and calls nothing; the click after a real drag is dropped.
 */
export function drag(event, { move, end = () => {} }) {
  const node = event.currentTarget;
  const { clientX, clientY, pointerId } = event;
  let moved = false;
  node.setPointerCapture(pointerId);
  const onMove = (e) => {
    const [dx, dy] = [e.clientX - clientX, e.clientY - clientY];
    if (!moved && Math.hypot(dx, dy) < 5) return;
    moved = true;
    move(dx, dy);
  };
  const stop = () => {
    node.removeEventListener('pointermove', onMove);
    node.removeEventListener('pointerup', stop);
    node.removeEventListener('pointercancel', stop);
    if (!moved) return;
    const drop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
    node.addEventListener('click', drop, { capture: true, once: true });
    setTimeout(() => node.removeEventListener('click', drop, { capture: true }));
    end();
  };
  node.addEventListener('pointermove', onMove);
  node.addEventListener('pointerup', stop);
  node.addEventListener('pointercancel', stop);
}
