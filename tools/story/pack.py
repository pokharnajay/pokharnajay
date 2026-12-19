"""Turns the renders into what the page loads: a picture per room, and one file per reel of the pieces he is in.
   OUT=<render.sh output> DAY=<story.mjs output> PICS=<screen pictures> python3 pack.py <public/story/v1> <plan.json> [room …]
   Only the rooms named are packed again; the rest of the plan is kept."""
import sys, os, io, json, glob
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
OUT, DAY, PICS = (os.environ[k] for k in ('OUT', 'DAY', 'PICS')); to, plan_at = sys.argv[1], sys.argv[2]; rooms = sys.argv[3:] or ['wake', 'work', 'cafe', 'dinner', 'sleep']
os.makedirs(to + '/still', exist_ok=True); plan = json.load(open(plan_at)) if os.path.exists(plan_at) else {}; runs = json.load(open(DAY + '/plan.json'))
FEATHER = 22
def feather(a, rect, size):
    """The piece fades out at its edges, except where those are the room's own."""
    h, w = a.shape[:2]; x = np.ones(w); y = np.ones(h); ramp = (np.arange(FEATHER) + .5) / FEATHER; ramp = ramp * ramp * (3 - 2 * ramp)
    if rect[0] > 0: x[:FEATHER] = ramp
    if rect[2] < size[0]: x[-FEATHER:] = ramp[::-1]
    if rect[1] > 0: y[:FEATHER] = ramp
    if rect[3] < size[1]: y[-FEATHER:] = ramp[::-1]
    a[..., 3] = (a[..., 3] * np.minimum.outer(y, x)).round().astype('u1'); return a
def soft(v, r): # a running mean along an edge
    k = np.ones(2 * r + 1) / (2 * r + 1); return np.stack([np.convolve(np.pad(v[:, c], r, 'edge'), k, 'valid') for c in range(3)], 1)
def match(a, rect, room):
    """He takes a little light out of the whole room, which the empty picture does not know. The piece is brought to the room's light at its edges, and by less the further in."""
    x0, y0, x1, y1 = rect; H, W = room.shape[:2]; base = room[y0:y1, x0:x1]; d = base[..., :3].astype('f4') - a[..., :3]; ok = ((base[..., 3] > 250) & (a[..., 3] > 250))[..., None].astype('f4'); n = 16; h, w = a.shape[:2]; y, x = np.arange(h)[:, None, None], np.arange(w)[None, :, None]; total, weight = 0, 0
    mean = lambda band, o, axis: soft((band * o).sum(axis) / np.maximum(o.sum(axis), 1), 40)
    for on, field, far in ((x0 > 0, lambda: mean(d[:, :n], ok[:, :n], 1)[:, None], x + 1), (x1 < W, lambda: mean(d[:, -n:], ok[:, -n:], 1)[:, None], w - x), (y0 > 0, lambda: mean(d[:n], ok[:n], 0)[None], y + 1), (y1 < H, lambda: mean(d[-n:], ok[-n:], 0)[None], h - y)):
        if on: k = 1 / far.astype('f4') ** 2; total = total + np.clip(field(), -14, 14) * k; weight = weight + k
    if np.ndim(weight): a[..., :3] = np.clip(a[..., :3] + total / weight + .5, 0, 255).astype('u1')
    return a
HOUSE, (FLIGHT, SEEN), REACH = ['wake', 'work', 'cafe', 'dinner', 'sleep'], runs['flight'], 230
def through(k): return min(1, max(0, (1.06 * (k + 1) / FLIGHT - .495) / .494))     # as in shoot.py
def layer(size, a, at): p = Image.new('RGBA', size); p.paste(Image.fromarray(a), tuple(at[:2])); return p
def falls(above, below, k):
    """Him in the air, picture k of the leap, over the shadows he throws into both rooms. He was taken in the light of each; down his body the one turns into the other, higher up him the further he is through. Last comes how far across he is."""
    s = through(k); files = {above: folder(above).get(sum(runs[above]['off']) - FLIGHT + k), below: folder(below).get(k - FLIGHT + SEEN)}; rooms_ = {n: np.array(Image.open(f'{OUT}/{n}.png').convert('RGBA')) for n in (above, below)}; H, W = rooms_[above].shape[:2]; full = Image.new('RGBA', (W, 2 * H))
    takes = [f'{OUT}/air-{n}/{side}-{k}' for n, side, on in ((above, 'above', s < 1), (below, 'below', s > 0)) if on]; *box, middle, _ = json.load(open(takes[0] + '.json')); l, t = box[:2]
    for n, down in ((above, 0), (below, H)):
        if files[n]: a, at, _ = place(*files[n], rooms_[n]); full.alpha_composite(layer((W, H), a, at), (0, down)); box = [f(u, v) for f, u, v in zip((min, min, max, max), box, (at[0], at[1] + down, at[2], at[3] + down))]
    him = [np.array(Image.open(f + '.png').convert('RGBA')).astype('f4') for f in takes]; h, w = (min(a.shape[q] for a in him) for q in (0, 1)); s = s * s * (3 - 2 * s); m = np.clip((np.arange(t, t + h) - H + 2 * REACH * s) / (2 * REACH), 0, 1); m = (m * m * (3 - 2 * m))[:, None, None]; one, two = him[0][:h, :w], him[-1][:h, :w]
    full.alpha_composite(layer(full.size, (one * (1 - m) + two * m + .5).clip(0, 255).astype('u1'), (l, t))); return full.crop(box), [int(v) for v in box], round(middle)
