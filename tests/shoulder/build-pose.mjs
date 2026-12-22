// Works out how the shoulder blade is turned to keep off the ribs, and how far the ball slides down in its socket, at
// each lift and turn (model.js, fitPlane), and stores it in shoulder/data/pose.json, so that the page need not work it
// out while it starts. Run after changing the bones, how the collarbone and the blade move, or CLEAR.
//   node tests/shoulder/build-pose.mjs        (about two minutes: one process for each plane)
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { model } from './load.mjs';
const only = process.argv[2];
if (only !== undefined) process.stdout.write(JSON.stringify(model.makeTable([+only])));
else {
  const parts = await Promise.all(model.PLANES.map((pl) => new Promise((yes, no) => execFile(process.execPath, [import.meta.filename, String(pl)], { maxBuffer: 1e8 }, (e, out) => (e ? no(e) : yes(JSON.parse(out)))))));
  const t = { ...parts[0], planes: Object.assign({}, ...parts.map((p) => p.planes)) };
  fs.writeFileSync(path.join(import.meta.dirname, '../../shoulder/data/pose.json'), JSON.stringify(t) + '\n');
  for (const [pl, rows] of Object.entries(t.planes)) console.log(pl, rows.filter((_, i) => i % 3 === 0).map((r, i) => `${i * 15}: ir ${r.ir} glide ${r.glide.join('/')} ribs ${r.ribs}`).join('\n   '));
}
