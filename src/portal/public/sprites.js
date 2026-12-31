// Made together with the cast-*.png pictures by scripts/draw-cast.mjs. Change it there.
// w and h: one frame. across: frames in a row. box: the body in a frame, as x, y, width, height.
export const SPRITES = {
  cullender: { w: 104, h: 64, across: 14, box: [25, 7, 35, 56], frames: {idle: [0, 1], walk: [2, 3], raise: [4], slash: [5, 6], block: [7], hit: [8, 9], leap: [10], blink: [11], cheer: [12, 13]} },
  sodium: { w: 104, h: 64, across: 14, box: [45, 11, 35, 52], frames: {idle: [0, 1], walk: [2, 3], raise: [4], lunge: [5, 6], block: [7], hit: [8, 9], down: [10, 11], laugh: [12, 13]} },
  kettle: { w: 76, h: 64, across: 7, box: [1, 2, 68, 61], frames: {idle: [0, 1], blink: [2], walk: [3, 4], cheer: [5, 6]} },
  thyme: { w: 72, h: 64, across: 7, box: [3, 3, 60, 60], frames: {idle: [0, 1], blink: [2], walk: [3, 4], cheer: [5, 6]} },
  dill: { w: 52, h: 64, across: 7, box: [2, 6, 44, 57], frames: {idle: [0, 1], blink: [2], walk: [3, 4], cheer: [5, 6]} },
  pepper: { w: 52, h: 64, across: 7, box: [6, 9, 39, 54], frames: {idle: [0, 1], blink: [2], walk: [3, 4], cheer: [5, 6]} },
  spark: { w: 25, h: 25, across: 3, box: [0, 0, 25, 25], frames: {burst: [0, 1, 2]} },
  puff: { w: 27, h: 25, across: 4, box: [0, 0, 27, 25], frames: {burst: [0, 1, 2, 3]} },
};