def place(file, rect, room):
    """Where the piece really sits: the renderer may round its border by a pixel either way."""
    a = np.array(Image.open(file).convert('RGBA')); h, w = a.shape[:2]; H, W = room.shape[:2]; a = shut(a, rect[0] <= 0, rect[1] <= 0, rect[2] >= W, rect[3] >= H); best = None; edge = np.zeros((h, w), bool); edge[:20] = edge[-20:] = True; edge[:, :20] = edge[:, -20:] = True; g = a[..., :3].astype('f4').sum(2)
    for dx in (0, 1, -1):
        for dy in (0, 1, -1):
            x, y = rect[0] + dx, rect[1] + dy
            if x < 0 or y < 0 or x + w > W or y + h > H: continue
            e = np.abs(room[y:y + h, x:x + w, :3].astype('f4').sum(2) - g)[edge].mean()
            if best is None or e < best[0] * .97: best = (e, dx, dy)
    if not best: raise SystemExit(f'{file} does not fit {rect}')
    x, y = rect[0] + best[1], rect[1] + best[2]; at = [x, y, x + w, y + h]; return feather(match(a, at, room), at, (W, H)), at, best[1:]
def webp(im, q):
    b = io.BytesIO(); im.save(b, 'WEBP', quality=q, alpha_quality=90, method=5); return b.getvalue()
def rects(folder):
    r = {}
    for f in sorted(glob.glob(folder + '/rects-*.json'), key=os.path.getmtime): # the latest take counts
        r.update({int(k): v for k, v in json.load(open(f)).items()})
    return r
SMALL = 2 / 3        # and once more at this size, for phones
def less(im): return im.resize((round(im.width * SMALL), round(im.height * SMALL)), Image.LANCZOS)
def shut(a, l=True, t=True, r=True, b=True): # the outermost pixels came out half clear
    if t: a[:2] = a[2]
    if b: a[-2:] = a[-3]
    if l: a[:, :2] = a[:, 2:3]
    if r: a[:, -2:] = a[:, -3:-2]
    return a
def plate(name, file, q=86):
    im = Image.fromarray(shut(np.array(Image.open(file).convert('RGBA')))); im = im if im.getextrema()[3][0] < 255 else im.convert('RGB')
    open(f'{to}/{name}.webp', 'wb').write(webp(im, q)); open(f'{to}/{name}-s.webp', 'wb').write(webp(less(im), q - 4)); return im.convert('RGBA')
def reel(name, files, room, q=82):
    """plan[name]: from = number of the first frame; frames = [left, top, right, bottom, bytes, bytes when small] one after the other, then how far across he is in the air; 0 where he is out of the room"""
    n = HOUSE.index(name) if name in HOUSE else -1; last = sum(runs[name]['off']) - FLIGHT if 0 <= n < 4 else 1e9
    def one(i):
        if i >= last: im, rect, middle = falls(name, HOUSE[n + 1], i - last); return i, rect, webp(im, q), webp(less(im), q - 6), middle # the whole leap belongs to the room he leaves
        if i not in files or n > 0 and i < SEEN: return i, 0, b'', b'', None
        a, rect, off = place(*files[i], room); im = Image.fromarray(a); moved.append(off != (0, 0)); return i, rect, webp(im, q), webp(less(im), q - 6), None
    index, big, small, moved = [], [], [], []
    with ThreadPoolExecutor(5) as pool:
        for i, rect, a, b, middle in pool.map(one, range(min(files) if n < 1 else 0, (last + FLIGHT if n >= 0 and n < 4 else max(files) + 1))): index.append([*rect, len(a), len(b), *([middle] if middle else [])] if rect else 0); big.append(a); small.append(b)
    for end, parts in (('', big), ('-s', small)): open(f'{to}/{name}{end}.bin', 'wb').write(b''.join(parts))
    plan[name] = {**plan.get(name, {}), 'from': min(files) if n < 1 else 0, 'frames': index}; print(name, len(files), 'frames', sum(moved), 'nudged', *(round(sum(map(len, p)) / 1e6, 2) for p in (big, small)), 'MB', flush=True)
