// A small pixel painter: shapes without smoothing, light from the top left, a
// black outline round every part, and a PNG at the end. No dependencies.
import { crc32, deflateSync } from 'node:zlib';

export class Cel {
  constructor(w, h) { Object.assign(this, { w, h, px: Array(w * h).fill(null) }); }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.px[y * this.w + x]; }
  set(x, y, c) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c; }
  each(tell) { for (let y = 0; y < this.h; y += 1) for (let x = 0; x < this.w; x += 1) tell(x, y); }
  mask(inside) { const m = new Uint8Array(this.w * this.h); this.each((x, y) => { if (inside(x, y)) m[y * this.w + x] = 1; }); m.has = (x, y) => x >= 0 && y >= 0 && x < this.w && y < this.h && m[y * this.w + x] === 1; return m; }

  // ---- shapes
  box(x0, y0, x1, y1, cut = 0) { return this.mask((x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && Math.min(x - x0, x1 - x) + Math.min(y - y0, y1 - y) >= cut); }
  oval(cx, cy, rx, ry = rx) { return this.mask((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1); }
  /** Rows of a symmetric shape: how far each one reaches left and right of cx. */
  rows(cx, top, reach) { return this.mask((x, y) => Math.abs(x - cx) <= (reach[y - top] ?? -1)); }
  poly(...points) {
    return this.mask((x, y) => {
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
        const [[ax, ay], [bx, by]] = [points[i], points[j]];
        if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      }
      return inside;
    });
  }
  limb(x0, y0, x1, y1, thick) {
    const [dx, dy] = [x1 - x0, y1 - y0]; const long = dx * dx + dy * dy || 1;
    return this.mask((x, y) => { const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / long)); return Math.hypot(x - x0 - t * dx, y - y0 - t * dy) <= thick / 2; });
  }
  join(...masks) { return this.mask((x, y) => masks.some((m) => m.has(x, y))); }
  less(a, b) { return this.mask((x, y) => a.has(x, y) && !b.has(x, y)); }
  both(a, b) { return this.mask((x, y) => a.has(x, y) && b.has(x, y)); }

  // ---- paint
  outline(m, c = '#000') { this.each((x, y) => { if (!m.has(x, y) && (m.has(x - 1, y) || m.has(x + 1, y) || m.has(x, y - 1) || m.has(x, y + 1))) this.set(x, y, c); }); }
  fill(m, c) { this.each((x, y) => { if (m.has(x, y)) this.set(x, y, typeof c === 'function' ? c(x, y) : c); }); }
  /** A solid part: base colour, shade along the lower right, light along the upper left, outline. */
  part(m, [base, low = base, lit = base], { sx = 2, sy = 2, light = 1, line = '#000' } = {}) {
    if (line) this.outline(m, line);
    this.fill(m, (x, y) => (!m.has(x + sx, y) || !m.has(x, y + sy) || !m.has(x + sx - 1, y + sy - 1) ? low : light && (!m.has(x - light, y) || !m.has(x, y - light)) ? lit : base));
    return m;
  }
  /** Something long held in a hand: `profile(u, v)` gives the colour u along it and v across it. */
  tool(x0, y0, degrees, profile, { line = '#000' } = {}) {
    const [c, s] = [Math.cos(degrees * Math.PI / 180), Math.sin(degrees * Math.PI / 180)];
    const colour = (x, y) => profile((x - x0) * c - (y - y0) * s, (x - x0) * s + (y - y0) * c);
    const m = this.mask((x, y) => colour(x, y));
    if (line) this.outline(m, line);
    this.fill(m, colour);
    return m;
  }
  dots(c, ...points) { for (const [x, y] of points) this.set(x, y, c); }
  /** A little drawing in letters. */
  stamp(x0, y0, art, colours) { art.forEach((row, y) => [...row].forEach((k, x) => { if (colours[k]) this.set(x0 + x, y0 + y, colours[k]); })); }
  put(other, dx = 0, dy = 0) { other.each((x, y) => { const c = other.get(x, y); if (c) this.set(x + dx, y + dy, c); }); return this; }

  // ---- whole pictures
  copy(how, w = this.w, h = this.h) { const out = new Cel(w, h); out.each((x, y) => { const [a, b] = how(x, y); out.set(x, y, this.get(a, b)); }); return out; }
  mirrored() { return this.copy((x, y) => [this.w - 1 - x, y]); }
  /** Tipped over backwards to the right, as somebody falling. */
  toppled() { return this.copy((x, y) => [y, this.h - 1 - x], this.h, this.w); }
  scaled(k) { return this.copy((x, y) => [Math.floor(x / k), Math.floor(y / k)], this.w * k, this.h * k); }
}

const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]); const out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4); return out; };
/** PNG with a palette, so a whole sheet stays a few kilobytes. */
export function png(cel) {
  const colours = [null, ...new Set(cel.px.filter(Boolean).map((c) => c.toUpperCase()))];
  if (colours.length > 256) throw new Error(`${colours.length} colours`);
  const at = new Map(colours.map((c, i) => [c, i]));
  const raw = Buffer.alloc((cel.w + 1) * cel.h);
  cel.each((x, y) => { raw[y * (cel.w + 1) + x + 1] = at.get(cel.get(x, y)?.toUpperCase() ?? null); });
  const head = Buffer.alloc(13); head.writeUInt32BE(cel.w, 0); head.writeUInt32BE(cel.h, 4); head[8] = 8; head[9] = 3;
  const rgb = (c) => { const v = c ?? '#000000'; const full = v.length === 4 ? `#${[...v.slice(1)].map((k) => k + k).join('')}` : v; return [1, 3, 5].map((i) => parseInt(full.slice(i, i + 2), 16)); };
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('PLTE', Buffer.from(colours.flatMap(rgb))), chunk('tRNS', Buffer.from([0])), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
