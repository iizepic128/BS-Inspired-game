import json, math, random
P = math.pi
random.seed(13)
level = {"id": "thornwood", "name": "Thornwood", "objective": "Reach the Court square",
 "objectiveDetail": "The Briar Court. Every verb registered. Prune here only by writ, paid in raw resin.",
 "objectiveDone": "The Court square", "objectiveDoneDetail": "The cable by the Briar Gate leads back to Calyx.",
 "spawn": {"pos": [0, 12.05, 30.5], "yaw": 0}, "entries": {"start": {"pos": [0, 12.05, 30.5], "yaw": 0}, "center": {"pos": [0, 12.05, 30.5], "yaw": 0}},
 "fallLimitY": 6, "sky": {"fog": 0x241f1a, "density": 0.015}, "hinges": [], "dressVines": False, "rules": {"writs": True},
 "sun": [0xf0dcc0, 1.35], "hemi": [0x9a8e78, 0x221a12, 1.1]}
pieces = {
 "Briar Gate Landing": {"id": "tw-landing", "tags": ["deck"]},
 "Registered Walkway": {"id": "tw-walkway", "name": "Registered walkway", "tags": ["deck", "nograft"]},
 "Registered Briar Curtain#1": {"id": "tw-briar-civic-1", "name": "Registered briar curtain", "tags": ["prunable", "living", "registered"]},
 "Registered Briar Curtain#2": {"id": "tw-briar-civic-2", "name": "Registered briar curtain", "tags": ["prunable", "living", "registered"]},
 "Writ Desk": {"id": "tw-desk", "name": "Writ Desk", "use": "writ", "tags": ["nograft"]},
 "ResinBloom#1": {"id": "tw-bloom-1", "name": "Resin Bloom", "use": "resin-bloom", "tags": ["nograft", "bloom", "invisible-mesh"]},
 "DrainPlant#1": {"id": "tw-sap-1", "name": "Sap plant", "tags": ["sap", "living", "invisible-mesh"]},
 "Court-issued Tank": {"id": "tw-tank", "name": "Court-issued tank", "use": "tank", "tags": ["nograft", "invisible-mesh"], "owns": True},
 "Smugglers Spur": {"id": "tw-spur", "tags": ["deck"]},
 "Smugglers Root Way": {"id": "tw-root-way", "name": "Smugglers root way", "tags": ["deck"]},
 "Smugglers Root Way (far)": {"id": "tw-root-far", "name": "Smugglers root way", "tags": ["deck"]},
 "Unregistered Root Knot": {"id": "tw-root-knot", "name": "Unregistered root knot", "tags": ["anchor"]},
 "Briar Court Square": {"id": "tw-square", "tags": ["deck"]},
 "Court Decree": {"id": "tw-decree", "name": "Court decree", "use": "read", "tags": ["nograft"],
   "text": "BRIAR COURT DECREE - Thornwood is free of the Turning. Every graft, cut and seal is registered. Resin is coin. Freedom is kept by keeping count."},
 "Smugglers Mark": {"id": "tw-smugglers-mark", "name": "Smugglers' mark", "use": "read", "tags": ["nograft"], "texture": "canvas", "tint": 0x2c302c,
   "text": "Chalk: \"The Court hates Calyx and copies it. Grafts are still free on the root way - for now.\""},
 "Basin Water": {"id": "tw-basin", "texture": "water", "tint": 0x1f5560, "body": "none"},
}
extra = [
 {"id": "tw-span", "name": "Smugglers span", "shape": "box", "pos": [-6.5, 11.24, 19.54], "size": [1.6, 0.3, 1.3], "body": "static",
  "tags": ["living", "invisible-mesh"], "nextHint": "now tap the unregistered root knot by the root way",
  "swing": {"root": [-6.5, 11.9, 19.6], "end": [-6.5, 11.9, 15.61], "anchors": ["tw-root-knot"], "length": 3.99, "thickness": 0.14, "axis": "z", "chain": "Smugglers Span"},
  "storyFlag": "twSmugglersSpan"},
 {"id": "exit-center", "name": "Calyx", "shape": "box", "pos": [3.4, 13.0, 32.4], "size": [1.8, 2.6, 1.6], "body": "none", "tags": ["invisible"], "exit": {"to": "center", "entry": "gate-thornwood"}},
 {"id": "tw-zone-civic", "shape": "box", "pos": [0, 13, 17.5], "size": [2.5, 2.6, 19], "body": "none", "tags": ["invisible"], "zone": "civic"},
 {"id": "tw-zone-root", "shape": "box", "pos": [-6.5, 13, 11.5], "size": [2.0, 2.6, 9], "body": "none", "tags": ["invisible"], "zone": "root"},
 {"id": "tw-goal", "shape": "box", "pos": [-2.5, 13, 3.0], "size": [12, 2.6, 10], "body": "none", "tags": ["invisible"], "zone": "goal"},
 {"id": "resident-writ-clerk", "name": "Briar Writ Clerk", "shape": "box", "pos": [2.0, 12.95, 26.9], "size": [0.5, 1.8, 0.4], "body": "static",
  "tags": ["resident", "nograft"], "use": "talk", "color": 0x3b3226,
  "lines": {"default": "Thornwood governs its own cuts. Buy a writ at the ledger in resin before your shears touch a registered briar.",
            "ifKnows": {"prune": "Nice shears - keep them sheathed on the registered walkway until the ledger stamps your writ."}}},
 {"id": "resident-rigger", "name": "Unregistered rigger", "shape": "box", "pos": [-2.6, 12.89, 28.0], "size": [0.5, 1.8, 0.4], "body": "static",
  "tags": ["resident", "nograft"], "use": "talk", "color": 0x4a3b2a,
  "lines": {"default": "If you hate paying the Court in resin, look west. The smuggler root way skips every writ curtain - if you can span the gap."}},
 {"id": "resident-advocate", "name": "Briar Court advocate", "shape": "box", "pos": [-5.5, 13.13, 3.0], "size": [0.5, 1.8, 0.4], "body": "static",
  "tags": ["resident", "nograft"], "use": "talk", "color": 0x5a2a22,
  "lines": {"default": "Calyx calls its Turnings consent. Here we write down what we cut - and we hold the shears ourselves."}},
]
for i, (x, z, r) in enumerate([(5.8, 22.0, 2.0), (-11.5, 25.0, 2.2), (6.0, 11.0, 2.1), (-11.0, 13.0, 2.0)]):
    extra.append({"id": f"tw-fortress-trunk-{i}", "name": "Fortress trunk", "shape": "cylinder", "pos": [x, 15.0, z], "size": [r, 60], "texture": "bark", "tint": 0xb8a890, "body": "static", "tags": ["nograft"]})
