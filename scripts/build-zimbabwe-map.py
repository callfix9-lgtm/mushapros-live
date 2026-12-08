#!/usr/bin/env python3
"""Build same-origin, OSM-derived road cells. No customer information is used."""
import argparse
import collections
import json
import math
import pathlib
import shutil
import tempfile
from datetime import datetime, timezone

RANK = {
    'motorway':0,'trunk':0,'primary':1,'secondary':2,'tertiary':3,
    'unclassified':4,'residential':4,'living_street':4,'service':5,
    'track':6,'road':5,'motorway_link':1,'trunk_link':1,'primary_link':2,
    'secondary_link':3,'tertiary_link':4,'pedestrian':5,
}
PLACES = {'city','town','village','suburb','hamlet','locality','neighbourhood'}
def write(path, value):
    with path.open('w', encoding='utf-8') as f:
        json.dump(value,f,ensure_ascii=False,separators=(',',':'))
def rounded(p):
    return [round(p[0],5),round(p[1],5)]
def split_segment(a,b):
    """Break a segment at every 0.1-degree grid boundary, then index each part."""
    times={0.0,1.0}
    for u,v in zip(a,b):
        if u==v: continue
        for k in range(math.floor(min(u,v)*10)+1,math.ceil(max(u,v)*10)):
            t=(k/10-u)/(v-u)
            if 0<t<1: times.add(round(t,12))
    times=sorted(times)
    for t,s in zip(times,times[1:]):
        mid=(t+s)/2
        p=lambda x:(a[0]+(b[0]-a[0])*x,a[1]+(b[1]-a[1])*x)
        m=p(mid)
        yield (math.floor(m[0]*10),math.floor(m[1]*10)), rounded(p(t)),rounded(p(s))

def build(source,out):
    import osmium
    cells=collections.defaultdict(list)
    majors=[]; places=[]; road_count=0
    class Extract(osmium.SimpleHandler):
        def node(self,n):
            if n.tags.get('place') in PLACES and n.tags.get('name') and n.location.valid():
                places.append([n.tags['name'],round(n.location.lat,5),round(n.location.lon,5)])
        def way(self,w):
            nonlocal road_count
            rank=RANK.get(w.tags.get('highway'))
            if rank is None or len(w.nodes)<2:return
            if not all(n.location.valid() for n in w.nodes):return
            pts=[(n.lon,n.lat) for n in w.nodes]
            name=w.tags.get('name','')
            road_count+=1
            if rank<=2:
                stride=max(1,len(pts)//80)
                coarse=pts[::stride]
                if coarse[-1]!=pts[-1]:coarse.append(pts[-1])
                majors.append([rank,name,[rounded(p) for p in coarse]])
            last=None; part=[]
            def flush():
                if last is not None and len(part)>1:
                    cells[last].append([rank,name,part])
            for a,b in zip(pts,pts[1:]):
                for cell,p,q in split_segment(a,b):
                    if p==q:continue
                    if cell!=last or not part or part[-1]!=p:
                        flush();last=cell;part=[p,q]
                    else:part.append(q)
            flush()
    Extract().apply_file(str(source),locations=True,idx='flex_mem')
    if road_count<10000 or len(cells)<500 or len(places)<100:
        raise RuntimeError('Map extract incomplete; refusing to publish empty data')
    out.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='zw-map-') as tmp:
        stage=pathlib.Path(tmp)/'zimbabwe';stage.mkdir()
        ids=[]
        for (x,y),rows in sorted(cells.items()):
            key=f'{x}_{y}';ids.append(key);write(stage/(key+'.json'),rows)
        write(stage/'major.json',majors);write(stage/'places.json',places)
        write(stage/'manifest.json',{'cells':ids,'road_features':road_count,'clipped_segments':sum(map(len,cells.values())),'settlements':len(places),'source':source.name,'generated_utc':datetime.now(timezone.utc).isoformat(),'attribution':'© OpenStreetMap contributors · ODbL 1.0'})
        if out.exists():shutil.rmtree(out)
        shutil.copytree(stage,out)
    print(f'Zimbabwe road map: {road_count} roads, {len(cells)} cells, {len(places)} places')
def self_test():
    parts=list(split_segment((30.95,-17.85),(31.05,-17.75)))
    assert len(parts)==2,parts
    assert parts[0][2]==parts[1][1]
    assert parts[0][0]==(309,-179) and parts[1][0]==(310,-178),parts
    print('Grid split test passed')
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--source',type=pathlib.Path)
    parser.add_argument('--out',type=pathlib.Path,default=pathlib.Path('assets/maps/zimbabwe'))
    parser.add_argument('--self-test',action='store_true')
    a=parser.parse_args()
    if a.self_test:self_test()
    elif a.source:build(a.source,a.out)
    else:parser.error('--source required')
