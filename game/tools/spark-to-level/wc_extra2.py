import json, math, random, re
random.seed(11)
src = open('/mnt/project-files/calyx/repo/game/src/levels/wet-crown.js').read()
lvl = json.loads(src[src.index('{'):src.rindex('}') + 1])
P = {p['id']: p for p in lvl['pieces']}
sp = json.load(open('wc_extra.json'))
T = [P[k] for k in ['room-2', 'roof-l-2', 'roof-r-2', 'door-2', 'window-l-2', 'window-r-2', 'moss-ridge-2']]
out = []
def rot(dx, dz, yaw):
    c, s = math.cos(yaw), math.sin(yaw)
    return dx * c + dz * s, -dx * s + dz * c
for i, (x, y, z, f) in enumerate(sp['spots']):
    yaw = math.atan2(-f[0], -f[1])
    for t in T:
        dx, dy, dz = t['pos'][0], t['pos'][1] + 80, t['pos'][2]
        ox, oz = rot(dx, dz, yaw)
        r = t.get('rot', [0, 0, 0])
        q = dict(shape=t['shape'], pos=[round(x + ox, 3), round(y + dy, 3), round(z + oz, 3)], size=t['size'], rot=[r[0], round(r[1] + yaw, 4), r[2]],
                 tint=t.get('tint'), texture=t.get('texture'), id=f"wc-house-{i}-{t['id'][:-2]}", body="none", name="House")
        if t['id'] == 'room-2': q.update(body="static", tags=["nograft"])
        out.append(q)
def lantern(i, x, y, z):
    out.append({"id": f"wc-lamp-{i}-post", "shape": "cylinder", "pos": [x, y + 1.1, z], "size": [0.06, 2.2], "texture": "bark", "tint": 0x4a3a2c, "body": "static", "tags": ["nograft"]})
    out.append({"id": f"wc-lamp-{i}-cap", "shape": "box", "pos": [x, y + 2.55, z], "size": [0.42, 0.08, 0.42], "texture": "brass", "tint": 0xb88f47, "body": "none"})
    out.append({"id": f"wc-lamp-{i}-bulb", "shape": "box", "pos": [x, y + 2.3, z], "size": [0.28, 0.38, 0.28], "texture": "glow", "tint": 0xebb85c, "body": "none"})
    for k, (dx, dz) in enumerate([(-0.16, -0.16), (0.16, -0.16), (-0.16, 0.16), (0.16, 0.16)]):
        out.append({"id": f"wc-lamp-{i}-rib{k}", "shape": "box", "pos": [x + dx, y + 2.3, z + dz], "size": [0.03, 0.44, 0.03], "texture": "brass", "tint": 0x383633, "body": "none"})
    out.append({"id": f"wc-lamp-{i}-base", "shape": "box", "pos": [x, y + 2.08, z], "size": [0.34, 0.05, 0.34], "texture": "brass", "tint": 0x383633, "body": "none"})
for i, (x, y, z) in enumerate(sp['lamps']): lantern(i, x, y, z)
for k in range(17):
    for _ in range(50):
        a = random.uniform(0, 2 * math.pi); rr = random.uniform(34, 58)
        x, z = rr * math.cos(a), rr * math.sin(a)
        if not (abs(x) < 6 and z > 0): break
    r = random.uniform(0.9, 1.8); h = random.uniform(40, 62)
    out.append({"id": f"wc-jungle-trunk-{k}", "shape": "cylinder", "pos": [round(x, 2), h / 2 - 15, round(z, 2)], "size": [round(r, 2), round(h, 1)], "texture": "bark", "tint": 0xb8a890, "body": "none", "name": "Giant trunk"})
    for c in range(3):
        cx = x + random.uniform(-3, 3); cz = z + random.uniform(-3, 3); cy = h - 15 - random.uniform(0, 9); s = random.uniform(6, 11)
        out.append({"id": f"wc-jungle-crown-{k}-{c}", "shape": "sphere", "pos": [round(cx, 2), round(cy, 2), round(cz, 2)], "size": [round(s, 2), round(s * 0.45, 2), round(s * 0.9, 2)], "texture": "leaves", "tint": 0x6f8f5a, "body": "none"})
# overlap check of house rooms against static gameplay pieces
for q in out:
    if q['id'].endswith('-room'):
        x, y, z = q['pos']
        hit = [p['id'] for p in lvl['pieces'] if p.get('body') == 'static' and not p['id'].startswith(('plaza', 'station', 'midway', 'canopy-terrace', 'lower-ward-dock', 'graft-garden', 'wc-house')) and abs(p['pos'][0] - x) < 2.2 and abs(p['pos'][2] - z) < 2.2 and abs(p['pos'][1] - y) < 2.5]
        if hit: print(q['id'], hit)
json.dump(out, open('wc_extra_pieces.json', 'w'))
print(len(out), 'pieces')
