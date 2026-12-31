# Build a Three.js level module from a parsed Spark scene (opening.json etc.).
# Every meshed Spark object becomes a piece. Gameplay comes from a per-scene mapping by name.
import json, math, re, sys

def quat_to_euler_xyz(q):
    x, y, z, w = q
    # rotation matrix
    m11 = 1 - 2*(y*y + z*z); m12 = 2*(x*y - z*w); m13 = 2*(x*z + y*w)
    m22 = 1 - 2*(x*x + z*z); m23 = 2*(y*z - x*w); m33 = 1 - 2*(x*x + y*y); m21 = 2*(x*y + z*w); m31 = 2*(x*z - y*w); m32 = 2*(y*z + x*w)
    ey = math.asin(max(-1, min(1, m13)))
    if abs(m13) < 0.9999999:
        ex = math.atan2(-m23, m33); ez = math.atan2(-m12, m11)
    else:
        ex = math.atan2(m32, m22); ez = 0
    return [ex, ey, ez]

def texture_for(mat):
    m = mat.lower()
    rules = [
        (('lanternglass', 'resin', 'pod resin', 'sg_anchor', 'ember', 'goo'), 'glow'),
        (('water', 'floodwater'), 'water'),
        (('scorch',), 'decal'),
        (('botanicalleaf', 'leaf'), 'leafcard'),
        (('walkway planks', 'freshtimber', 'sg_timber', 'plank grain', 'agedcrate', 'crate'), 'planks'),
        (('bark',), 'bark'),
        (('moss',), 'moss'),
        (('basalt', 'rock', 'stone'), 'rock'),
        (('plaster', 'clay'), 'stone'),
        (('vinerope', 'rope'), 'rope'),
        (('vine',), 'rope'),
        (('iron', 'metal', 'brass', 'tin roof', 'hull', 'steel'), 'brass'),
        (('cloth', 'canvas'), 'canvas'),
    ]
    for keys, kind in rules:
        if any(k in m for k in keys): return kind
    return None

def fmt(v, n=3):
    return [round(x, n) for x in v]

