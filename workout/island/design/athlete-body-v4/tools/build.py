#!/usr/bin/env python3
"""CC0-1.0 original fictional athlete family. Offline, deterministic Python/NumPy.

Read-only use of the repository's CC0 v3 mesh primitives and canonical v22 bind.
Writes ONLY this new v4 package. No external assets, textures, codecs or tools.
"""
from pathlib import Path
import copy
import hashlib
import importlib.util
import json
import math
import struct
import sys
import numpy as np

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parents[1]
REPO = HERE.parents[3]
spec = importlib.util.spec_from_file_location('v4_readonly_primitives', HERE.parent / 'athlete-body-v3/tools/build.py')
v = importlib.util.module_from_spec(spec)
spec.loader.exec_module(v)
OUT = HERE / 'runtime'
HEIGHTS = {'soccer': 1.80, 'goalkeeper': 1.90, 'guard': 1.84, 'wing': 1.98, 'center': 2.12}
STYLES = ['buzz', 'crop', 'side-part', 'quiff', 'curls', 'afro', 'swept-back', 'bun']
QUALITY = 'full'
KEEPER = False

# v3 passed descending LEG and ARM keys into an ascending-only PCHIP.
# Sorting is required for anatomy rather than merely reducing a global scale.
_interpolate = v.interp_table
v.interp_table = lambda table, y: _interpolate(sorted(table, key=lambda row: row[0]), y)
v.LEG = [
    (.96, .093, .098, .000), (.86, .091, .095, .000),
    (.74, .080, .085, .001), (.62, .067, .073, .002),
    (.52, .052, .057, .004), (.47, .047, .053, .007),
    (.435, .046, .052, .009), (.40, .049, .055, .002),
    (.34, .057, .063, -.009), (.27, .051, .057, -.008),
    (.18, .035, .041, -.004), (.11, .027, .033, .000),
    (.06, .027, .033, .000),
]
v.ARM = [(1.405, .022, .025, 0), (1.395, .035, .039, 0),
         (1.385, .046, .049, 0), (1.31, .054, .056, 0),
         (1.25, .049, .051, .002), (1.18, .043, .046, .002),
         (1.10, .036, .039, .001), (1.04, .032, .035, 0),
         (.98, .036, .039, .002), (.90, .030, .034, .001),
         (.83, .024, .028, 0), (.785, .022, .026, 0)]
_loft = v.add_lofts
_head = v.head_surface
_tube = v.tube
_sport = v.Sport


class Sport(_sport):
    def __init__(self, name):
        super().__init__(name)
        self.num_front_h = .125 if name == 'hoops' else .105
        self.num_back_h = .145
        if name == 'hoops':
            self.shorts_hem = .575
            self.shorts_flare = .015


v.Sport = Sport


def loft(mesh, rings, n, region, weights, **kw):
    # The canonical shoulder pivot is at y=1.30. The old primitive's cap
    # reached 1.405 and stood free above the sloping torso like a pointed tab.
    # Refit the garment/body shoulder cap around that unchanged pivot.
    if rings and abs(abs(rings[0]['c'][0])-.162)<.001 and rings[0]['c'][1]>1.39:
        rings=copy.deepcopy(rings)
        for r in rings:
            x,y,z=r['c']
            if y>1.25:r['c']=(x,1.25+(y-1.25)*.58,z)
    # Tuck the separate shorts tubes into the pelvis. Their upper open rings
    # must be inside the continuous torso, rather than exposed at the waist.
    if rings and abs(abs(rings[0]['c'][0])-.10)<.001 and rings[0]['c'][1]>.95:
        rings=copy.deepcopy(rings)
        for r in rings:
            y=r['c'][1]
            if y>.86:
                t=min(1.,(y-.86)/.10)
                r['a']*=1-.73*t
                r['b']*=1-.55*t
    n = ({24: 16, 16: 12, 14: 10, 12: 8, 10: 8, 8: 6}.get(n, min(n, 12))
         if QUALITY == 'full' else min(n, 6))
    if QUALITY == 'lod' and len(rings) > 8:
        # Keep hem lips, knee, ankle, silhouette extrema; no triangle deletion.
        keep = {0, len(rings)-1}
        for i, r in enumerate(rings):
            if i % 2 == 0 or (i and abs(r['c'][1] - rings[i-1]['c'][1]) < .005):
                keep.add(i)
        rings = [r for i, r in enumerate(rings) if i in keep]
        # region callbacks index the original ring list. Translate back.
        ids = sorted(keep)
        reg0 = region
        region = lambda i, k, p: reg0(max(0, ids[i+1]-1), k, p)
    return _loft(mesh, rings, n, region, weights, **kw)


