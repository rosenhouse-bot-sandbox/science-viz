// Plasma globe: the small chart in the panel. For the first three scales, one cycle of the voltage and the light it makes; for the
// last, the energies that change an atom of each gas, against the energy of the electron on its way.
import * as M from './model.js?v=e6b8b63f';
const { mix, clamp } = M, SIZE = { w: 672, h: 230 }, BLUE = '#5b93ff', RED = '#f0a04f', GOLD = '#ffd34d', PALE = '#EAF0FF', DIM = 'rgba(234,240,255,.30)';
export function chart(cv) {
  const g = cv.getContext('2d'); cv.width = SIZE.w; cv.height = SIZE.h; const font = (s, w = 500) => { g.font = `${w} ${s}px 'JetBrains Mono',ui-monospace,Menlo,monospace`; };
  const back = document.createElement('canvas'); back.width = SIZE.w; back.height = SIZE.h; let made = false;
  const L = 112, R = 656, X = (t) => mix(L, R, t / M.PERIOD), V = (v) => 72 - 52 * v, B = 214;
  function wave() {
    const b = back.getContext('2d'); made = true; b.clearRect(0, 0, SIZE.w, SIZE.h); b.strokeStyle = DIM; b.lineWidth = 1.5; b.setLineDash([5, 6]); b.beginPath(); b.moveTo(L, V(0)); b.lineTo(R, V(0)); b.stroke(); b.setLineDash([]); b.beginPath(); b.moveTo(L, B); b.lineTo(R, B); b.stroke();
    b.font = "500 21px 'JetBrains Mono',ui-monospace,Menlo,monospace"; b.fillStyle = '#BCC7E4'; b.textAlign = 'right'; b.textBaseline = 'middle'; b.fillText(`+${M.KILOVOLTS} kV`, L - 12, V(1)); b.fillText('0', L - 12, V(0)); b.fillText('light', L - 12, B - 26);
    b.lineJoin = 'round'; b.strokeStyle = PALE; b.lineWidth = 4; b.beginPath(); for (let i = 0; i <= 260; i++) { const t = i / 260 * M.PERIOD; if (i) b.lineTo(X(t), V(M.voltage(t))); else b.moveTo(X(t), V(M.voltage(t))); } b.stroke();
    // the light of all the streamers: every place that a tip has passed. The straightest are as long as the gap, the most bent 1.6 times that.
    const when = []; for (let j = 0; j < 7; j++) { const far = 1 + 0.1 * j; let q = M.LAUNCH; for (let k = 0; k < 60; k++) { q += M.GAP * far / 60 / M.tipSpeed(M.R_BALL + M.GAP * (k + 0.5) / 60); when.push(q); } }
    const all = (t) => when.reduce((s, q) => s + M.light(t - q, 0.05), 0) / when.length, pts = Array.from({ length: 200 }, (_, i) => all(i / 199 * M.PERIOD)), top = Math.max(...pts);
    b.fillStyle = BLUE; b.beginPath(); b.moveTo(X(0), B); pts.forEach((p, i) => b.lineTo(X(i / 199 * M.PERIOD), B - 62 * p / top)); b.lineTo(X(M.PERIOD), B); b.closePath(); b.fill();
  }
  function levels(eV) {
    const top = 23, E = (e) => mix(206, 12, e / top), wide = 92; g.textBaseline = 'middle';
    for (const [x, c, name, A] of [[106, BLUE, 'xenon', M.XE], [386, RED, 'neon', M.NE]]) {
      g.globalAlpha = 0.16; g.fillStyle = c; g.fillRect(x, 0, wide, E(A.free)); g.globalAlpha = 1; g.strokeStyle = c; g.lineWidth = 4;
      for (const [e, text, y] of [[A.free, 'comes off', -9], [A.lit, 'lights up', 14]]) { g.globalAlpha = eV >= e ? 1 : 0.6; g.beginPath(); g.moveTo(x, E(e)); g.lineTo(x + wide, E(e)); g.stroke(); font(21); g.fillStyle = '#D5DDF3'; g.textAlign = 'left'; g.fillText(text, x + wide + 10, Math.max(12, E(e) + y)); g.globalAlpha = 1; }
      g.beginPath(); g.moveTo(x, E(0)); g.lineTo(x + wide, E(0)); g.stroke(); font(21); g.fillStyle = c; g.textAlign = 'center'; g.fillText(name, x + wide / 2, E(0) - 18);
    }
    g.strokeStyle = g.fillStyle = GOLD; g.lineWidth = 3; g.setLineDash([9, 7]); g.beginPath(); g.moveTo(100, E(eV)); g.lineTo(660, E(eV)); g.stroke(); g.setLineDash([]); font(21); g.textAlign = 'right'; g.fillText(`${eV} eV`, 94, E(eV));
  }
  // ph: the moment in the cycle, or null while flashes are too quick to tell apart
  return (i, ph, eV) => { g.clearRect(0, 0, SIZE.w, SIZE.h); if (i > 2) { levels(eV); return; } if (!made) wave(); g.drawImage(back, 0, 0); if (ph !== null) { const x = X(clamp(ph, 0, M.PERIOD)); g.strokeStyle = g.fillStyle = GOLD; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 10); g.lineTo(x, B); g.stroke(); g.beginPath(); g.arc(x, V(M.voltage(ph)), 7, 0, 7); g.fill(); } };
}
