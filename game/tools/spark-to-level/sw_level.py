# Strangler Ward, rebuilt from Spark's StranglerWardDirector.lua and the Spark districts' conventions.
# Ivy chose not to read this scene from Spark, so the layout is designed here around the director's
# routes: prune the market stair curtain and the archive's root seal; the crew causeway (a crew pass
# from the Wet Crown, or the guard drawn off by the signal mirror); or drain the cistern walk with
# Divert. Optional: free the weaver, clear the signal mirror, cut the survey bridge.
import json, math, random, re
random.seed(17)
P = math.pi
PLANK, BARK, VINE = 14404792, 16773339, 4355384
src = open('/mnt/project-files/calyx/repo/game/src/levels/wet-crown.js').read()
wc = json.loads(src[src.index('{'):src.rindex('}') + 1])
T = {p['id']: p for p in wc['pieces']}
HOUSE = [T[k] for k in ['room-2', 'roof-l-2', 'roof-r-2', 'door-2', 'window-l-2', 'window-r-2', 'moss-ridge-2']]
pieces = []
def add(**p):
    p.setdefault('body', 'static'); p.setdefault('rot', [0, 0, 0]); pieces.append(p); return p
def deck(id, pos, size, name=None, tex='planks', tint=PLANK, tags=('deck', 'nograft')):
    return add(id=id, shape='box', pos=pos, size=size, texture=tex, tint=tint, tags=list(tags), **({'name': name} if name else {}))
def trunk_under(id, x, z, top=11.5, r=0.6):
    add(id=id, shape='cylinder', pos=[x, round((top - 14) / 2, 3), z], size=[r, top + 14], texture='bark', tint=BARK, body='none')
def house(i, x, y, z, f):
    yaw = math.atan2(-f[0], -f[1]); c, s = math.cos(yaw), math.sin(yaw)
    for t in HOUSE:
        dx, dy, dz = t['pos'][0], t['pos'][1] + 80, t['pos'][2]
        ox, oz = dx * c + dz * s, -dx * s + dz * c
        r = t.get('rot', [0, 0, 0])
        add(id=f"sw-house-{i}-{t['id'][:-2]}", shape=t['shape'], pos=[round(x + ox, 3), round(y + dy, 3), round(z + oz, 3)], size=t['size'],
            rot=[r[0], round(r[1] + yaw, 4), r[2]], tint=t.get('tint'), texture=t.get('texture'), name='House',
            body='static' if t['id'] == 'room-2' else 'none', **({'tags': ['nograft']} if t['id'] == 'room-2' else {}))
def lantern(i, x, y, z):
    add(id=f"sw-lamp-{i}-post", shape='cylinder', pos=[x, y + 1.1, z], size=[0.06, 2.2], texture='bark', tint=0x4a3a2c, tags=['nograft'])
    add(id=f"sw-lamp-{i}-cap", shape='box', pos=[x, y + 2.55, z], size=[0.42, 0.08, 0.42], texture='brass', tint=0xb88f47, body='none')
    add(id=f"sw-lamp-{i}-bulb", shape='box', pos=[x, y + 2.3, z], size=[0.28, 0.38, 0.28], texture='glow', tint=0xebb85c, body='none')
    for k, (dx, dz) in enumerate([(-0.16, -0.16), (0.16, -0.16), (-0.16, 0.16), (0.16, 0.16)]):
        add(id=f"sw-lamp-{i}-rib{k}", shape='box', pos=[x + dx, y + 2.3, z + dz], size=[0.03, 0.44, 0.03], texture='brass', tint=0x383633, body='none')
    add(id=f"sw-lamp-{i}-base", shape='box', pos=[x, y + 2.08, z], size=[0.34, 0.05, 0.34], texture='brass', tint=0x383633, body='none')
def creeper(id, pos, size, name, flag, extra=None):
    p = add(id=id, name=name, shape='box', pos=pos, size=size, texture='rope', tint=VINE, tags=['prunable', 'living'], storyFlag=flag)
    if extra: p.update(extra)
    # a few hanging strands so the curtain reads as growth, not a slab
    for k in range(5):
        x = pos[0] - size[0] / 2 + (k + 0.5) * size[0] / 5
        add(id=f"{id}-strand-{k}", shape='cylinder', pos=[round(x, 2), pos[1] + 0.2, pos[2] - size[2] / 2 - 0.05], size=[0.06, size[1] + 0.4],
            texture='rope', tint=0x3a5a30, body='none', of=id)
    return p