v.add_lofts = loft


def head(mesh, weights, **kw):
    cols = 20 if QUALITY == 'full' else 12
    vs = ([.035, .10, .19, .28, .36, .43, .50, .57, .65, .75, .86, .96]
          if QUALITY == 'full' else [.04, .17, .30, .43, .56, .70, .85, .96])
    return _head(mesh, weights, cols=cols, vs=vs)


v.head_surface = head


def face(mesh, hw, look):
    # Deliberately readable eye whites and eyebrows, attached to actual head.
    cy = v.HD['cy']
    for s in [-1, 1]:
        x = s * .035
        for rx, ry, dx, dy, reg, offset in [
            (.022, .015, 0, .002, v.R_EYE, .0020),
            (.0095, .011, 0, .001, v.R_IRIS, .0035),
            (.0055, .008, 0, .001, v.R_PUPIL, .0045),
            (.0030, .0030, -.003, .006, v.R_LIGHT, .0055),
        ]:
            pts = v.ellipse_pts(x+dx, cy+dy, rx, ry, 10 if QUALITY == 'full' else 6)
            v.decal_poly(mesh, pts, reg, hw, offset)
        path = [(s*.014, cy+.031), (s*.032, cy+.037), (s*.056, cy+.033)]
        v.decal_poly(mesh, v.stroke_pts(path, [.009, .010, .007]), v.R_HAIR, hw, .003)
    path = [(-.024, cy-.068), (0, cy-.073), (.024, cy-.068)]
    v.decal_poly(mesh, v.stroke_pts(path, [.007, .009, .007]), v.R_MOUTH, hw, .003)


v.face_features = face


def hand(mesh, side, glove_seg=100):
    x = .16*side
    bone = 'LeftHand' if side > 0 else 'RightHand'
    wf = lambda p: {bone: 1.0}
    size = 1.10 if KEEPER else 1.0
    def p(a, y, z):
        return np.array([x + a*side*size, .79+(y-.79)*size, z*size])
    rings = [dict(c=p(0,.802,0), a=.021*size,b=.027*size,n=2.4),
             dict(c=p(0,.76,0), a=.018*size,b=.039*size,n=2.7),
             dict(c=p(-.002,.712,0),a=.014*size,b=.041*size,n=2.8)]
    v.add_lofts(mesh,rings,8,lambda i,k,c:v.R_SKIN,wf,seg=100,cap_end=v.R_SKIN)
    for z, length in [(.033,.073),(.011,.083),(-.012,.077),(-.035,.060)]:
        # Four distinct fingers with open web spaces and a relaxed curl.
        pts = [p(-.002,.716,z), p(-.005,.716-length*.5,z*1.12),
               p(-.014,.716-length,z*1.22)]
        _tube(mesh,pts,[.0085*size,.0080*size,.0065*size],5 if QUALITY=='full' else 4,v.R_SKIN,wf,seg=100)
    _tube(mesh,[p(0,.760,.031),p(-.004,.735,.053),p(-.013,.708,.068)],
          [.011*size,.009*size,.007*size],6 if QUALITY=='full' else 4,v.R_SKIN,wf,seg=100)


v.hand = hand


