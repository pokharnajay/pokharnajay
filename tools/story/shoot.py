"""Takes a room's pictures: the empty room once, and then only the part of it he is in, frame by frame.
   <room>.py plate <out.png> <width> <samples> | frames <folder> <width> <samples> <from> <to> [step] | air <folder> <width> <samples> | look <folder> <width> <samples> <frame,frame,…>"""
import sys
from kit import *
from him import Him
WIDE, TALL, EYE, FAR = 4.46, 2.79, 1.62, 8.2      # the cut face of one floor, its slab included; the eye's height, and how far back it stands
def lens(): # the eye looks level and the picture is shifted, so every floor's cut face is the same rectangle and they stack
    c = camera((0, -FAR, EYE), (0, 0, EYE), FAR * 36 / WIDE, rise=(2.62 - TALL / 2 - EYE) / WIDE); c.data.clip_end = 60
def seen(P):
    """Where points of the room fall in the picture: 0 to 1 from the left, 0 to 1 from the top."""
    P = np.asarray(P); k = FAR / (FAR + P[:, 1]); return np.stack([.5 + P[:, 0] * k / WIDE, (2.62 - EYE - (P[:, 2] - EYE) * k) / TALL], 1)
def through(k, n): return min(1, max(0, (1.06 * (k + 1) / n - .495) / .494))     # picture k of the n of a leap: 0 while he is all in the room above, 1 once he is all in the one below
def air(room, him, move, exposure):
    """Him alone for the whole leap, lit by this room. The picture covers both floors, and the eye goes down with him, so what either room sees is the same man in the same place; pack.py blends the two. Noted with each: its corners, and where the middle of him is."""
    out, width, spp = sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); height = 2 * round(width * TALL / WIDE); os.makedirs(out, exist_ok=True); plan = json.load(open(os.environ['DAY'] + '/plan.json')); n, both = plan['flight']; plan = plan[him.room]; mine = {p.o for p in him.parts.values()}; r = S.render; c = S.camera
    for o in bpy.data.objects: o.visible_camera = o in mine
    for side, first, lift in ([('above', sum(plan['off']) - n, 0)] if 'off' in plan else []) + ([('below', both - n, TALL)] if 'down' in plan else []):
        for k in range(n):
            s = through(k, n)
            if s == (1 if side == 'above' else 0): continue
            eye = EYE - TALL * s * s * (3 - 2 * s) + lift; c.location.z = eye; c.data.shift_y = (2.62 - TALL + lift - eye) / WIDE; move(him.move(first + k), him); P = him.body(first + k); q = FAR / (FAR + P[:, 1])
            u, v = .5 + P[:, 0] * q / WIDE, (2.62 + lift - eye - (P[:, 2] - eye) * q) / TALL / 2; x0, x1 = (round(a * width / 2) * 2 for a in (u.min() - .012, u.max() + .012)); y0, y1 = (round(min(1, max(0, a)) * height / 2) * 2 for a in (v.min() - .012, v.max() + .012))
            r.use_border = r.use_crop_to_border = True; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = (x0 + .25) / width, (x1 + .25) / width, (height - y1 + .25) / height, (height - y0 + .25) / height if y0 else 1
            render(f'{out}/{side}-{k}.png', width, height, spp, clear=True, exposure=exposure); json.dump([x0, y0, x1, y1, round(float(u.mean() * width), 1), round(float(v.mean() * height), 1)], open(f'{out}/{side}-{k}.json', 'w'))
def corners(objs):
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); return np.array([tuple(o.matrix_world @ Vector(c)) for o in objs for c in o.evaluated_get(dg).bound_box]).reshape(-1, 3)
def shoot(room, move=lambda f, him: [], empty=lambda: [], exposure=0, margin=(.16, .12, .16, .10), at=None):
    """move(frame, him) sets the things he moves and gives back those that are not where the empty room has them; margin: left, top, right, bottom, for his shadow."""
    mode, out, width, spp = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); height = round(width * TALL / WIDE); lens(); r = S.render
    home = corners(empty()) if empty() else np.zeros((0, 3))
    if mode == 'plate':
        if PHONE: json.dump(seen(PHONE).round(5).ravel().tolist(), open(out.replace('.png', '-phone.json'), 'w'))
        return render(out, width, height, spp, clear=True, exposure=exposure)
    him = Him(at or room); him.room = at or room
    if mode == 'air': return air(room, him, move, exposure)
    plan = json.load(open(os.environ['DAY'] + '/plan.json')); n, both = plan['flight']; plan = plan[him.room]; gone = {*(range(sum(plan['off']) - n, sum(plan['off'])) if 'off' in plan else []), *(range(both) if 'down' in plan else [])}; os.makedirs(out, exist_ok=True); which = range(*(int(a) for a in sys.argv[5:8])) if mode == 'frames' else [int(a) for a in sys.argv[5].split(',')]; info = {}
    for i in which:
        f = him.move(i); moved = move(f, him); P = him.body(i)[::7]; P = P[(seen(P)[:, 1] < 1.02) & (seen(P)[:, 1] > -.02)]; Q = [P] + ([corners(moved), home] if moved else [])
        if not len(P): continue
        q = seen(np.concatenate(Q)); l, t, rr, b = margin; x0, y0 = q.min(0) - (l / WIDE, t / TALL); x1, y1 = q.max(0) + (rr / WIDE, b / TALL)
        x0, x1 = (math.floor(max(0, x0) * width / 2) * 2, math.ceil(min(1, x1) * width / 2) * 2); y0, y1 = (math.floor(max(0, y0) * height / 2) * 2, min(height, math.ceil(min(1, y1) * height / 2) * 2))
        if mode == 'frames': r.use_border = r.use_crop_to_border = True; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = ((v + .25) / n if v < n else 1 for v, n in ((x0, width), (x1, width), (height - y1, height), (height - y0, height))); info[i] = [x0, y0, x1, y1]
        if mode == 'frames' and os.path.exists(f'{out}/{i:03d}.png') and not os.environ.get('FRESH'): continue
        for p in him.parts.values(): p.o.visible_camera = not (mode == 'frames' and i in gone) # then only his shadow is left in the room
        render(f'{out}/{i:03d}.png', width, height, spp, clear=True, exposure=exposure)
    if mode == 'frames': json.dump(info, open(f'{out}/rects-{which.start}-{which.stop}.json', 'w'))
