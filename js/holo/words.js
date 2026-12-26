// Holotheater: every sentence and number on the page. Numbers come from the model.
import * as M from './model.js?v=4f13785b';
import { LENGTH } from './whale.js?v=4f13785b';
export const { STOPS } = M, SCENES = ['jungle', 'sea'];
const num = (v) => Math.round(v).toLocaleString('en-US'), feet = (v) => `${num(v)} feet`;
const SAY = { jungle: { animal: 'dinosaur', behind: 'jungle', bits: 'Rain and leaves' }, sea: { animal: 'whale', behind: 'ocean', bits: 'Plankton and seaweed' } };
// the words on the controls, by the id of what holds them
export function names(st) { const { animal, behind, bits } = SAY[st.scene], cap = (s) => s[0].toUpperCase() + s.slice(1); return { wayK: `Light the ${animal} from`, gapK: `Cloth to ${behind} screen`, topK: `${cap(animal)}, top half`, bottomK: `${cap(animal)}, bottom half`, jungleK: cap(behind), bitsK: bits }; }
// How much of the light that gets through the cloth lands on the screen behind it, as a part of 1. st: the page's settings
const memo = new Map();
export function strayOf(st) { const { way, gap, top, bottom } = st, k = [way, gap.toFixed(2), top, bottom].join(); if (!memo.has(k)) memo.set(k, M.stray(way, gap, 62, 38, M.halves(M.projectors(way, gap), top, bottom)).screen); return memo.get(k); }
export const percent = (v) => (v <= 0 ? '0%' : v < 0.01 ? 'under 1%' : `${num(v * 100)}%`);
export const billions = Math.round(M.SLOWEST / 1e10) * 10;

export function caption(i, st) {
  const { way, gap, jungle, bits } = st, sea = st.scene === 'sea', { animal, behind } = SAY[st.scene], leak = strayOf(st) > 0, lone = way === 'floor' || way === 'ceiling', bad = way === 'floor' ? 'bottom' : 'top';      // bad: the half whose light goes on to the screen
  if (!st.top && !st.bottom) return [`The ${animal} is off`, jungle ? `You can see the ${behind} right through the cloth.` : 'Now everything is dark.'];
  if (i === 3) return ['Mostly holes', `Some of the projectors’ light hits a thread and bounces to your eyes. The rest goes through the holes.${jungle ? ` The ${behind}’s light comes out through the same holes.` : ''}`];
  if (way === 'booth') return [`Now there are two ${animal}s`, `Most of the light goes straight through the cloth and lands on the ${behind} screen. It makes a second ${animal}, brighter than the first.`];
  if (lone && st[bad]) return [`Now there are two ${animal}s`, `The ${way} projector draws the ${bad} half here too. That half’s light goes through the cloth and lands on the ${behind} screen.`];
  if (leak) return i < 2 || lone ? ['Too close', `Light that gets through the cloth now lands on the ${behind} screen. Farther apart, it misses.`] : meet(sea);
  if (lone) return ['This half misses the screen', way === 'floor' ? `From the floor, the top half’s light goes on up to the ceiling. The bottom half’s light would land on the ${behind} screen.` : `From the ceiling, the bottom half’s light goes on down to the floor. The top half’s light would land on the ${behind} screen.`];
  if (i === 0 || (i === 1 && st.why)) return ['Each projector draws only half', `Light that gets through the cloth misses the ${behind} screen. The top half’s goes on to the ceiling, the bottom half’s to the floor. So you see one ${animal}.`];
  if (i === 2) return meet(sea);
  return [`Two flat pictures, ${feet(gap)} apart`, sea ? `The near whale${bits ? ' and the drifting bits are' : ' is'} on see-through cloth. The far whale is on a screen behind it. Move left and right, and they shift apart.` : `The dinosaur${bits ? ', the rain and the leaves are' : ' is'} on see-through cloth. The jungle is on a screen behind it. Move left and right, and ${bits ? 'they move' : 'the dinosaur moves'} against the trees.`];
}
const meet = (sea) => ['The two halves meet here', `The ${sea ? 'whale’s side' : 'neck'} above the middle of this picture is lit from the floor. Everything below is lit from the ceiling. Turn off a half to see the line.`];
export const numbers = (st) => [
  [`${num(st.gap)} ft`, `from the cloth to the ${SAY[st.scene].behind} screen`],
  [st.top || st.bottom ? percent(strayOf(st)) : 'none', 'of the light that gets through lands on that screen'],
  [`${num(M.disparity(st.gap) / M.ACUITY)}×`, 'the smallest gap in depth your two eyes can see, from this row'],
];
export const note = (i, st) => [
  'The near wall is left out. The beams show because the air is drawn hazy.',
  `${st.way !== 'booth' && st.way !== 'ceiling' && st.top ? 'The faint shape on the ceiling is light that went through the cloth. ' : ''}${st.scene === 'sea' ? `She is a humpback, ${LENGTH} feet long. The camera swims beside her, so the water goes past.${st.bits ? ' Real water holds many more bits, most too small to see.' : ''}` : `The patent application shows a meat-eater. This dinosaur is our pick.${st.bits ? ' Only the largest raindrops are drawn.' : ''}`}`,
  `Projectors can only add light. So where the ${SAY[st.scene].animal} is dark, the ${SAY[st.scene].behind} shows through.`,
  `Time runs ${billions} billion times slower here, so you can see light move. The net is drawn square. Real gauze is knitted.`,
][i];
// The side slider: in your seat it moves you along the row, and at the other stops it turns the view by an angle (radians).
export const sideName = (z) => (z < 0.5 ? 'Turn the view' : 'Move left and right');
export const sideText = (x, turn) => (Math.abs(x) < 0.02 ? 'in the middle' : `${turn ? `${num(turn * 180 / Math.PI)} degrees` : `${num(Math.abs(x) * M.SEAT.reach)} feet`} to the ${x > 0 ? 'right' : 'left'}`);