add(id='sw-basin', shape='box', pos=[0, 0, 0], size=[1000, 0.05, 1000], texture='water', tint=0x1f5560, body='none', tags=['nograft'])
# --- arrival: the old market bridge landing from the Wet Crown
deck('sw-landing', [0, 11.75, 11.5], [10, 0.5, 9], 'Market bridge landing')
deck('sw-market-bridge', [0, 11.8, 19.5], [3, 0.4, 7], 'Old market bridge')
for i, (x, z) in enumerate([(-4, 8), (4, 8), (-4, 15), (4, 15), (0, 19.5)]): trunk_under(f'sw-pile-landing-{i}', x, z)
add(id='sw-note', name='Chalked board', shape='box', pos=[-4.7, 13.0, 9.0], size=[0.06, 0.7, 1.0], texture='canvas', tint=0x2c302c, use='read', tags=['nograft'],
    text='Chalk: "Cut stranglers at the collar, not the leaves. The archive kept our names."')
# the signal mirror, choked by creeper, on a stall at the landing's east side
add(id='sw-mirror-post', shape='cylinder', pos=[4.4, 13.0, 13.4], size=[0.08, 2.0], texture='bark', tint=0x4a3a2c, body='none')
add(id='sw-mirror', name='Signal mirror', shape='box', pos=[4.4, 14.1, 13.4], size=[1.0, 0.9, 0.06], texture='brass', tint=0xd8e2e4, body='none', rot=[0, -0.6, 0])
creeper('sw-mirror-creeper', [4.4, 14.1, 13.25], [1.2, 1.1, 0.25], 'Creeper over the signal mirror', 'swMirror')
# the weaver's house, its door grown shut
house(0, -2.2, 12.0, 15.0, (0, -1))
creeper('sw-weaver-creeper', [-2.2, 13.0, 13.35], [1.2, 2.0, 0.25], "Creeper over the weaver's door", 'swWeaver')
add(id='sw-bloom-1', name='Resin Bloom', shape='sphere', pos=[-3.6, 12.4, 9.4], size=[0.32, 0.4, 0.32], texture='glow', tint=0xc98a30, use='resin-bloom', tags=['bloom', 'nograft'])

# --- middle: the crew causeway, gated, the guard watching the square
deck('sw-causeway', [0, 11.75, -7.5], [3, 0.5, 29], 'Crew causeway')
for z in (2, -6, -14): trunk_under(f'sw-pile-cw-{z}', 0, z)
add(id='sw-gate', name='Causeway gate', shape='box', pos=[0, 13.2, 3.0], size=[3, 2.4, 0.25], texture='planks', tint=0x8a6a4a, use='act', act='gate', tags=['nograft'])
for i, x in enumerate((-1.6, 1.6)):
    add(id=f'sw-gate-post-{i}', shape='cylinder', pos=[x, 13.3, 3.0], size=[0.14, 2.6], texture='brass', tint=0xb88f47, tags=['nograft'])

# --- east: the market square and the market stair, choked by strangler growth
deck('sw-market', [7.5, 11.75, 4.0], [7, 0.5, 8], 'Market square')
deck('sw-stair', [8.0, 11.75, -11.0], [3, 0.5, 22], 'Market stair')
for i, (x, z) in enumerate([(7.5, 4), (8, -6), (8, -16)]): trunk_under(f'sw-pile-east-{i}', x, z)
creeper('sw-stair-curtain', [8.0, 13.2, -2.0], [3.0, 2.4, 0.4], 'Strangler curtain on the market stair', 'swStair')
creeper('sw-door-seal', [8.0, 13.2, -21.6], [3.0, 2.4, 0.4], "Root seal on the archive's front door", 'swDoor')
house(1, 10.2, 12.0, 6.4, (-1, 0))
add(id='sw-pod-1', name='Resin pod', shape='box', pos=[5.6, 12.2, 1.2], size=[0.28, 0.4, 0.28], texture='glow', tint=0xe0a040, use='pod', tags=['nograft', 'pod'])
# the survey bridge out over the gorge: cut its anchor and it drops
add(id='sw-survey-anchor', name='Survey bridge anchor', shape='cylinder', pos=[11.2, 12.8, 1.6], size=[0.18, 1.6], texture='rope', tint=VINE,
    tags=['prunable', 'living'], storyFlag='swSurvey', holds=['sw-survey-deck'])
add(id='sw-survey-deck', name='Survey bridge', shape='box', pos=[15.0, 11.85, 1.6], size=[7, 0.3, 1.6], texture='planks', tint=0xb89a78, tags=['nograft'])

