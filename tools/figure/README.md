# The figure

Builds `public/figure.bin`, the 3D character on the homepage.

1. In an empty folder outside the repo: a Python venv with `bpy` and `numpy`, and Blender Studio's human base meshes (v1.4.1, CC0) unpacked to `base/`.
2. Copy these scripts in, `mkdir out`, then run in order: `a_base.py`, `b_hoodie.py`, `b_jeans.py`, `c_head.py`, `c_worn.py`, `e_export.py`.
3. Copy `out/jay.bin` to `public/figure.bin`. If his proportions changed, update `components/site/home/devRig.js` to match.

`look_all.py` renders him fully dressed, to check before exporting.
