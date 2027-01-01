# Bottle on a plane data

- `<up|down>-<straw|wide>-<half|full>-<stand|lie>.bin`: what happens in the bottle after the button is pressed, for each choice on the page.
  `up` is sealed on the ground and opened in the air, `down` is the other way round. `js/bottle/play.js` reads them.
- `lid.bin`: the lid's parts as triangles, each part's far half. `js/bottle/parts.js` reads it.

All are deflated. A case holds, after a short head in JSON: the water's surface in every frame (how far each 4 mm cube is from the water, in
24 steps, stored as the change from the frame before), the places of the marked dots of air, the air and the drops that left (when, where and how
fast), and 16 numbers against time (pressure, room for air, the lid's angle, the straw's water and so on).

The cases are worked out by `tests/bottle/flow.mjs` and `tests/bottle/air.mjs` with the sizes in `js/bottle/model.js`. Work them out again after
changing any of these three. It takes a half to three minutes a case. Run up to one for each core:

```sh
END=1.8 node tests/bottle/bake.mjs up-straw-half-stand      # the longest spray
node tests/bottle/bake.mjs up-straw-full-stand down-straw-half-stand      # and so on; all others end after 1.2 s
node tests/bottle/model.mjs --table
```

The lid is drawn from formulas in `tests/bottle/bake/lid.py`, after the drawings of US patent 11,136,170 B2:

```sh
python3 -m venv v && v/bin/pip install numpy scipy scikit-image fast-simplification
v/bin/python tests/bottle/bake/lid.py check      # no part enters another
v/bin/python tests/bottle/bake/lid.py bottle/data/lid.bin
node tests/stamp.mjs bottle
```