for k in range(20):
    for _ in range(60):
        a = random.uniform(0, 2 * P); rr = random.uniform(16, 44)
        x, z = rr * math.cos(a) - 2, rr * math.sin(a) + 14
        if not (-14 < x < 9 and -8 < z < 36): break
    r = random.uniform(0.9, 1.8); h = random.uniform(40, 60)
    extra.append({"id": f"tw-jungle-trunk-{k}", "shape": "cylinder", "pos": [round(x, 2), h / 2 - 15, round(z, 2)], "size": [round(r, 2), round(h, 1)], "texture": "bark", "tint": 0xb8a890, "body": "none", "name": "Giant trunk"})
    for c in range(3):
        cx = x + random.uniform(-3, 3); cz = z + random.uniform(-3, 3); cy = h - 15 - random.uniform(0, 9); s = random.uniform(6, 11)
        extra.append({"id": f"tw-jungle-crown-{k}-{c}", "shape": "sphere", "pos": [round(cx, 2), round(cy, 2), round(cz, 2)], "size": [round(s, 2), round(s * 0.45, 2), round(s * 0.9, 2)], "texture": "leaves", "tint": 0x6f8f5a, "body": "none"})
m = {"export": "thornwood", "level": level, "pieces": pieces, "extra": extra, "chainSpan": {"Smugglers Span": "tw-span"},
     "skipNames": ["Template", "Briar Writ Clerk", "Smuggler Rigger", "Court Advocate", "SinkholeMist", "SunShaft"], "skipRoots": ["Mara", "UI", "Storm", "Rain"], "skipExact": [], "hangFromScript": True,
     "lanterns": [], "restyle": {}}
json.dump(m, open('thornwood.map.json', 'w'), indent=1)
