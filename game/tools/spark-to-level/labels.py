# Spark's world-space text (WorldText) as label pieces, added to each level's mapping as extras.
# Line breaks were lost in the read, so the known two-line signs are split by hand.
import json, re, sys
from build_level import quat_to_euler_xyz
SPLITS = {"EVERY TURNINGA FRESH START": "EVERY TURNING\nA FRESH START"}
KEEP = {"ArchiveTitleSign", "BloomWeekBannerN", "BloomWeekBannerS", "ReturnArchSign", "BannerFrontText", "BriarCourtSign"}
def labels(scene, prefix):
    out = []
    for x in json.load(open(scene + '.json')):
        r = x['rest']
        if 'WorldText' not in r or x['name'] not in KEEP: continue
        text = re.search(r'Text ~(.*?) Horizontal Align', r).group(1).strip()
        text = SPLITS.get(text, text)
        w, h = [float(v) for v in re.search(r'Size ~([\d.-]+) ~([\d.-]+)', r).groups()]
        s = x['world']['s'][0]
        col = re.findall(r'Color ~(#[0-9a-fA-F]{6})', r)
        out.append({"id": f"{prefix}-label-{x['name'].lower()}", "shape": "label", "body": "none", "text": text,
                    "pos": [round(v, 3) for v in x['three']['t']], "rot": [round(v, 4) for v in quat_to_euler_xyz(x['three']['q'])],
                    "size": [round(w * s, 3), round(h * s, 3)], "color": col[0] if col else "#ffe08a"})
    return out
# Boards that carry text in Spark but whose text sits on a parent we don't read, and the center's
# district gate boards (blank in Spark): label both faces, placed on the board itself.
DARK = "#22180c"
MANUAL = {
  "wc": [("wc-label-plaque-1", "TURNING ROUTE 3\nROOT PLAZA", "brass-plaque", [1.2, 0.45], 0.03, DARK),
         ("wc-label-plaque-2", "EAST SPAN\nCLOSED BY ORDER", "brass-plaque-2", [1.2, 0.45], 0.03, DARK),
         ("wc-label-plaque-3", "LOWER WARD\nRELOCATION DESK", "brass-plaque-3", [1.2, 0.45], 0.03, DARK),
         ("wc-label-cable", "CABLE TO\nCALYX", "wc-cable-sign", [1.1, 0.45], 0.04, DARK)],
  "c": [(f"c-label-gate-{k}", t, f"sign-{k}", [1.5, 0.5] if k != "firstbloom" else [0.95, 0.45], 0.04, "#fff0c8") for k, t in
        [("wet-crown", "WET CROWN"), ("strangler-ward", "STRANGLER\nWARD"), ("fallen-petal", "FALLEN\nPETAL"),
         ("dead-head", "DEAD HEAD"), ("thornwood", "THORNWOOD"), ("firstbloom", "FIRSTBLOOM")]],
}
def manual(prefix, pieces):
    out = []
    for lid, text, on, size, off, color in MANUAL.get(prefix, []):
        b = pieces[on]; rot = list(b.get("rot") or [0, 0, 0])
        if b["size"][0] < b["size"][2]: rot[1] += 1.5708   # a board thin along x faces along x
        out.append({"id": lid, "shape": "label", "body": "none", "text": text, "pos": b["pos"], "rot": rot, "size": size,
                    "color": color, "offset": b["size"][2 if b["size"][0] >= b["size"][2] else 0] / 2 + off, "sides": 2})
    return out

if __name__ == '__main__':
    scene, mapfile, prefix = sys.argv[1:4]
    m = json.load(open(mapfile))
    m['extra'] = [e for e in m.get('extra', []) if e.get('shape') != 'label'] + labels(scene, prefix)
    if prefix in MANUAL:
        import subprocess, json as _j
        out = sys.argv[4]
        lv = subprocess.run(["node", "-e", f"import('{out}').then(m=>console.log(JSON.stringify(Object.values(m)[0].pieces)))"], capture_output=True, text=True).stdout
        m['extra'] += manual(prefix, {p['id']: p for p in _j.loads(lv)})
    json.dump(m, open(mapfile, 'w'), indent=1)
    print(mapfile, [e['text'] for e in m['extra'] if e.get('shape') == 'label'])
