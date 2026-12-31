# Parse rows read from Spark's hierarchy/inspector into a world-space piece list (Three.js coords).
import json, math, re, sys
import numpy as np

def euler_unity_to_quat(rx, ry, rz):
    # Unity applies Z, then X, then Y (q = qy * qx * qz)
    def axis(ax, deg):
        h = math.radians(deg) / 2
        s = math.sin(h)
        return np.array([ax[0]*s, ax[1]*s, ax[2]*s, math.cos(h)])
    return qmul(qmul(axis((0,1,0), ry), axis((1,0,0), rx)), axis((0,0,1), rz))

def qmul(a, b):
    ax, ay, az, aw = a; bx, by, bz, bw = b
    return np.array([aw*bx + ax*bw + ay*bz - az*by, aw*by - ax*bz + ay*bw + az*bx, aw*bz + ax*by - ay*bx + az*bw, aw*bw - ax*bx - ay*by - az*bz])

def qrot(q, v):
    x, y, z, w = q
    u = np.array([x, y, z]); v = np.array(v, float)
    return v + 2*np.cross(u, np.cross(u, v) + w*v)

def parse_row(line):
    parts = line.split('^', 3)
    if len(parts) < 4 or not parts[0].strip().isdigit(): return None
    level, rid, parent, rest = parts[0].strip(), parts[1].strip(), parts[2].strip(), parts[3].strip()
    toks = rest.split(' ')
    m = re.match(r'~(.*?) ~(-?[\d.e-]+) ~(-?[\d.e-]+) ~(-?[\d.e-]+) ~(-?[\d.e-]+) ~(-?[\d.e-]+) ~(-?[\d.e-]+) ~(-?[\d.e-]+) ~(-?[\d.e-]+) ~(-?[\d.e-]+)( .*)?$', rest)
    if not m:
        nm = re.match(r'~(.*?)( [A-Z].*)?$', rest)
        return dict(level=int(level), id=rid, parent=parent, name=nm.group(1) if nm else rest[:40], t=[0,0,0], r=[0,0,0], s=[1,1,1], rest=rest, ui=True)
    g = m.groups()
    return dict(level=int(level), id=rid, parent=parent, name=g[0], t=[float(x) for x in g[1:4]], r=[float(x) for x in g[4:7]], s=[float(x) for x in g[7:10]], rest=(g[10] or '').strip())

def details(rest):
    d = {}
    mesh = re.search(r'(?:^| )(Cube|Sphere|Cylinder|Capsule|Plane|Quad)(?= |$)', rest)
    colors = re.findall(r'~#([0-9a-fA-F]{6,8})', rest)
    d['color'] = colors[0][:6] if colors else None
    d['alpha'] = int(colors[0][6:8], 16) / 255 if colors and len(colors[0]) == 8 else 1
    mat = re.match(r'(.*?) ~#', rest)
    d['mat'] = mat.group(1).replace('BoxCollider', '').strip()[-60:] if mat else ''
    d['mesh'] = mesh.group(1) if mesh else None
    d['collider'] = next((c for c in ['BoxCollider', 'MeshCollider', 'SphereCollider', 'CapsuleCollider'] if c in rest), None)
    d['trigger'] = None
    d['rigidbody'] = 'Rigidbody' in rest
    d['light'] = None
    lm = re.search(r'Light Type (\w+) Color ~#([0-9a-fA-F]{6})\S* Intensity ~([\d.]+)(?: Range ~([\d.]+))?', rest)
    if lm: d['light'] = dict(type=lm.group(1), color=lm.group(2), intensity=float(lm.group(3)), range=float(lm.group(4)) if lm.group(4) else None)
    gm = re.search(r'Graftable (.*?)(?: [A-Z][a-zA-Z]+ (?=[A-Z])|$)', rest)
    if 'Graftable' in rest:
        seg = rest[rest.index('Graftable'):][:300]
        d['graftable'] = seg
    scripts = [s for s in ['LooseProp','GraftSpan','Interactable','Pruneable','ResinSeal','SluiceDrain','RainMast','ResinLift','PrecariousTrunk','MastClimbBeat','DivertTarget','TraceNetwork','Resident','DistrictExit','StaysDrained','AmbientCue','ArchiveEnding'] if s in rest]
    d['scripts'] = scripts
    return d

def build(lines):
    rows = [r for r in (parse_row(l) for l in lines if l.strip()) if r]
    byid = {r['id']: r for r in rows}
    out = []
    for r in rows:
        # world transform: compose up the parent chain (Unity, left-handed)
        chain = []; cur = r
        while cur:
            chain.append(cur); cur = byid.get(cur['parent'])
        pos = np.zeros(3); q = np.array([0,0,0,1.0]); sc = np.ones(3)
        for node in reversed(chain):
            lq = euler_unity_to_quat(*node['r'])
            pos = pos + qrot(q, np.array(node['t']) * sc)
            q = qmul(q, lq)
            sc = sc * np.array(node['s'])
        r['world'] = dict(t=pos.tolist(), q=q.tolist(), s=sc.tolist())
        r.update(details(r['rest']))
        # to Three.js (right-handed): flip z
        t = r['world']['t']; qq = r['world']['q']
        r['three'] = dict(t=[t[0], t[1], -t[2]], q=[-qq[0], -qq[1], qq[2], qq[3]], s=r['world']['s'])
        out.append(r)
    return out

if __name__ == '__main__':
    lines = open(sys.argv[1]).read().splitlines()
    out = build(lines)
    json.dump(out, open(sys.argv[2], 'w'), indent=0)
    from collections import Counter
    print(len(out), Counter(o.get('mesh') for o in out).most_common(15))
