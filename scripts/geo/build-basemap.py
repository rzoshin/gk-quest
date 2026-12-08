# Builds content/geo/bd-districts.json from the bangladesh-geojson package (upazila polygons).
# Usage: python3 scripts/geo/build-basemap.py <bangladesh.geojson> content/geo/bd-districts.json
# Needs shapely.
import json, math, sys
from shapely.geometry import shape, mapping
from shapely.ops import unary_union
src = json.load(open(sys.argv[1]))
feats = [(f['properties'], shape(f['geometry']).buffer(0)) for f in src['features']]
assigned = {i: p['district_name'] for i, (p, g) in enumerate(feats) if p['district_name']}
# Upazila names repeat across districts (e.g. Sreepur), so the package's name match is
# sometimes wrong. Drop any match that touches no other upazila of the same district.
import collections
names = collections.Counter(p['source_name'] for p, g in feats)
for _ in range(3):
    bad = []
    for i, d in assigned.items():
        g = feats[i][1].buffer(1e-3)
        mates = [j for j, e in assigned.items() if e == d and j != i]
        if names[feats[i][0]['source_name']] > 1 and mates and not any(g.intersects(feats[j][1]) for j in mates): bad.append(i)
    print('dropped', [(feats[i][0]['source_name'], assigned[i]) for i in bad], file=sys.stderr)
    for i in bad: del assigned[i]
    if not bad: break
bn = {}
for p, g in feats:
    if p['district_name']: bn[p['district_name']] = p['district_bn_name']
for _ in range(20):
    todo = [i for i in range(len(feats)) if i not in assigned]
    if not todo: break
    for i in todo:
        g = feats[i][1]; best = None; bl = 0
        for j, d in assigned.items():
            h = feats[j][1]
            if not g.envelope.intersects(h.envelope): continue
            l = g.buffer(1e-4).intersection(h.buffer(1e-4)).area
            if l > bl: bl, best = l, d
        if best: assigned[i] = best
print('unassigned', [feats[i][0]['source_name'] for i in range(len(feats)) if i not in assigned], file=sys.stderr)
by = {}
for i, d in assigned.items(): by.setdefault(d, []).append(feats[i][1])
# projection: equirectangular around 23.7N; extended west to include West Bengal markers
lon0, lon1, lat0, lat1 = 86.9, 92.8, 20.4, 26.8
k = math.cos(math.radians(23.6))
W = 1000; sx = W / ((lon1 - lon0) * k); H = round((lat1 - lat0) * sx)
def P(lon, lat): return (round((lon - lon0) * k * sx, 1), round((lat1 - lat) * sx, 1))
def path(geom):
    out = []
    polys = [geom] if geom.geom_type == 'Polygon' else list(geom.geoms)
    for poly in polys:
        if poly.area < 2e-4: continue
        for ring in [poly.exterior]:
            pts = [P(*c) for c in ring.coords]
            ded = [pts[0]] + [q for a, q in zip(pts, pts[1:]) if q != a]
            out.append('M' + 'L'.join(f'{x:g},{y:g}' for x, y in ded) + 'Z')
    return ''.join(out)
districts = {}
for d, gs in sorted(by.items()):
    u = unary_union(gs).simplify(0.006, preserve_topology=True)
    c = u.representative_point()
    districts[d] = {'bn': bn.get(d, d), 'd': path(u), 'c': P(c.x, c.y)}
country = unary_union([g for gs in by.values() for g in gs]).simplify(0.006)
out = {'attribution': 'Boundaries © geoBoundaries (geoboundaries.org), CC BY 4.0; via the bangladesh-geojson package (ODbL). Simplified.',
       'projection': {'lon0': lon0, 'lat1': lat1, 'k': k, 'scale': sx}, 'width': W, 'height': H,
       'country': path(country), 'districts': districts}
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(districts), W, H, file=sys.stderr)