# --- west: the cistern walk, flooded so nobody uses the archive's west door
deck('sw-cistern-landing', [-8.0, 11.75, 7.0], [6, 0.5, 8], 'Cistern landing')
deck('sw-cistern-walk', [-11.5, 11.75, -9.5], [3.4, 0.5, 25], 'Cistern walk', tex='rock', tint=13092807)
for i, (x, z) in enumerate([(-8, 7), (-11.5, -4), (-11.5, -16)]): trunk_under(f'sw-pile-west-{i}', x, z)
add(id='sw-cistern', name='Cistern', shape='cylinder', pos=[-9.6, 12.5, 9.6], size=[0.8, 1.0], texture='stone', tint=0xb0a898, use='water-source', tags=['nograft', 'water'])
add(id='sw-channel', name='Root channel', shape='box', pos=[-7.2, 12.06, 4.2], size=[0.7, 0.12, 2.4], texture='rock', tint=0x6a5a48, use='dry-bed', tags=['nograft'],
    divert={'from': 'sw-cistern', 'flag': 'swCistern', 'remove': ['sw-flood-block', 'sw-flood-water'], 'fill': ['sw-channel-water'],
            'message': "The cistern walk drains into the root channel. The way to the archive's west door is open"})
add(id='sw-channel-water', shape='box', pos=[-7.2, 12.14, 4.2], size=[0.6, 0.04, 2.3], texture='water', tint=0x2f6f7a, body='none', tags=['water', 'dry-water'])
add(id='sw-flood-water', name='Flooded cistern walk', shape='box', pos=[-11.5, 12.55, -8.0], size=[3.3, 1.1, 20], texture='water', tint=0x2f5f6a, body='none', tags=['water'], opacity=0.85)
add(id='sw-flood-block', shape='box', pos=[-11.5, 13.2, 2.0], size=[3.4, 2.4, 0.3], tags=['invisible'], name='Flooded cistern walk')

# --- the archive yard and the Ward Ledger House
deck('sw-yard', [-2.0, 11.75, -27.0], [23, 0.5, 10], 'Archive yard', tex='stone', tint=0xd8d0c0)
for i, (x, z) in enumerate([(-10, -24), (6, -24), (-10, -30), (6, -30), (-2, -27)]): trunk_under(f'sw-pile-yard-{i}', x, z, r=0.8)
add(id='sw-archive', name='Ward Ledger House', shape='box', pos=[-2.0, 14.5, -33.6], size=[16, 5, 3], texture='stone', tint=0xe8dcc8, tags=['nograft'])
add(id='sw-archive-roof', shape='box', pos=[-2.0, 17.3, -33.6], size=[17, 0.4, 4], texture='brass', tint=0x8a7a6a, body='none')
for i, x in enumerate((-8, -4.5, 0.5, 4)):
    add(id=f'sw-archive-win-{i}', shape='box', pos=[x, 15.0, -32.08], size=[1.2, 1.1, 0.06], texture='glow', tint=0xf5c76b, body='none')
add(id='sw-archive-door', shape='box', pos=[-2.0, 13.2, -32.08], size=[1.6, 2.4, 0.06], texture='planks', tint=0x6b5740, body='none')
add(id='sw-records', name='Wet Crown records', shape='box', pos=[-2.0, 12.6, -30.4], size=[1.2, 1.2, 0.6], texture='planks', tint=0x8a6a4a, use='act', act='records', tags=['nograft'])
add(id='sw-ledger', name='Ward ledger', shape='box', pos=[2.6, 12.55, -30.6], size=[1.0, 1.1, 0.5], texture='canvas', tint=0xcfbf98, use='read', tags=['nograft'],
    text='WARD LEDGER. Stalls renewed this season: 14. Stallholders consenting: 14. Several entries are in the same hand.')
house(2, -11.0, 12.0, -29.0, (1, 0))
house(3, 7.4, 12.0, -29.5, (-1, 0))

# lamps along the routes
for i, (x, z) in enumerate([(-1.75, -1), (1.75, -9), (-1.75, -17), (6.25, -6), (9.75, -15), (-9.6, -3), (-13.4, -13), (-4.5, 14.5), (4.6, 8.2), (-6, -23), (3, -23)]):
    lantern(i, x, 12.0, z)
# residents
def res(id, name, pos, lines, color, **kw):
    add(id=id, name=name, shape='box', pos=pos, size=[0.5, 1.8, 0.4], tags=['resident', 'nograft'], use='talk', lines=lines, color=color, **kw)
res('sw-guard', 'Causeway guard', [0.0, 12.95, 4.4], {'default': 'Causeway gate - crew pass holders only. Move along.',
    'ifFlag': {'swMirror': 'A signal? From the dead market? Somebody is up to something out there.'}}, 0x8a7a4a)
res('sw-weaver', 'Weaver', [-2.8, 12.95, 12.2], {'default': '(muffled, behind the creeper) Is someone there? The door has been grown shut for a week.',
    'ifFlag': {'swWeaver': "They flooded the cistern walk so nobody would use the archive's west door. Water goes where it is led - you know that."}}, 0x5a3a4a)