def folder(name): return {i: (f'{OUT}/{name}/{i:03d}.png', r) for i, r in rects(f'{OUT}/{name}').items() if os.path.exists(f'{OUT}/{name}/{i:03d}.png')}
def still(room, base, file, rect, behind=None):
    im = base.copy(); a, rect, _ = place(file, rect, np.array(base)); p = Image.fromarray(a); full = Image.new('RGBA', im.size); full.paste(p, rect[:2]); im.alpha_composite(full)
    if behind: im = Image.alpha_composite(behind, im)
    im.convert('RGB').resize((1280, round(1280 * im.height / im.width)), Image.LANCZOS).save(f'{to}/still/{room}.webp', quality=84, method=6)
def screens(size, at): # his screens, for where nothing runs behind them
    back = Image.new('RGBA', size, (6, 9, 8, 255))
    for key, pic in (('agent', 'agent.png'), ('scenario', 'scenario.png'), ('laptop', 'calls.png')):
        p = Image.open(f'{PICS}/{pic}').convert('RGBA'); q = np.array(at[key]).reshape(4, 2) * size; l, t = q.min(0); r, b = q.max(0); l, t = int(l) - 1, int(t) - 1; w, h = int(r - l) + 3, int(b - t) + 3; back.paste(p.resize((w, h), Image.LANCZOS), (l, t))
    return back
def ring(room): # only the clock: what differs between its two tilts
    got = [(f'{OUT}/ring-{c}/000.png', rects(f'{OUT}/ring-{c}')[0]) for c in 'ab']; l, t = got[0][1][:2]; a, b = (np.array(Image.open(f).convert('RGB')).astype(int) for f, _ in got); h, w = (min(a.shape[k], b.shape[k]) for k in (0, 1))
    d = np.abs(a[:h, :w] - b[:h, :w]).sum(2) > 90; y, x = np.nonzero(d); x0, x1 = np.percentile(x, (2, 98)).astype(int) + (-26, 26); y0, y1 = np.percentile(y, (2, 98)).astype(int) + (-26, 26); x0, y0 = max(0, x0), max(0, y0); files = {}
    for k, (f, r) in enumerate(got): im = Image.open(f).crop((x0, y0, x1, y1)); im.save(f'{OUT}/clock-{k}.png'); files[k] = (f'{OUT}/clock-{k}.png', [int(v) for v in (r[0] + x0, r[1] + y0, r[0] + x1, r[1] + y1)])
    print('clock', files[0][1]); reel('ring', files, room)
RESTS = dict(wake='sleep', work='typing', cafe='idle', dinner='chew', sleep='sleep'); plan['flight'] = runs['flight']
for room in rooms:
    base = plate(room, f'{OUT}/{room}.png'); size = base.size; plan['width'], plan['height'] = size; plan.setdefault('phones', {})[room] = json.load(open(f'{OUT}/{room}-phone.json')); files = folder(room); behind = None
    plan[room] = {'runs': {k: v for k, v in runs[room].items() if k != 'frames'}}; reel(room, files, np.array(base))
    if room == 'work': plan['screens'] = json.load(open(f'{OUT}/work-screens.json')); behind = screens(size, plan['screens'])
    if room == 'wake':
        px = np.array(base.convert('RGB'))[-30:-8]; plan['roof'] = ['rgb(%d, %d, %d)' % tuple(px[:, a:b].mean((0, 1)).round().astype(int)) for a, b in ((20, 80), (-80, -20))]
        reel('dawn', folder('dawn'), np.array(plate('dawn', f'{OUT}/dawn.png'))); ring(np.array(base))
    if room == 'sleep': reel('dark', folder('dark'), np.array(plate('dark', f'{OUT}/dark.png')))
    if (rest := runs[room][RESTS[room]][0]) in files: still(room, base, *files[rest], behind)
json.dump(plan, open(plan_at, 'w'), separators=(',', ':')); print('plan', os.path.getsize(plan_at) // 1024, 'KB')
