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
if __name__ == '__main__':
    scene, mapfile, prefix = sys.argv[1:4]
    m = json.load(open(mapfile))
    m['extra'] = [e for e in m.get('extra', []) if e.get('shape') != 'label'] + labels(scene, prefix)
    json.dump(m, open(mapfile, 'w'), indent=1)
    print(mapfile, [e['text'] for e in m['extra'] if e.get('shape') == 'label'])