res('sw-stallholder', 'Stallholder', [6.4, 12.95, 5.6], {'default': 'Calyx let the stranglers take the market after its Turning. Cut them at the collar and they let go.',
    'ifFlag': {'swSurvey': 'The survey bridge is gone? Then nobody marks this ward spent this season.'}}, 0x4a3b2a)
# jungle ring
for k in range(22):
    for _ in range(60):
        a = random.uniform(0, 2 * P); rr = random.uniform(22, 48)
        x, z = rr * math.cos(a) - 2, rr * math.sin(a) - 8
        if not (-16 < x < 18 and -36 < z < 24): break
    r = random.uniform(0.9, 1.8); h = random.uniform(40, 60)
    add(id=f'sw-jungle-trunk-{k}', shape='cylinder', pos=[round(x, 2), h / 2 - 15, round(z, 2)], size=[round(r, 2), round(h, 1)], texture='bark', tint=0xb8a890, body='none', name='Giant trunk')
    for c in range(3):
        cx = x + random.uniform(-3, 3); cz = z + random.uniform(-3, 3); cy = h - 15 - random.uniform(0, 9); s = random.uniform(6, 11)
        add(id=f'sw-jungle-crown-{k}-{c}', shape='sphere', pos=[round(cx, 2), round(cy, 2), round(cz, 2)], size=[round(s, 2), round(s * 0.45, 2), round(s * 0.9, 2)], texture='leaves', tint=0x6f8f5a, body='none')
# exits and zones
add(id='exit-center', name='Calyx', shape='box', pos=[-8.0, 13.0, 10.6], size=[1.8, 2.6, 1.8], body='none', tags=['invisible'], exit={'to': 'center', 'entry': 'gate-strangler-ward'})
add(id='sw-cable-sign', name='Cable sign', shape='box', pos=[-8.0, 13.4, 11.2], size=[1.0, 0.5, 0.06], texture='canvas', tint=0xcfbf98, use='read', tags=['nograft'], text='CABLE TO CALYX')
add(id='exit-wet-crown', name='The Wet Crown', shape='box', pos=[0, 13.0, 22.6], size=[3, 2.6, 1.2], body='none', tags=['invisible'], exit={'to': 'wet-crown', 'entry': 'strangler-ward'})
add(id='sw-zone-civic', shape='box', pos=[0, 13, -9], size=[3, 2.6, 24], body='none', tags=['invisible'], zone='civic')
add(id='sw-zone-root', shape='box', pos=[8, 13, -12], size=[3, 2.6, 18], body='none', tags=['invisible'], zone='root')
add(id='sw-zone-cistern', shape='box', pos=[-11.5, 13, -10], size=[3.4, 2.6, 20], body='none', tags=['invisible'], zone='cistern')
add(id='sw-goal', shape='box', pos=[-2, 13, -27], size=[23, 2.6, 10], body='none', tags=['invisible'], zone='goal')
for p in pieces:
    for k in [k for k, v in p.items() if v is None]: del p[k]
level = {"id": "strangler-ward", "name": "Strangler Ward", "objective": "Reach the Ward Ledger House",
 "objectiveDetail": "Optional: [ ] free the weaver   [ ] clear the signal mirror   [ ] cut the survey bridge",
 "objectiveDone": "The Ward Ledger House", "objectiveDoneDetail": "Read the Wet Crown records inside.",
 "spawn": {"pos": [0, 12.05, 12.0], "yaw": 0}, "entries": {"start": {"pos": [0, 12.05, 12.0], "yaw": 0}, "center": {"pos": [0, 12.05, 12.0], "yaw": 0}},
 "fallLimitY": 6, "sky": {"fog": 0x1d2620, "density": 0.015}, "hinges": [], "dressVines": False,
 "sun": [0xe8e2cc, 1.4], "hemi": [0x86a090, 0x221a12, 1.15], "pieces": pieces}
hdr = open('/mnt/project-files/calyx/repo/game/src/levels/strangler-ward.js').read().split('import')[0]
out = """// Strangler Ward, rebuilt from Spark's StranglerWardDirector.lua. Ivy chose not to read this scene from
// Spark, so the layout is designed around the director's routes in the style of the other rebuilt
// districts: prune the market stair curtain and the archive's root seal; take the crew causeway (a crew
// pass from the Wet Crown, or the guard drawn off by the signal mirror); or drain the cistern walk with
// Divert. Optional: free the weaver, clear the signal mirror, cut the survey bridge. The Wet Crown
// records in the archive end the slice. Generated by tools/spark-to-level/sw_level.py.
export const stranglerWard = """ + json.dumps(level, separators=(',', ':')) + ";\n"
open('/mnt/project-files/calyx/repo/game/src/levels/strangler-ward.js', 'w').write(out)
print(len(pieces), 'pieces')
