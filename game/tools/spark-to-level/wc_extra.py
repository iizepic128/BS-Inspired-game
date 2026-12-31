# Pieces Spark draws as instanced copies whose transforms live in GPU buffers we can't read:
# the houses, lamp posts and tall jungle. Placed by hand to match the Spark view. Approximations.
import json, math, random
random.seed(11)
o = json.load(open('wetcrown.json'))
def tmpl(name):
    xs = [x for x in o if x['name'] == name and x['three']['t'][1] < -60]
    return xs[0]
HOUSE = []
for n in ['Room', 'Roof L', 'Roof R', 'Door', 'Window L', 'Window R', 'Moss Ridge']:
    x = tmpl(n); t = x['three']['t']
    HOUSE.append((n, [t[0], t[1] + 80, t[2]], x))
out = []
def rot(dx, dz, yaw):
    c, s = math.cos(yaw), math.sin(yaw)
    return dx * c + dz * s, -dx * s + dz * c
def house(i, x, y, z, facing):
    yaw = math.atan2(-facing[0], -facing[1])
    for n, (dx, dy, dz), src in HOUSE:
        ox, oz = rot(dx, dz, yaw)
        p = {"id": f"wc-house-{i}-{n.lower().replace(' ', '-')}", "shape": "box", "pos": [round(x + ox, 3), round(y + dy, 3), round(z + oz, 3)],
             "size": src['s'] if False else None, "body": "none", "name": "House"}
        out.append(p)
    return yaw
# filled in below from the parsed template pieces in the built level (sizes, tints, textures)
spots = [  # x, y(floor), z, facing (x,z)
    (-9.6, 12.0, 22.6, (0, 1)), (-4.6, 12.0, 22.6, (0, 1)), (4.6, 12.0, 22.6, (0, 1)), (9.6, 12.0, 22.6, (0, 1)),
    (16.9, 18.0, -16.9, (-1, 1)), (-16.9, 18.0, -16.9, (1, 1)), (-16.9, 18.0, 16.9, (1, -1)), (16.9, 18.0, 16.9, (-1, -1)),
    (-27.0, 4.0, -9.4, (1, 0)), (-27.0, 4.0, -4.6, (1, 0)), (-27.0, 4.0, 4.6, (1, 0)), (-27.0, 4.0, 9.4, (1, 0)),
    (27.2, 12.0, -3.4, (-1, 0)),
]
lamps = [(s * 1.75, 12.0, z) for z in (14, 20, 26, 32) for s in (-1, 1)] + [(-11, 12.0, 28.6), (-3, 12.0, 28.6), (3, 12.0, 28.6), (11, 12.0, 28.6)]
lamps += [(round(9.9 * math.cos(a), 2), 12.0, round(9.9 * math.sin(a), 2)) for a in [math.radians(22.5 + 45 * k) for k in range(8)]]
lamps += [(12.2, 18.0, 12.2), (-12.2, 18.0, 12.2), (-12.2, 18.0, -12.2), (11.4, 18.0, -11.4 + 2.4)]
lamps += [(-20.0, 4.0, -11.2), (-20.0, 4.0, 11.2), (-19.8, 4.0, -2.8)]
json.dump({"spots": spots, "lamps": lamps}, open('wc_extra.json', 'w'))
print(len(spots), 'houses', len(lamps), 'lamps')
