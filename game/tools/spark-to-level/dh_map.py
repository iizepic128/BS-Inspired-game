import json, math, random
P = math.pi
random.seed(9)
level = {"id": "dead-head", "name": "Dead Head", "objective": "Reach the Last Garden",
 "objectiveDetail": "They refused the Turning. No civic strand, no crews: every crossing here is one you graft yourself.",
 "objectiveDone": "The Last Garden", "objectiveDoneDetail": "The root landing leads back across to Calyx.",
 "spawn": {"pos": [0, 12.05, 30.5], "yaw": 0}, "entries": {"start": {"pos": [0, 12.05, 30.5], "yaw": 0}, "center": {"pos": [0, 12.05, 30.5], "yaw": 0}},
 "fallLimitY": 6, "sky": {"fog": 0x1f2a22, "density": 0.016}, "hinges": [], "dressVines": False,
 "sun": [0xe8e2cc, 1.35], "hemi": [0x86a090, 0x221a12, 1.1]}
pieces = {
 "Root Landing": {"id": "dh-landing", "name": "Root landing", "tags": ["deck"]},
 "Root Way": {"id": "dh-root-way", "name": "Root way", "tags": ["deck", "anchor"]},
 "Last Garden Deck": {"id": "dh-garden", "name": "Last garden deck", "tags": ["deck"]},
 "Living Root Knot": {"id": "dh-root-knot", "name": "Living root knot", "tags": ["anchor"]},
 "Fallen Trunk": {"id": "dh-trunk", "name": "Fallen trunk", "body": "dynamic", "mass": 60, "tags": ["loose", "living"], "precarious": True},
 "Withered Ring": {"id": "dh-lesson", "name": "Withered ring", "use": "learn", "tags": ["nograft", "invisible-mesh"], "owns": True,
   "learn": {"verb": "drain", "prompt": "Study the withered ring and the dead header's tools",
             "message": "LEARNED: DRAIN. Set the tines in living growth and press F to draw its sap into you. What you drain browns for good."}},
 "Garden Tally": {"id": "dh-tally", "name": "Garden tally", "use": "read", "tags": ["nograft"],
   "texture": "canvas", "tint": 0x2c302c, "text": "Chalk tally: \"Refused the Turning: all of us. Rations since: none. Routes fused by our own hands: every one. Nothing here is put back if you drop it.\""},
 "Landing Warning": {"id": "dh-warning", "name": "Landing warning", "use": "read", "tags": ["nograft"],
   "texture": "canvas", "tint": 0x2c302c, "text": "Scratched into the root: \"Dead Head. No civic strand, no crews, no resets. The trunk rolls if you trust it - fuse it to the root way first. What falls stays fallen.\""},
 "Basin Water": {"id": "dh-basin", "texture": "water", "tint": 0x1f5560, "body": "none"},
}
for i in range(1, 5):
    pieces[f"DrainPlant#{i}"] = {"id": f"dh-plant-{i}", "name": "Sap plant", "tags": ["sap", "nograft", "invisible-mesh"], "sapRich": True}