def body(sport, quality, keeper=False):
    global QUALITY, KEEPER
    QUALITY, KEEPER = quality, keeper
    m, sp = v.build_body(sport)
    if sport == 'hoops':
        # Classify entire loft quads, not separate triangle centroids. Splitting
        # a uniform panel diagonally into skin/trim produced a torn saw edge.
        for i in range(0,m.torso_end,2):
            pair=m.T[i:i+2]
            ids=sorted({n for tri in pair for n in tri[:3]})
            x,y,z = np.mean([m.P[n] for n in ids],axis=0)
            r=pair[0][3]
            margin = float(v.pchip([1.15,1.22,1.28,1.33,1.4],[.205,.179,.157,.142,.120],y))
            neck = y>1.355 and abs(x)<.065
            if r==v.R_SHIRT and (abs(x)>margin or neck): r=v.R_SKIN
            elif r==v.R_SHIRT and (abs(abs(x)-margin)<.011 or (y>1.335 and abs(x)<.077)):r=v.R_TRIM
            for j,(a,b,c,_) in enumerate(pair):m.T[i+j]=(a,b,c,r)
    if keeper:
        # The larger rigid palm overlaps the blended wrist. Extend the glove
        # colour over the final complete forearm band, leaving a straight
        # cuff instead of exposing alternating skin wedges at that overlap.
        for i,(a,b,c,r) in enumerate(m.T):
            points=np.array([m.P[n] for n in (a,b,c)])
            if r==v.R_SKIN and points[:,1].min()>=.7849 and points[:,1].max()<=.8301:
                names={bone for n in (a,b,c) for bone in m.W[n]}
                if any('ForeArm' in name for name in names):m.T[i]=(a,b,c,v.R_TRIM)
    normals=m.normals()
    m.PN.update({i:n for i,n in enumerate(normals)})
    v.add_numbers(m,sp,16,(0,m.torso_end))
    return v.finalize(m,sp)


def morphs(data):
    p=data['pos']; result={}
    for name,amount in [('slim',-.15),('broad',.19),('athletic',.09)]:
        d=np.zeros_like(p)
        for i,(x,y,z) in enumerate(p):
            if y>1.445 or data['seg'][i]==100: continue
            joint=int(data['joints'][i,0]); bone=v.BONES[joint]
            if 'Foot' in bone: continue
            anchor=0.
            if 'Leg' in bone: anchor=math.copysign(.10,x)
            elif any(s in bone for s in ['Arm','Hand']):anchor=math.copysign(.162,x)
            # Preserve ankles and knee centres, allow calf/thigh volume changes.
            envelope=min(1.,max(0.,(y-.12)/.18)) if y<.50 else 1.
            if name=='athletic':envelope*=math.exp(-((y-.70)/.19)**2)+.6*math.exp(-((y-1.24)/.15)**2)
            d[i,0]=(x-anchor)*amount*envelope
            d[i,2]=z*amount*.75*envelope
        result[name]=d
    return result


def attributes(b,data,skinned=True):
    p=data['pos']; n=len(p); attrs={}
    for name,arr,ct,typ in [('POSITION',p,5126,'VEC3'),('NORMAL',data['nor'].astype(np.float32),5126,'VEC3'),('COLOR_0',data['col'],5126,'VEC3')]:
        attrs[name]=b.accessor(b.view(arr.tobytes(),target=34962),ct,n,typ,[p.min(0).tolist(),p.max(0).tolist()] if name=='POSITION' else None)
    if skinned:
        attrs['JOINTS_0']=b.accessor(b.view(data['joints'].tobytes(),target=34962),5121,n,'VEC4')
        attrs['WEIGHTS_0']=b.accessor(b.view(v.q8w(data['weights']).tobytes(),target=34962),5121,n,'VEC4',normalized=True)
        for name,key in [('_REGION','reg'),('_SEG','seg')]:
            pad=np.zeros((n,4),np.uint8);pad[:,0]=data[key]
            attrs[name]=b.accessor(b.view(pad.tobytes(),stride=4,target=34962),5121,n,'SCALAR')
    return attrs


def primitive(b,data,skinned=True):
    attrs=attributes(b,data,skinned)
    ia=b.accessor(b.view(data['idx'].astype(np.uint16).tobytes(),target=34963),5123,data['idx'].size,'SCALAR')
    prim={'attributes':attrs,'indices':ia,'material':0}
    if skinned:
        prim['targets']=[]
        for delta in morphs(data).values():
            a=b.accessor(b.view(delta.tobytes(),target=34962),5126,len(delta),'VEC3',[delta.min(0).tolist(),delta.max(0).tolist()])
            prim['targets'].append({'POSITION':a})
    return prim


