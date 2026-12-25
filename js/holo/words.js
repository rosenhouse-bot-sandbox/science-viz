// Holotheater: every sentence and number on the page. Numbers come from the model.
import * as M from './model.js?v=0e514b18';
export const { STOPS } = M;
const num = (v) => Math.round(v).toLocaleString('en-US'), feet = (v) => `${num(v)} feet`;
export const WAY_NAMES = { patent: 'Floor and ceiling', floor: 'Floor only', booth: 'Back of the room' };
// How much of the light that gets through the cloth lands on the jungle screen, as a part of 1. st: the page's settings
const memo = new Map();
export function strayOf(st) { const { way, gap, top, bottom } = st, k = [way, gap.toFixed(2), top, bottom].join(); if (!memo.has(k)) memo.set(k, M.stray(way, gap, 62, 38, M.halves(M.projectors(way, gap), top, bottom)).screen); return memo.get(k); }
export const percent = (v) => (v <= 0 ? '0%' : v < 0.01 ? 'under 1%' : `${num(v * 100)}%`);
export const billions = Math.round(M.SLOWEST / 1e10) * 10;

export function caption(i, st) {
  const { way, gap, jungle } = st, leak = strayOf(st) > 0;
  if (!st.top && !st.bottom) return ['The dinosaur is off', jungle ? 'You can see the jungle right through the cloth.' : 'Now everything is dark.'];
  if (i === 3) return ['Mostly holes', `Some of the projectors’ light hits a thread and bounces to your eyes. The rest goes through the holes.${jungle ? ' The jungle’s light comes out through the same holes.' : ''}`];
  if (way === 'booth') return ['Now there are two dinosaurs', 'Most of the light goes straight through the cloth. It lands on the jungle screen and makes a second dinosaur, brighter than the first.'];
  if (way === 'floor' && (st.bottom || !leak)) return leak ? ['Now there are two dinosaurs', 'One projector draws the whole picture. The low part of its light goes through the cloth and lands on the jungle screen.'] : ['This half misses the screen', 'The high part of the light goes up to the ceiling. Only the low part lands on the jungle screen.'];
  if (leak && (i < 2 || way === 'floor')) return ['Too close', 'Light that gets through the cloth now lands on the jungle screen. Farther apart, it misses.'];
  return [
    ['Leftover light misses the screen', 'One projector on the floor draws the top half. One near the ceiling draws the bottom half. Light that gets through goes mostly to the ceiling and the floor.'],
    [`Two flat pictures, ${feet(gap)} apart`, 'The dinosaur is on see-through cloth. The jungle is on a screen behind it. Move left and right, and the dinosaur moves against the trees.'],
    ['The two halves meet here', 'The neck above the middle of this picture is lit from the floor. Everything below is lit from the ceiling. Turn off a half to see the line.'],
  ][i];
}
export const numbers = (st) => [
  [`${num(st.gap)} ft`, 'from the cloth to the jungle screen'],
  [st.top || st.bottom ? percent(strayOf(st)) : 'none', 'of the leftover light lands on that screen'],
  [`${num(M.disparity(st.gap) / M.ACUITY)}×`, 'the smallest gap in depth your two eyes can see, from this row'],
];
export const note = (i, st) => [
  'The near wall is left out. The beams show because the air is drawn hazy.',
  `${st.way !== 'booth' && st.top ? 'The faint shape on the ceiling is light that went through the cloth. ' : ''}The patent application shows a meat-eater. This dinosaur is our pick.`,
  'Projectors can only add light. So where the dinosaur is dark, the jungle shows through.',
  `Time runs ${billions} billion times slower here, so you can see light move. The net is drawn square. Real gauze is knitted.`,
][i];
export const sideText = (x) => (Math.abs(x) < 0.02 ? 'in the middle' : `${num(Math.abs(x) * M.SEAT.reach)} feet to the ${x > 0 ? 'right' : 'left'}`);