extra = [
 {"id": "dh-span", "name": "Hanging root span", "shape": "box", "pos": [0, 11.24, 26.54], "size": [1.6, 0.3, 1.3], "body": "static",
  "tags": ["living", "invisible-mesh"], "nextHint": "now tap the living root knot by the landing",
  "swing": {"root": [0, 11.9, 26.6], "end": [0, 11.9, 22.61], "anchors": ["dh-root-knot"], "length": 3.99, "thickness": 0.14, "axis": "z", "chain": "Hanging Root Span"},
  "storyFlag": "dhRootSpan"},
 {"id": "exit-center", "name": "Calyx", "shape": "box", "pos": [-2.3, 13.0, 32.4], "size": [1.8, 2.6, 1.6], "body": "none", "tags": ["invisible"], "exit": {"to": "center", "entry": "gate-dead-head"}},
 {"id": "dh-zone-root", "shape": "box", "pos": [0, 13, 18], "size": [2.5, 2.6, 10], "body": "none", "tags": ["invisible"], "zone": "root"},
 {"id": "dh-goal", "shape": "box", "pos": [0, 13, 3.5], "size": [10, 2.6, 12], "body": "none", "tags": ["invisible"], "zone": "goal"},
 {"id": "resident-root-hermit", "name": "Dead Head hermit", "shape": "box", "pos": [-1.9, 12.95, 27.2], "size": [0.5, 1.8, 0.4], "body": "static",
  "tags": ["resident", "nograft"], "use": "talk", "color": 0x4a4a3a,
  "lines": {"default": "We refused the Turning and Calyx withdrew the bridge. Fuse that loose trunk to the root way before you step on it.",
            "ifKnows": {"drain": "You learned the Last Garden draw. Take only what keeps you standing - a drained bloom never yields resin again."}}},
 {"id": "resident-garden-keeper", "name": "Last Garden keeper", "shape": "box", "pos": [-2.2, 13.13, 5.2], "size": [0.5, 1.8, 0.4], "body": "static",
  "tags": ["resident", "nograft"], "use": "talk", "color": 0x5a4a36,
  "lines": {"default": "Touch the withered ring at the heart of the garden. When the city starves a petal, you learn to drink straight from the sap.",
            "ifKnows": {"drain": "Now your fork knows how we survived out here without a single civic ration."}}},
]
for k in range(22):
    for _ in range(60):
        a = random.uniform(0, 2 * P); rr = random.uniform(14, 44)
        x, z = rr * math.cos(a), rr * math.sin(a) + 14
        if not (-8 < x < 8 and -6 < z < 36): break
    r = random.uniform(0.9, 1.8); h = random.uniform(40, 60)
    extra.append({"id": f"dh-jungle-trunk-{k}", "shape": "cylinder", "pos": [round(x, 2), h / 2 - 15, round(z, 2)], "size": [round(r, 2), round(h, 1)], "texture": "bark", "tint": 0xb8a890, "body": "none", "name": "Giant trunk"})
    for c in range(3):
        cx = x + random.uniform(-3, 3); cz = z + random.uniform(-3, 3); cy = h - 15 - random.uniform(0, 9); s = random.uniform(6, 11)
        extra.append({"id": f"dh-jungle-crown-{k}-{c}", "shape": "sphere", "pos": [round(cx, 2), round(cy, 2), round(cz, 2)], "size": [round(s, 2), round(s * 0.45, 2), round(s * 0.9, 2)], "texture": "leaves", "tint": 0x6f8f5a, "body": "none"})
# Spark's ancient trunks here are instanced copies; set the big ones that flank the root way by eye.
for i, (x, z, r) in enumerate([(-6.2, 24.5, 2.2), (6.6, 22.0, 2.4), (-6.4, 13.5, 2.0), (6.4, 12.5, 2.1)]):
    extra.append({"id": f"dh-ancient-trunk-{i}", "name": "Ancient trunk", "shape": "cylinder", "pos": [x, 15.0, z], "size": [r, 60], "texture": "bark", "tint": 0xb8a890, "body": "static", "tags": ["nograft"]})
m = {"export": "deadHead", "level": level, "pieces": pieces, "extra": extra, "chainSpan": {"Hanging Root Span": "dh-span"},
     "skipNames": ["Template", "Root Hermit", "Last Garden Keeper", "SinkholeMist", "SunShaft"], "skipRoots": ["Mara", "UI", "Storm", "Rain"], "skipExact": [], "hangFromScript": True,
     "lanterns": ["Bulb_0", "Bulb_1", "Bulb_4", "Bulb_5", "GardenArchLantern"], "restyle": {}}
json.dump(m, open('deadhead.map.json', 'w'), indent=1)
