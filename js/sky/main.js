// One long zoom: from outside Neptune's path down to a person on a beach.
import { open, $, put, make, ORDER } from './ui.js?v=6378c046';
import { PLACES } from './places.js?v=6378c046';
import { smooth } from './astro.js?v=6378c046';
import { caption, numbers, NOTES } from './words.js?v=6378c046';
const chips = {}, box = document.querySelector('.chips');
const rect = () => { const r = $('panel').getBoundingClientRect(), W = innerWidth, H = innerHeight, side = r.width < W * .7 && r.height > H * .5; return { side, free: side ? { x: r.right, y: 0, w: W - r.right, h: H } : { x: 0, y: 0, w: W, h: Math.max(80, r.top + 14) } }; };
let L = null, key = '';
function layout(z) {
  const k = innerWidth + 'x' + innerHeight; if (k !== key || !L) {
    key = k; const { side, free } = rect(), small = Math.min(free.w, free.h) < 420, s = small ? Math.min(112, free.h * .34) : Math.min(164, free.w * .2), safe = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--top')) || 0;
    L = { small, panes: [{ x: 0, y: 0, w: innerWidth, h: innerHeight, free, lens: { x: free.x + free.w - s - (side ? 22 : 12), y: 56 + safe, w: s, h: s } }] };
    L.size = s; L.top = 56 + safe; L.right = free.x + free.w - (side ? 22 : 12); document.documentElement.style.setProperty('--foot', side ? '20px' : innerHeight - r0(free) + 10 + 'px'); L.at = 0;
  }
  // the round picture is a little smaller while the whole Earth is in view, so that it does not cover it
  const s = L.size * (1 - .16 * smooth(2.1, 2.7, z) * (1 - smooth(3.6, 4.3, z))), b = L.panes[0].lens; if (Math.abs(s - L.at) > .2) { L.at = s; Object.assign(b, { x: L.right - s, y: L.top, w: s, h: s }); const root = document.documentElement.style; root.setProperty('--lens-y', L.top + s + 6 + 'px'); root.setProperty('--lens-x', innerWidth - L.right - 10 + 'px'); root.setProperty('--lens-w', s + 20 + 'px'); }
  return L;
}
const r0 = (f) => f.y + f.h - 14;
let told = 0;
function paint(app, now) {
  const { S } = app, id = S.ids[0], on = S.next || id; for (const k in chips) chips[k].setAttribute('aria-pressed', String(k === on));
  const q = S.lens && S.lens[0]; $('lensName').hidden = !q || S.z < 1.85; if (q) put($('lensName'), `The ${q.body === 'sun' ? 'Sun' : 'Moon'} from ${PLACES[id].short}`);
  if (S.play && now - told < 120) return; told = now; $('cap').setAttribute('aria-live', S.play ? 'off' : 'polite');
  const [h, p] = caption(S.z, id, S.t); put($('capTitle'), h); put($('capBody'), p); numbers(S.z, id, S.t).forEach(([k, v], i) => { put($(`n${i}k`), k); put($(`n${i}v`), v); }); put($('note'), NOTES[Math.round(S.z)]); put($('evHead'), `Coming up in ${PLACES[id].short}`);
}
let app = null; for (const k of ORDER) { const b = make('button', 'chip'); b.type = 'button'; b.style.setProperty('--c', PLACES[k].color); b.append(make('i'), PLACES[k].short); b.addEventListener('click', () => app && app.pick(0, k)); box.append(chips[k] = b); }
open({ first: { z: 5, t: Date.UTC(2027, 7, 2, 8, 4), ids: ['cadiz'], look: 'sun' }, layout, paint, rows: 5, merge: ([a]) => a.map((e) => ({ e, who: [] })) }).then((a) => { app = a; }, (e) => { console.error(e); $('oops').hidden = false; put($('oopsText'), 'The 3D picture could not start on this device.'); });
