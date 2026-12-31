import json, math, random
P = math.pi
random.seed(5)
level = {"id": "fallen-petal", "name": "Fallen Petal", "objective": "Find the way to the Removal Yard",
 "objectiveDetail": "Mid-Turning. The paint is still wet, and the walkway is being cut as you watch.",
 "objectiveDone": "The Removal Yard", "objectiveDoneDetail": "The cable in the yard leads back to Calyx.",
 "spawn": {"pos": [0, 12.05, 31.0], "yaw": 0}, "entries": {"start": {"pos": [0, 12.05, 31.0], "yaw": 0}, "center": {"pos": [0, 12.05, 31.0], "yaw": 0}},
 "fallLimitY": 6, "sky": {"fog": 0x26302c, "density": 0.014}, "hinges": [], "dressVines": False,
 "sun": [0xeee6d4, 1.45], "hemi": [0x8aa6a0, 0x241c14, 1.15],
 "intro": {"title": "Fallen Petal", "toast": "Fallen Petal: the paint is still wet. The walkway is being cut as you watch."}}
pieces = {
 "Listening Stump": {"id": "fp-stump", "name": "Listening stump", "use": "learn", "tags": ["nograft"],
   "learn": {"verb": "trace", "prompt": "Set a tine to the listening stump",
             "message": "FORK FUNCTION EARNED: TRACE. The stump still hums with every strand they cut. Press T to read the ghost strands around you."}},
 "Turning Order": {"id": "fp-order", "name": "Turning Order", "use": "read", "tags": ["nograft"],
   "text": "TURNING ORDER - Fallen Petal is beginning again. The walkway is withdrawn for your safety. Residents may choose the cable to Calyx."},
 "Chalked Ghost Map": {"id": "fp-ghost-map", "name": "Chalked ghost map", "use": "read", "tags": ["nograft"],
   "text": "Chalk: \"Root way ran here before the paint. The stump still remembers it - listen and you can see it.\""},
 "Abandoned Crew Tank": {"id": "fp-tank", "name": "Abandoned crew tank", "use": "tank", "tags": ["nograft", "invisible-mesh"], "owns": True},
 "ResinPod#1": {"id": "fp-pod-1", "name": "Resin pod", "use": "pod", "tags": ["nograft", "pod", "invisible-mesh"]},
 "DrainPlant#1": {"id": "fp-sap-1", "name": "Sap plant", "tags": ["sap", "living", "invisible-mesh"]},
 "Ghost Anchor": {"id": "fp-ghost-anchor", "name": "Ghost anchor of the old root strand", "hidden": True, "traceRadius": 32, "tags": ["anchor"]},
 "Ghost Strand": {"id": "fp-ghost-strand", "name": "Ghost strand of the old root way", "hidden": True, "traceRadius": 32, "body": "none", "texture": "glow", "tint": 0x9fd6c4},
 "Ghost Walkway": {"id": "fp-ghost-walkway", "name": "Planned cut where the civic walkway was severed", "hidden": True, "traceRadius": 32, "body": "none", "texture": "glow", "tint": 0xd28a6a},
 "Civic Walkway": {"id": "fp-civic-walkway", "tags": ["nograft"]},
 "Civic Walkway (beyond the cut)": {"id": "fp-civic-far", "tags": ["nograft"]},
 "Root Way": {"id": "fp-root-way", "tags": ["nograft"]},
 "Root Way (far side)": {"id": "fp-root-far", "tags": ["nograft"]},
 "Removal Yard Deck": {"id": "fp-yard", "tags": ["nograft"]},
 "Basin Water": {"id": "fp-basin", "texture": "water", "tint": 0x1f5560, "body": "none"},
}
extra = [
 {"id": "fp-root-span", "name": "Cut root span", "shape": "box", "pos": [-6.5, 11.24, 16.54], "size": [1.6, 0.3, 1.3], "body": "static",
  "tags": ["living", "invisible-mesh"], "nextHint": "now tap the ghost anchor the trace showed",
  "swing": {"root": [-6.5, 11.9, 16.6], "end": [-6.5, 11.9, 12.61], "anchors": ["fp-ghost-anchor"], "length": 3.99, "thickness": 0.14, "axis": "z", "chain": "Cut Root Span"},
  "storyFlag": "fpRootSpan"},
 {"id": "exit-center", "name": "Calyx", "shape": "box", "pos": [-8.4, 13.0, -6.0], "size": [2.2, 2.6, 2.2], "body": "none", "tags": ["invisible"], "exit": {"to": "center", "entry": "gate-fallen-petal"}},
 {"id": "fp-zone-civic", "shape": "box", "pos": [0, 13, 20], "size": [2.4, 2.6, 16], "body": "none", "tags": ["invisible"], "zone": "civic"},
 {"id": "fp-zone-root", "shape": "box", "pos": [-6.5, 13, 6.25], "size": [2.0, 2.6, 13.5], "body": "none", "tags": ["invisible"], "zone": "root"},
 {"id": "fp-goal", "shape": "box", "pos": [-3, 13, -5.5], "size": [12, 2.6, 11], "body": "none", "tags": ["invisible"], "zone": "goal"},
 {"id": "resident-removal-foreman", "name": "Removal Crew Foreman", "shape": "box", "pos": [-2.0, 12.95, 27.4], "size": [0.5, 1.8, 0.4], "body": "static",
  "tags": ["resident", "nograft"], "use": "talk", "color": 0x5a3a2a,
  "lines": {"default": "Walkway is cut past the barrier. Fallen Petal is cleared for renewal - pack up or head back to Calyx.",
            "ifKnows": {"trace": "You heard the stump humming? Never mind those old anchors under the paint - they are off the civic map."}}},
 {"id": "resident-yard-packer", "name": "Fallen Petal resident", "shape": "box", "pos": [-1.5, 13.13, -6.5], "size": [0.5, 1.8, 0.4], "body": "static",
  "tags": ["resident", "nograft"], "use": "talk", "color": 0x2f4a3a,
  "lines": {"default": "They painted red crosses on our doors before the paint on the Turning notice was even dry.",
            "ifKnows": {"trace": "You walked the ghost strand to get here? I thought nobody remembered where the old root bridge hung."}}},
]
for k in range(22):
    for _ in range(60):
        a = random.uniform(0, 2 * P); rr = random.uniform(16, 44)
        x, z = rr * math.cos(a) - 2, rr * math.sin(a) + 10
        if not (-14 < x < 10 and -14 < z < 36): break
    r = random.uniform(0.9, 1.8); h = random.uniform(40, 60)
    extra.append({"id": f"fp-jungle-trunk-{k}", "shape": "cylinder", "pos": [round(x, 2), h / 2 - 15, round(z, 2)], "size": [round(r, 2), round(h, 1)], "texture": "bark", "tint": 0xb8a890, "body": "none", "name": "Giant trunk"})
    for c in range(3):
        cx = x + random.uniform(-3, 3); cz = z + random.uniform(-3, 3); cy = h - 15 - random.uniform(0, 9); s = random.uniform(6, 11)
        extra.append({"id": f"fp-jungle-crown-{k}-{c}", "shape": "sphere", "pos": [round(cx, 2), round(cy, 2), round(cz, 2)], "size": [round(s, 2), round(s * 0.45, 2), round(s * 0.9, 2)], "texture": "leaves", "tint": 0x6f8f5a, "body": "none"})