def document(b,nodes,meshes,roots):
    return {'asset':{'version':'2.0','generator':'Original athlete-body-v4 offline CC0 builder','copyright':'CC0-1.0; fictional people and unbranded garments'},
            'scene':0,'scenes':[{'nodes':roots}],'nodes':nodes,'meshes':meshes,
            'materials':[{'name':'athlete_shared','pbrMetallicRoughness':{'baseColorFactor':[1,1,1,1],'metallicFactor':0,'roughnessFactor':.88}}],
            'accessors':b.acc,'bufferViews':b.views,'buffers':[{'byteLength':(len(b.data)+3)//4*4}]}


def write_body(role,full,lod,tmpl,ibm):
    b=v.Bin();nodes=copy.deepcopy(tmpl['nodes'][:19]);height=HEIGHTS[role]
    ymin=float(full['pos'][:,1].min());canon=float(full['pos'][:,1].max()-ymin)
    nodes[0]['scale']=[height/canon]*3;nodes[0]['translation']=[0,-ymin*height/canon,0]
    nodes[0]['extras']={'profile':role,'statureMeters':height,'canonicalBindUnchanged':True}
    meshes=[]
    for name,data in [('AthleteFull',full),('AthleteLOD',lod)]:
        meshes.append({'name':name,'primitives':[primitive(b,data)],'weights':[0,0,0],'extras':{'targetNames':['slim','broad','athletic'],'lod':len(meshes)}})
        nodes.append({'name':name,'mesh':len(meshes)-1,'skin':0})
    ibma=b.accessor(b.view(ibm),5126,18,'MAT4')
    j=document(b,nodes,meshes,[0,19,20]);j['skins']=[{'name':'canonical18','skeleton':1,'joints':list(range(1,19)),'inverseBindMatrices':ibma}]
    j['extras']={'license':'CC0-1.0','statureMeters':height,'canonicalFloorY':ymin,'canonicalHeightMeters':canon,'role':role}
    path=OUT/(role+'.glb');path.write_bytes(v.pack_glb(j,bytes(b.data)))
    return {'id':role,'path':'runtime/'+path.name,'heightMeters':height,'canonicalHeightMeters':canon,'canonicalFloorY':ymin,
            'fullTriangles':len(full['idx']),'lodTriangles':len(lod['idx']),'fullVertices':len(full['pos']),'lodVertices':len(lod['pos']),
            'bytes':path.stat().st_size,'sha256':hashlib.sha256(path.read_bytes()).hexdigest()}


def hair_mesh(style,lod=False):
    global QUALITY
    QUALITY='lod' if lod else 'full'
    m=v.Mesh();cols,rows=(12,3) if lod else (18,5)
    front,side,back={'buzz':(.74,.62,.50),'crop':(.69,.62,.48),'side-part':(.70,.60,.48),'quiff':(.73,.62,.48),'curls':(.69,.58,.42),'afro':(.68,.50,.30),'swept-back':(.77,.60,.40),'bun':(.76,.62,.50)}[style]
    thick={'buzz':.0045,'crop':.010,'side-part':.014,'quiff':.013,'curls':.019,'afro':.047,'swept-back':.014,'bun':.011}[style]
    grid=[];hw=lambda p:{'Head':1.0}
    for k in range(cols):
        th=2*math.pi*k/cols;a=abs((th+math.pi)%(2*math.pi)-math.pi)/math.pi
        line=front+(side-front)*v.smooth01(a*2) if a<.5 else side+(back-side)*v.smooth01((a-.5)*2)
        col=[]
        for r in range(rows+1):
            t=r/rows;vv=line+(.985-line)*t;p=v.head_pt(th,vv);normal=v.head_normal(th,vv)
            delta=.002+(thick-.002)*v.smooth01(t*1.6)
            if style in ['curls','afro']:delta+=.006*math.sin(th*7)*math.sin(vv*13)*v.smooth01(t*2)
            p=p+normal*delta
            if style=='quiff':p+=np.array([0,.025,.019])*v.gauss(((th+math.pi)%(2*math.pi)-math.pi)/.6)*t
            if style=='side-part':p+=np.array([.008,.006,.006])*max(0,math.sin(th))*t
            if style=='swept-back':p+=np.array([0,.004,-.014])*t
            col.append(m.vert(p,hw(p)))
        grid.append(col)
    for k in range(cols):
        for r in range(rows):
            a,b,c,d=grid[k][r],grid[(k+1)%cols][r],grid[(k+1)%cols][r+1],grid[k][r+1]
            m.tri(a,b,c,v.R_HAIR);m.tri(a,c,d,v.R_HAIR)
    top=m.vert([0,v.HD['cy']+v.HD['ry']+thick,.01],{'Head':1})
    for k in range(cols):m.tri(top,grid[(k+1)%cols][-1],grid[k][-1],v.R_HAIR)
    v.orient_tris(m,0,np.array([0,v.HD['cy'],.01]))
    if style=='bun':
        rings=[dict(c=(0,y,-.071),a=r,b=r,n=2) for y,r in [(1.715,.016),(1.74,.031),(1.765,.021),(1.777,.005)]]
        v.add_lofts(m,rings,8,lambda i,k,c:v.R_HAIR,hw,cap_start=v.R_HAIR,cap_end=v.R_HAIR)
    data=v.finalize(m,None);data['pos'][:,1]-=1.47
    return data


def write_hair():
    b=v.Bin();nodes=[];meshes=[];info=[]
    for style in STYLES:
        counts=[]
        for low in [False,True]:
            data=hair_mesh(style,low);name=style+('-lod' if low else '')
            meshes.append({'name':name,'primitives':[primitive(b,data,False)]})
            nodes.append({'name':name,'mesh':len(meshes)-1,'extras':{'attachmentBone':'Head','lod':int(low)}})
            counts.append(len(data['idx']))
        info.append({'id':style,'fullTriangles':counts[0],'lodTriangles':counts[1]})
    j=document(b,nodes,meshes,list(range(len(nodes))));path=OUT/'hair.glb';path.write_bytes(v.pack_glb(j,bytes(b.data)))
    return info


def main():
    OUT.mkdir(exist_ok=True);tmpl,ibm=v.read_template()
    models=[];geometries={}
    for role in HEIGHTS:
        sport='soccer' if role in ['soccer','goalkeeper'] else 'hoops'
        key=(sport,role=='goalkeeper')
        if key not in geometries:geometries[key]=(body(sport,'full',key[1]),body(sport,'lod',key[1]))
        full,lod=geometries[key];models.append(write_body(role,full,lod,tmpl,ibm))
    hair=write_hair();max_full=max(h['fullTriangles'] for h in hair);max_lod=max(h['lodTriangles'] for h in hair)
    for m in models:
        m['fullWithLargestHair']=m['fullTriangles']+max_full;m['lodWithLargestHair']=m['lodTriangles']+max_lod
        if m['fullWithLargestHair']>6000 or m['lodWithLargestHair']>2500:raise RuntimeError('Triangle budget '+str(m))
    canonical=json.loads((HERE.parent/'athlete-body-v2/body-manifest.json').read_text())['canonicalBones']
    manifest={'version':'athlete-body-v4','license':'CC0-1.0','sourceCommit':'6806a715a5507a62b6e07193e89c91b2519187be',
              'canonicalBones':canonical,'models':models,'hair':hair,'hairFile':'runtime/hair.glb','morphs':['slim','broad','athletic'],
              'regions':{str(k):i for i,k in enumerate(['skin','shirt','shorts','trim','shoe_upper','shoe_sole','eyes','hair','sock','iris','mouth','pupil','highlight','laces'])},
              'segEncoding':'1..42 front/back number segments; 100 palm and fingers','networkRequired':False,
              'anatomy':{'units':'canonical metres; multiply role height / canonicalHeightMeters','legRadiusTable':v.LEG,'eyeWidth':.044,'eyeHeight':.030},
              'runtimeDependencies':'existing local island/vendor and minigames canonical utilities; no downloaded assets'}
    (HERE/'body-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'models':models,'hair':hair},indent=2))


if __name__=='__main__':main()
