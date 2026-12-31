# Pieces Spark draws from models or instanced copies that couldn't be read out: the storm lanterns
# along the walkway, the crashed cargo plane, and the tall jungle around the gorge. Approximations.
import json, math, random
from parse import euler_unity_to_quat, qmul, qrot
from build_level import quat_to_euler_xyz
random.seed(7)
out = []
def lantern(i, x, y, z):
    out.append({"id": f"storm-lantern-{i}-post", "shape": "cylinder", "pos": [x, y + 1.1, z], "size": [0.06, 2.2], "texture": "bark", "tint": 0x4a3a2c, "body": "static", "tags": ["nograft"]})
    out.append({"id": f"storm-lantern-{i}-cap", "shape": "box", "pos": [x, y + 2.55, z], "size": [0.42, 0.08, 0.42], "texture": "brass", "tint": 0xb88f47, "body": "none"})
    out.append({"id": f"storm-lantern-{i}-bulb", "shape": "box", "pos": [x, y + 2.3, z], "size": [0.28, 0.38, 0.28], "texture": "glow", "tint": 0xebb85c, "body": "none"})
    for k, (dx, dz) in enumerate([(-0.16, -0.16), (0.16, -0.16), (-0.16, 0.16), (0.16, 0.16)]):
        out.append({"id": f"storm-lantern-{i}-rib{k}", "shape": "box", "pos": [x + dx, y + 2.3, z + dz], "size": [0.03, 0.44, 0.03], "texture": "brass", "tint": 0x383633, "body": "none"})
    out.append({"id": f"storm-lantern-{i}-base", "shape": "box", "pos": [x, y + 2.08, z], "size": [0.34, 0.05, 0.34], "texture": "brass", "tint": 0x383633, "body": "none"})
spots = [(-0.55, -6), (2.55, -8), (-0.55, -12.5), (2.55, -16), (-0.55, -32), (2.55, -35.5), (-0.55, -39.5), (2.55, -42.5)]
for i, (x, z) in enumerate(spots): lantern(i, x, 12.0, z)
# crashed cargo plane at Spark's transform: a scorched fuselage, a broken wing and a tail
pq = euler_unity_to_quat(342, 64, 26)
def place(local, size, shape, tint, tex, name, rot=(0, 0, 0)):
    wt = qrot(pq, local); t = [2.1 + 1 + wt[0], 11.45 + wt[1], -(-2.6 + wt[2])]
    lq = qmul(pq, euler_unity_to_quat(*rot)); q3 = [-lq[0], -lq[1], lq[2], lq[3]]
    out.append({"id": name, "shape": shape, "pos": [round(v, 3) for v in t], "size": size, "rot": [round(v, 4) for v in quat_to_euler_xyz(q3)], "tint": tint, "texture": tex, "body": "static", "tags": ["nograft"], "name": "Plane wreck"})
place([0, 0.9, 0], [1.05, 6.5], "cylinder", 0x57473d, "brass", "wreck-fuselage", rot=(90, 0, 0))
place([0, 0.9, -3.6], [0.9, 0.9, 1.4], "sphere", 0x3a3631, "brass", "wreck-nose")
place([3.4, 0.6, 0.4], [5.0, 0.16, 1.7], "box", 0x70786e, "brass", "wreck-wing-r", rot=(0, 0, 8))
place([-2.6, 0.35, 0.6], [3.2, 0.16, 1.5], "box", 0x70786e, "brass", "wreck-wing-l", rot=(0, 12, -14))
place([0, 1.7, 3.4], [0.16, 1.6, 1.2], "box", 0x57473d, "brass", "wreck-tail", rot=(0, 0, 0))
# tall jungle around the gorge: trunks with leaf crowns, kept clear of the walkways and routes
k = 0
for i in range(46):
    for _ in range(40):
        x = random.uniform(-38, 40); z = random.uniform(-80, 30)
        if -16 < x < 10 and -56 < z < 12: continue
        break
    r = random.uniform(0.7, 1.7); h = random.uniform(38, 60)
    out.append({"id": f"jungle-trunk-{k}", "shape": "cylinder", "pos": [round(x, 2), h / 2 - 8, round(z, 2)], "size": [round(r, 2), round(h, 1)], "texture": "bark", "tint": 0xb8a890, "body": "static", "tags": ["nograft"], "name": "Giant trunk"})
    for c in range(3):
        cx = x + random.uniform(-3, 3); cz = z + random.uniform(-3, 3); cy = h - 8 - random.uniform(0, 10)
        sx = random.uniform(5, 10)
        out.append({"id": f"jungle-crown-{k}-{c}", "shape": "sphere", "pos": [round(cx, 2), round(cy, 2), round(cz, 2)], "size": [round(sx, 2), round(sx * 0.45, 2), round(sx * 0.9, 2)], "texture": "leaves", "tint": 0x6f8f5a, "body": "none"})
    k += 1
json.dump(out, open('opening.extra.json', 'w'))
print(len(out))