# Spark's big trunks here are instanced copies (unreadable buffers); the removal bands and painted X
# decals show where they stand. Put a trunk at each, with the X painted on the side facing the walk.
for i, (x, z, d) in enumerate([(7.5, 26, 2.3), (8.5, 11, 2.4), (7.0, -9, 2.4), (-8.5, 34, 2.5), (-13.5, 18, 2.8)]):
    extra.append({"id": f"fp-trunk-{i}", "name": "Giant trunk", "shape": "cylinder", "pos": [x, 12.0, z], "size": [round(d / 2, 2), 60], "texture": "bark", "tint": 0xb8a890, "body": "static", "tags": ["nograft"]})
    ang = math.atan2(-x, 0.0001)
    fx, fz = x - math.copysign(d / 2 + 0.02, x), z
    for k, rz in enumerate((0.73, -0.73)):
        extra.append({"id": f"fp-trunk-{i}-x{k}", "shape": "box", "pos": [round(fx, 3), 13.6, z], "size": [0.04, 1.4, 0.2], "rot": [rz, 0, 0], "tint": 0x8c140f, "body": "none"})
m = {"export": "fallenPetal", "level": level, "pieces": pieces, "extra": extra, "chainSpan": {"Cut Root Span": "fp-root-span"},
     "skipNames": ["Template", "Removal Foreman", "Yard Packer", "Removal X Bark Decal"], "skipRoots": ["Mara", "UI", "Storm", "Rain"], "skipExact": [], "hangFromScript": True, "lanterns": ["Civic Lamp"], "restyle": {}}
json.dump(m, open('fallenpetal.map.json', 'w'), indent=1)
