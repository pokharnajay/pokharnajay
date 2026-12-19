"""Sculpts the controller's shell for the film: the same volume as components/site/home/devController.js
   (git history), twice as fine, with a real seam where the white grips meet the black centre. Run once; writes models/controller.npz. """
import os, numpy as np
F = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'models/controller.npz')
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def box(x, y, z, hx, hy, hz, r):
    q = [np.abs(v) - h + r for v, h in ((x, hx), (y, hy), (z, hz))]; return np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r
def taper(x, y, z, a, ra, b, rb):
    d = [b[i] - a[i] for i in range(3)]; t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / sum(v * v for v in d), 0, 1); return np.sqrt((x - a[0] - d[0] * t) ** 2 + (y - a[1] - d[1] * t) ** 2 + (z - a[2] - d[2] * t) ** 2) - (ra + (rb - ra) * t)
def sdf(x, y, z):
    ax = np.abs(x); d = smin(box(x, y - .172, z + .108, .37, .074, .13, .062), box(x, y - .158, z - .015, .25, .064, .11, .055), .05)
    d = smin(d, (np.sqrt(((ax - .325) / .155) ** 2 + ((y - .172) / .092) ** 2 + ((z + .082) / .155) ** 2) - 1) * .092, .05)
    d = smin(d, taper(ax, y, z, (.34, .165, -.06), .125, (.425, .115, .16), .094), .055); return smin(d, taper(ax, y, z, (.425, .115, .16), .094, (.47, .064, .355), .062), .03)
def seam(x, z):                              # positive inside the black part, zero on the line
    ax = np.abs(x); grip = np.where(z < .16, .34 + .085 * np.clip((z + .06) / .22, 0, 1), .425 + .045 * (z - .16) / .2); inner = np.where(z < .06, .262, np.minimum(grip - .034, .262 + (z - .06) * .9)); t = np.clip((ax - .15) / .12, 0, 1); return np.minimum(z - (-.05 + .065 * t * t * (3 - 2 * t)), inner - ax)
cell = .0058; lo = np.array([-.6, -.02, -.3]); n = np.ceil((np.array([.6, .3, .45]) - lo) / cell).astype(int) + 1
g = [lo[i] + np.arange(n[i]) * cell for i in range(3)]; V = sdf(*np.meshgrid(*g, indexing='ij'))
total = np.zeros((*(n - 1), 3)); count = np.zeros(n - 1)      # surface nets: one point per cell the surface crosses
cut = lambda a, i, j, k: a[i:n[0] - 1 + i, j:n[1] - 1 + j, k:n[2] - 1 + k]
for axis in range(3):
    for u in (0, 1):
        for v in (0, 1):
            c = [u, v]; c.insert(axis, 0); e = list(c); e[axis] = 1; a, b = cut(V, *c), cut(V, *e); hit = (a < 0) != (b < 0); t = np.where(hit, a / np.where(hit, a - b, 1), 0)
            for i in range(3): total[..., i] += hit * (t if i == axis else c[i])
            count += hit
live = count > 0; ids = -np.ones(n - 1, int); ids[live] = np.arange(live.sum()); P = lo + (np.argwhere(live) + total[live] / count[live][:, None]) * cell; faces = []
for axis in range(3):
    u, v = (axis + 1) % 3, (axis + 2) % 3; a = V < 0; s = [slice(1, -1)] * 3; t = list(s); t[axis] = slice(2, None); flip = a[tuple(s)] != a[tuple(t)]; at = np.argwhere(flip) + 1; inside = a[tuple(at.T)]
    def near(du, dv): q = at.copy(); q[:, u] -= du; q[:, v] -= dv; return ids[tuple(q.T)]
    q = np.stack([near(1, 1), near(0, 1), near(0, 0), near(1, 0)], 1); q[~inside] = q[~inside][:, ::-1]; faces.append(q[(q >= 0).all(1)])
faces = np.concatenate(faces); e = .003
N = np.stack([sdf(P[:, 0] + e * (i == 0), P[:, 1] + e * (i == 1), P[:, 2] + e * (i == 2)) - sdf(P[:, 0] - e * (i == 0), P[:, 1] - e * (i == 1), P[:, 2] - e * (i == 2)) for i in range(3)], 1); N /= np.linalg.norm(N, axis=1)[:, None]
P -= N * sdf(*P.T)[:, None]; line = seam(P[:, 0], P[:, 2]); P -= N * (.0046 * np.exp(-(line / .0052) ** 2))[:, None]   # onto the surface, then the groove
# stand it where the old shell stood: same size, same turn
z = dict(np.load(F)); old = z.get('old', z['v75']); mid = old.mean(0); w, vec = np.linalg.eigh(np.cov((old - mid)[:, :2].T)); ex = vec[:, 1] * np.sign(vec[0, 1]); ey = np.array([-ex[1], ex[0]]); flat = np.stack([(old[:, :2]) @ ex, old[:, :2] @ ey, old[:, 2]], 1)
new = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1); k = np.ptp(flat[:, 0]) / np.ptp(new[:, 0]); new *= k; new += (flat.min(0) + flat.max(0)) / 2 - (new.min(0) + new.max(0)) / 2; print('fit', np.round(np.ptp(flat, axis=0), 4), np.round(np.ptp(new, axis=0), 4), 'points', len(P), 'turn', round(float(np.degrees(np.arctan2(ex[1], ex[0]))), 2))
z.update(old=old, v75=(np.stack([new[:, 0] * ex[0] + new[:, 1] * ey[0], new[:, 0] * ex[1] + new[:, 1] * ey[1], new[:, 2]], 1)).astype(np.float32), f75=faces.astype(np.int32), s75=line.astype(np.float32), turn=np.arctan2(ex[1], ex[0])); np.savez_compressed(F, **z)