def build(scene, mapping, out_path, header):
    d = json.load(open(scene))
    byid = {x['id']: x for x in d}
    children = {}
    for x in d: children.setdefault(x['parent'], []).append(x)
    pieces = []; lights = []
    used_ids = set()
    def uid(base):
        base = re.sub(r'[^a-z0-9]+', '-', base.lower()).strip('-') or 'piece'
        i, cand = 1, base
        while cand in used_ids: i += 1; cand = f"{base}-{i}"
        used_ids.add(cand); return cand
    dyn_ids = {x['id'] for x in d if x['rigidbody'] and x['mesh']}
    def under_dynamic(x):
        c = byid.get(x['parent'])
        while c:
            if c['id'] in dyn_ids: return c
            c = byid.get(c['parent'])
        return None
    def geom(x):
        sx, sy, sz = [abs(v) for v in x['world']['s']]
        mesh = x['mesh']
        if mesh == 'Cube': return 'box', [sx, sy, sz]
        if mesh == 'Cylinder': return 'cylinder', [max(sx, sz) / 2, sy * 2]
        if mesh == 'Sphere': return 'sphere', [sx, sy, sz]
        if mesh == 'Capsule': return 'capsule', [sx, sy * 2, sz]
        if mesh == 'Quad': return 'quad', [sx, sy, 0.01]
        if mesh == 'Plane': return 'box', [sx * 10, 0.05, sz * 10]
        return None, None
    parts_of = {}
    skip_ids = set()
    for x in d:
        if x['name'] in mapping.get('skipRoots', []) or x['parent'] in skip_ids: skip_ids.add(x['id'])
    for x in d:
        if x['id'] in skip_ids: continue
        if x.get('light'):
            L = x['light']
            lights.append({'pos': fmt(x['three']['t']), 'color': int(L['color'], 16), 'intensity': L['intensity'], 'range': L['range'] or 10, 'type': L['type']})
        if not x['mesh'] and not x.get('ui') and x['collider'] and any(k.split('#')[0] == x['name'] for k in mapping.get('pieces', {})):
            cm = re.search(r'Center ~(-?[\d.e-]+) ~(-?[\d.e-]+) ~(-?[\d.e-]+) Size ~(-?[\d.e-]+) ~(-?[\d.e-]+) ~(-?[\d.e-]+)', x['rest'])
            c = [float(v) for v in cm.groups()[:3]] if cm else [0, 0, 0]; sz = [float(v) for v in cm.groups()[3:]] if cm else [1, 1, 1]
            t = x['three']['t']
            p = {'shape': 'box', 'pos': fmt([t[0] + c[0], t[1] + c[1], t[2] - c[2]]), 'size': fmt(sz), 'tags': ['invisible'], 'spark': x['name'], 'body': 'static'}
            p['_sid'] = x['id']
            pieces.append(p); continue
        if not x['mesh'] or x.get('ui'): continue
        if any(k in x['name'] for k in mapping.get('skipNames', [])): continue
        if x['name'] in mapping.get('skipExact', []): continue
        shape, size = geom(x)
        if not shape: continue
        tex = texture_for(x['mat'] or '')
        color = int(x['color'], 16) if x['color'] else 0x888888
        ml = (x['mat'] or '').lower()
        if 'notice' in ml or 'parchment' in ml: tex, color = 'canvas', 0xcfbf98
        elif 'emblem' in ml: tex, color = 'canvas', 0x7a2e22
        elif 'banner' in ml and color == 0xffffff: tex, color = 'canvas', 0x5a2a22
        rs = mapping.get('restyle', {}).get(x['name'])
        if rs: tex, color = rs.get('texture', tex), rs.get('tint', color)
        if x['name'] in mapping.get('lanterns', []) and shape == 'sphere':
            # Spark draws these lamps as caged lanterns from instanced models; build the cage here
            X, Y, Z = x['three']['t']; r = max(size) / 2
            lan = [('bulb', [X, Y, Z], [r * 1.0, r * 1.4, r * 1.0], 'glow', 0xebb85c),
                   ('cap', [X, Y + r * 0.95, Z], [r * 1.6, r * 0.3, r * 1.6], 'brass', 0xb88f47),
                   ('base', [X, Y - r * 0.85, Z], [r * 1.4, r * 0.25, r * 1.4], 'brass', 0xb88f47)]
            lan += [(f'rib{k}', [X + dx * r * 0.6, Y, Z + dz * r * 0.6], [r * 0.12, r * 1.7, r * 0.12], 'brass', 0x383633) for k, (dx, dz) in enumerate([(-1, -1), (1, -1), (-1, 1), (1, 1)])]
            for suf, pos, sz, tx, tn in lan:
                pieces.append({'id': uid(x['name'] + '-' + suf), 'shape': 'box', 'pos': fmt(pos), 'size': fmt(sz), 'tint': tn, 'texture': tx, 'body': 'none', 'tags': ['nograft'], 'spark': x['name'] + ' cage'})
            continue
        p = {'shape': shape, 'pos': fmt(x['three']['t']), 'size': fmt(size), 'rot': fmt(quat_to_euler_xyz(x['three']['q']), 4), 'tint': color, 'texture': tex, 'spark': x['name']}
        if x['alpha'] < 0.99: p['opacity'] = round(x['alpha'], 2)
        owner = under_dynamic(x)
        if owner:
            parts_of.setdefault(owner['id'], []).append((x, p)); continue
        has_col = bool(x['collider']) and shape not in ('quad',)
        p['body'] = 'dynamic' if x['rigidbody'] else ('static' if has_col else 'none')
        if x['rigidbody']:
            m = re.search(r'Mass ~([\d.]+)', x['rest']); p['mass'] = float(m.group(1)) if m else 4
        g = re.search(r'Label ~([^~]+?) Kind ~(\w+)', x['rest'])
        if g:
            p['name'] = g.group(1).strip().capitalize()
            kind = g.group(2)
            tags = []
            if kind in ('vine', 'root'): tags.append('living')
            if re.search(r'Role ~spanAnchor', x['rest']): tags.append('anchor')
            p['tags'] = tags
            hint = re.search(r'Next Hint ~(.*?) Label', x['rest'])
            if hint and hint.group(1).strip(): p['nextHint'] = hint.group(1).strip()
        elif p['body'] != 'none':
            p['tags'] = ['nograft']
        p['_sid'] = x['id']; p['_src'] = x
        pieces.append(p)
    # attach parts to dynamic owners, in the owner's local frame
    import numpy as np
    def qinv(q): return [-q[0], -q[1], -q[2], q[3]]
    def qmul(a, b):
        ax, ay, az, aw = a; bx, by, bz, bw = b
        return [aw*bx + ax*bw + ay*bz - az*by, aw*by - ax*bz + ay*bw + az*bx, aw*bz + ax*by - ay*bx + az*bw, aw*bw - ax*bx - ay*by - az*bz]
    def qrot(q, v):
        x, y, z, w = q; u = np.array([x, y, z]); v = np.array(v, float)
        return (v + 2*np.cross(u, np.cross(u, v) + w*v)).tolist()
    for p in pieces:
        sid = p.get('_sid')
        if sid in parts_of:
            owner = byid[sid]; oq = owner['three']['q']; ot = owner['three']['t']
            p['parts'] = []
            for x, part in parts_of[sid]:
                lt = qrot(qinv(oq), [x['three']['t'][i] - ot[i] for i in range(3)])
                lq = qmul(qinv(oq), x['three']['q'])
                p['parts'].append({'shape': part['shape'], 'pos': fmt(lt), 'size': part['size'], 'rot': fmt(quat_to_euler_xyz(lq), 4), 'tint': part['tint'], 'texture': part['texture']})
    # hanging span chains: each segment's hanging pose and taut pose, and each piece's place on its segment
    chains = []
    for sp in d:
        if 'GraftSpan Seg Length' not in sp['rest']: continue
        # segments: the span's children that carry pieces (row order is segment order)
        segs = [c for c in children.get(sp['id'], []) if children.get(c['id'])]
        L = float(re.search(r'Seg Length ~([\d.]+)', sp['rest']).group(1))
        piv = sp['three']['t']; pq = sp['three']['q']
        seginfo = []
        for i, sg in enumerate(segs):
            # taut: laid flat along the span's own -z (Spark), i.e. its local seg place with angle 0
            tq = None
            from parse import euler_unity_to_quat
            ql = euler_unity_to_quat(0, 180, 0)
            sw = qmul(sp['world']['q'], ql)
            tq3 = [-sw[0], -sw[1], sw[2], sw[3]]
            local = [0, 0, -L * (i + 0.5)]
            wt = qrot(sp['world']['q'], local)
            tt3 = [sp['world']['t'][0] + wt[0], sp['world']['t'][1] + wt[1], -(sp['world']['t'][2] + wt[2])]
            hang = {'t': fmt(sg['three']['t']), 'q': fmt(sg['three']['q'], 5)}
            if mapping.get('hangFromScript'):
                # GraftSpan.lua place(): segments hang at HANG angles from the pivot, in the span's frame
                HANG = [-85, -85, -85, -85, -85, -18, 0, 8]
                py = pz = 0.0
                for j in range(i + 1):
                    th = math.radians(HANG[j] if j < len(HANG) else 0)
                    dy, dz = math.sin(th), -math.cos(th)
                    if j == i: lp = [0, py + dy * L * 0.5, pz + dz * L * 0.5]
                    py += dy * L; pz += dz * L
                lq = qmul(sp['world']['q'], euler_unity_to_quat(-(HANG[i] if i < len(HANG) else 0), 180, 0))
                wt = qrot(sp['world']['q'], lp)
                ww = [sp['world']['t'][k] + wt[k] for k in range(3)]
                hang = {'t': fmt([ww[0], ww[1], -ww[2]]), 'q': fmt([-lq[0], -lq[1], lq[2], lq[3]], 5)}
            seginfo.append({'hang': hang, 'taut': {'t': fmt(tt3), 'q': fmt(tq3, 5)}})
        chains.append({'span': sp['name'], 'segments': seginfo, 'pullTime': 1.8})
        for i, sg in enumerate(segs):
            stack = [sg['id']]
            while stack:
                cid = stack.pop()
                for c in children.get(cid, []):
                    stack.append(c['id'])
                    for p in pieces:
                        if p.get('_sid') == c['id']:
                            gq, gt = sg['three']['q'], sg['three']['t']
                            lt = qrot(qinv(gq), [c['three']['t'][k] - gt[k] for k in range(3)])
                            lq = qmul(qinv(gq), c['three']['q'])
                            p['chain'] = {'index': i, 't': fmt(lt), 'q': fmt(lq, 5)}
                            if mapping.get('hangFromScript'):
                                h = seginfo[i]['hang']
                                wt2 = qrot(h['q'], lt)
                                p['pos'] = fmt([h['t'][k] + wt2[k] for k in range(3)])
                                p['rot'] = fmt(quat_to_euler_xyz(qmul(h['q'], lq)), 4)
                            if p.get('body') == 'static' and 'Graftable' in c['rest']:
                                p['spanOf'] = mapping.get('chainSpan', {}).get(sp['name'])
                                p['name'] = 'Hanging span'; p['tags'] = ['living']
                            else:
                                p['body'] = 'none'
    # gameplay mapping
    seen = {}
    for p in pieces:
        seen[p['spark']] = seen.get(p['spark'], 0) + 1
        m = mapping.get('pieces', {}).get(f"{p['spark']}#{seen[p['spark']]}") or mapping.get('pieces', {}).get(p['spark'])
        if m:
            for k, v in m.items():
                if k == 'tags+': p['tags'] = list(dict.fromkeys(p.get('tags', []) + v))
                else: p[k] = v
    # visuals that belong to an interactive group (a pod, a bloom) go when it goes
    group_sids = {p['_sid'] for p in pieces if p.get('_sid') and (p.get('use') in ('pod', 'resin-bloom') or 'sap' in (p.get('tags') or []) or p.pop('owns', False))}
    for p in pieces:
        c = byid.get(p.get('_vsid') or '')
    for p in pieces:
        if p.get('body') == 'none' and p.get('_src'):
            a = byid.get(p['_src']['parent'])
            while a:
                if a['id'] in group_sids: p['_of'] = a['id']; break
                a = byid.get(a['parent'])
    for p in pieces:
        if p.get('id'): used_ids.add(p['id'])
    for p in pieces:
        p['id'] = p.pop('id', None) or uid(p['spark'])
        p.pop('_src', None)
        if p['id'] in used_ids and p['id'] != p['id']: pass
        used_ids.add(p['id'])
    sid2id = {p['_sid']: p['id'] for p in pieces if p.get('_sid')}
    for p in pieces:
        if p.get('_of'): p['of'] = sid2id.get(p.pop('_of'))
        p.pop('_sid', None)
    level = dict(mapping['level'])
    level['pieces'] = pieces + mapping.get('extra', [])
    level['lights'] = lights
    if chains: level['chains'] = chains
    with open(out_path, 'w') as f:
        f.write(header)
        f.write('export const %s = ' % mapping['export'])
        f.write(json.dumps(level, separators=(',', ':')))
        f.write(';\n')
    print(out_path, len(pieces), 'pieces', len(lights), 'lights')

if __name__ == '__main__':
    mapping = json.load(open(sys.argv[2]))
    build(sys.argv[1], mapping, sys.argv[3], open(sys.argv[4]).read() if len(sys.argv) > 4 else '')
