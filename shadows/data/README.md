# Colored shadows data

- `body.bin`: the person who stands at the wall: skin, shirt, trousers and hair as triangles, the bones that move them, and the shape of the
  hand. `js/shadows/body.js` reads it.

It is made by `tests/shadows/bake/body.py` from the base mesh, the average adult shape, the skeleton and the skin weights of
[MakeHuman](https://static.makehumancommunity.org/) (released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)),
as packed in the Python package `anny` 0.6.2. The hair is computed and the clothes are made from the body's own surface.

```sh
python3 -m venv v && v/bin/pip install numpy scipy scikit-image fast-simplification pillow
pip download anny==0.6.2 --no-deps      # a zip; unpack it somewhere outside the repository
v/bin/python tests/shadows/bake/body.py <unpacked>/anny/data/mpfb2 shadows/data/body.bin
node tests/stamp.mjs shadows
```
