// Water bottle: every sentence and number on the page. Numbers come from the model or from what was worked out for the case.
import * as M from './model.js?v=1faed9f3';
export const STOPS = ['Seat', 'Bottle', 'Lid'];
export const num = (v) => Math.round(v).toLocaleString('en-US'), psi = (p) => (p / M.PSI).toFixed(1), oz = (m3) => { const v = m3 / M.OZ; return v < 0.005 ? '0' : v < 0.095 ? v.toFixed(2) : v.toFixed(1); };
export const FACTS = { gap: (M.SEA - M.CABIN) / M.PSI, feet: Math.round(M.CABIN_FT / 100) * 100, hold: (M.SEA - M.CABIN) * M.SEAL.wide.A / 4.44822 };      // psi; feet; pounds that the outside air presses a shut cover down with
const gap = `${FACTS.gap.toFixed(0)} psi`;
export const CHOICES = {
  trip: { label: 'Fill and seal it', of: [['up', 'On the ground'], ['down', 'In the air']] }, lid: { label: 'Lid', of: [['straw', 'Straw'], ['wide', 'Straw + wide']] },
  fill: { label: 'Water', of: [['half', 'Half'], ['full', 'Full']] }, pose: { label: 'Open it', of: [['stand', 'Standing'], ['lie', 'Lying down']] },
};
export const action = (stage, o) => ({ open: 'Close and lock it', shut: o.trip === 'up' ? 'Take off' : 'Land', there: 'Unlock it', free: 'Press the button', held: 'Push the lid up', go: 'Open it again' })[stage];
export const doing = { close: 'Closing', lay: 'Laying it down', fly: { up: 'Climbing', down: 'Coming down' }, unlock: 'Unlocking', press: 'Pressing' };
const POUR = 0.2, POURS = ['Now it just pours', 'The pressures match. But the water stands higher than the edge of the opening, so it runs out.'];      // s after which a full bottle on its side only pours
// stage; o: the choices; k: what is known of this case: { fast: the air's top speed (m/s), quick: s until the pressures match, wet: s until water gets out, low: s until the straw’s water turns back or a bubble comes out of it, dry: s until no more water comes out of the straw }
export function caption(stage, o, k, t) {
  const up = o.trip === 'up', thousandths = Math.max(1, Math.round(k.quick * 1000));
  if (stage === 'open') return up ? ['On the ground', 'The air in the bottle has the same pressure as the air around it.'] : [`Cruising`, `The cabin is kept at the pressure of a mountain ${num(FACTS.feet)} feet high. The air in the open bottle has it too.`];
  if (stage === 'shut') return ['Sealed', 'The air in the bottle can’t get out now, and no more can get in.'];
  if (stage === 'fly') return up ? ['The cabin’s air thins out', 'The air in the bottle can’t. It keeps the pressure of the ground.'] : ['The cabin’s air gets denser', 'The air in the bottle can’t. It keeps the pressure of the flight.'];
  if (stage === 'there') return up ? [`${gap} more inside`, 'The air in the bottle pushes on the water and on the lid. The loop covers the button, so it can’t be pressed.'] : [`${gap} less inside`, 'The air outside presses the lid down. The loop covers the button, so it can’t be pressed.'];
  if (stage === 'free') return ['Unlocked', 'The button’s hook still holds the lid. The spring at the hinge is wound up and ready.'];
  if (stage === 'held') return ['It stays shut', `The hook is off, but the outside air holds the lid down with ${FACTS.hold.toFixed(1)} pounds. The spring is too weak for that.`];
  const c = `${o.trip}-${o.lid}-${o.pose}`;
  if (c === 'up-straw-lie' && o.fill === 'full') return ['Water comes out', 'The straw’s end is under the water, so the air pushes water out through the straw. A full bottle has little air, so it stops soon.'];
  if (c === 'up-straw-stand') return t < k.wet ? ['The air can’t get out', 'The straw’s end is under the water. So the air pushes the water up the straw.'] : t < k.dry ? ['So water comes out', `It sprays until the pressures nearly match. ${o.fill === 'half' ? 'A half full bottle has a lot of air, so it sprays a lot.' : 'A full bottle has little air, so it stops soon.'}`] : ['The spray is over', 'The little pressure that is left holds up the water in the straw.'];
  if (c === 'up-straw-lie') return ['Only air comes out', 'The straw’s end is above the water now. The air leaves through the straw.'];
  if (c === 'up-wide-lie' && o.fill === 'full') return t < POUR ? ['The water is in the way', 'Lying down, the water covers both openings. The air pushes it out.'] : POURS;
  if (up) return ['Just a puff', `The wide opening is above the water. The extra air leaves in ${thousandths} thousandths of a second, at up to ${num(k.fast * M.MPH / 10) * 10} mph.`];
  if (c === 'down-straw-stand') return t < k.low ? ['Air pushes down the straw', 'The air outside presses harder. It drives the water down the straw.'] : o.fill === 'half' ? ['A bubble bursts out below', 'Air blows out of the straw’s end and throws the water up. It has no way out, so it stays in.'] : ['The water swings back', 'It rises in the straw, goes past its own level, and a little spills out of the top.'];
  if (c === 'down-wide-lie' && o.fill === 'full') return t < POUR ? ['In, then out', 'The outside air pushes the water in the opening inward. The water bounces back and splashes out.'] : POURS;
  return ['Air rushes in', `It takes ${thousandths} thousandths of a second, at up to ${num(k.fast * M.MPH / 10) * 10} mph. The water stays in.`];
}
export const numbers = (p, out, spilled, stage) => [[`${psi(p)} psi`, 'air in the bottle'], [`${psi(out)} psi`, 'air around it'], [`${oz(spilled)} oz`, 'water that got out']];
export const note = (i, o) => [
  'The bottle and its lid are laid out after the maker’s patent and photos. The flight is sped up.',
  'The near half is cut away. The water is tinted. Each dot marks a bit of air: the closer the dots, the denser the air.',
  o.lid === 'straw' ? 'This lid lets air in by a small valve, but not out. The springs and the seal are our own estimate, set by a film of a real lid opening.' : 'The springs and the seal are our own estimate, set by a film of a real lid opening.',
][i];
export function slowText(rate) { if (rate > 0.95) return 'real time'; return `slowed ${num(+(1 / rate).toPrecision(2))} times`; }
export const clockText = (t) => (t < 0.0995 ? `${(t * 1000).toFixed(t < 0.00995 ? 1 : 0)} ms` : `${t.toFixed(2)} s`);
