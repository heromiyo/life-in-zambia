# Packs CC0 models (mintdotgg/free-low-poly-models: Kenney, Quaternius and others, CC0)
# into one small file with colours in the vertices, and KayKit movements (CC0) into moves.json.
# Usage: python3 -I bake.py <free-low-poly-models dir> <kaykit dir> <out dir>
import json,struct,io,sys,os,numpy as np
from PIL import Image
R=sys.argv[1].rstrip('/')+'/glb/'; KK=sys.argv[2].rstrip('/'); OUT=sys.argv[3]
L='''office-building business-building commercial-building corner-building apartment-building city-apartment-building shop-building corner-shop-building shop house family-house little-house small-house-with-a-porch two-story-house suburban-house hospital church market-stand green-market-stall red-market-stall fruit-stand water-tower low-poly-savanna-acacia-tree broad-green-tree round-tree tree-with-a-full-crown palm bush street-light double-street-light billboard solar-panels taxi sedan suv truck delivery-van police-car van bench trash-can corn-plant ripe-corn-plant cow cute-chicken crate-of-potatoes stone-well bicycle generator-machine large-warehouse industrial-building wooden-cart clay-pot flatbed-truck city-bus traffic-cone wooden-crate village-house town-house tree airplane school bank football-goal'''.split()
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def load(p):
    b=open(p,'rb').read();n=struct.unpack('<I',b[12:16])[0];g=json.loads(b[20:20+n]);B=b[28+n:]
    def acc(i):
        a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];o=v.get('byteOffset',0)+a.get('byteOffset',0);t=CT[a['componentType']];c=NC[a['type']];s=v.get('byteStride',0);w=np.dtype(t).itemsize*c
        if s and s!=w:x=np.stack([np.frombuffer(B,t,c,o+k*s) for k in range(a['count'])])
        else:x=np.frombuffer(B,t,a['count']*c,o).reshape(-1,c)
        x=x.astype(np.float32)
        if a.get('normalized'):x/=np.iinfo(t).max
        return x
    def img(i):
        im=g['images'][g['textures'][i]['source']];v=g['bufferViews'][im['bufferView']];return np.asarray(Image.open(io.BytesIO(B[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']])).convert('RGB'))
    P,N,C,I=[],[],[],[];base=0;tx={}
    def mat(n):
        if 'matrix' in n:return np.array(n['matrix']).reshape(4,4).T
        M=np.eye(4);x,y,z,w=n.get('rotation',[0,0,0,1]);r=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])*np.array(n.get('scale',[1,1,1]));M[:3,:3]=r;M[:3,3]=n.get('translation',[0,0,0]);return M
    def walk(i,M):
        nonlocal base
        n=g['nodes'][i];M=M@mat(n)
        if 'mesh' in n:
            for pr in g['meshes'][n['mesh']]['primitives']:
                A=pr['attributes'];p=acc(A['POSITION']);nn=acc(A['NORMAL']) if 'NORMAL' in A else np.zeros_like(p)+[0,1,0]
                p=p@M[:3,:3].T+M[:3,3];nn=nn@np.linalg.inv(M[:3,:3]);nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9
                m=g['materials'][pr['material']] if 'material' in pr else {};q=m.get('pbrMetallicRoughness',{});f=np.array(q.get('baseColorFactor',[1,1,1,1])[:3]);c=np.tile(np.power(f,1/2.2)*255,(len(p),1))
                if 'baseColorTexture' in q and 'TEXCOORD_0' in A:
                    k=q['baseColorTexture']['index'];T=tx.setdefault(k,img(k));uv=acc(A['TEXCOORD_0'])%1;h,w=T.shape[:2];c=c*T[np.minimum((uv[:,1]*h).astype(int),h-1),np.minimum((uv[:,0]*w).astype(int),w-1)]/255
                if 'COLOR_0' in A:c=c*np.power(acc(A['COLOR_0'])[:,:3],1/2.2)
                ix=acc(pr['indices']).astype(int).ravel() if 'indices' in pr else np.arange(len(p))
                if np.linalg.det(M[:3,:3])<0:ix=ix.reshape(-1,3)[:,::-1].ravel()
                P.append(p);N.append(nn);C.append(c);I.append(ix+base);base+=len(p)
        for c in n.get('children',[]):walk(c,M)
    for r in g['scenes'][g.get('scene',0)]['nodes']:walk(r,np.eye(4))
    return map(np.concatenate,(P,N,C,I))
out=bytearray();idx={}
for n in L:
    if not os.path.exists(R+n+'.glb'):print('missing',n);continue
    try:p,nn,c,i=load(R+n+'.glb')
    except Exception as e:print('skip',n,repr(e));continue
    lo,hi=p.min(0),p.max(0);s=max(hi-lo)/65000;q=np.round((p-lo)/s).astype(np.uint16);k=np.concatenate([q,np.round(nn*127).astype(np.int8).view(np.uint8).astype(np.uint16),np.clip(c,0,255).astype(np.uint16)],1)
    u,inv=np.unique(k,axis=0,return_inverse=True);i=inv.ravel()[i]
    while len(out)%4:out.append(0)
    e=dict(o=len(out),v=len(u),i=len(i),s=float(s),lo=[round(float(x),4) for x in lo],hi=[round(float(x),4) for x in hi],w=int(len(u)>65535))
    out+=u[:,:3].astype('<u2').tobytes();out+=u[:,3:6].astype(np.uint8).tobytes();out+=u[:,6:9].astype(np.uint8).tobytes()
    while len(out)%4:out.append(0)
    e['io']=len(out);out+=i.astype('<u4' if e['w'] else '<u2').tobytes();idx[n]=e
h=json.dumps(idx,separators=(',',':')).encode();h+=b' '*(-len(h)%4)
open(OUT+'/city.bin','wb').write(struct.pack('<I',len(h))+h+out)
for n,e in idx.items():print(n,e['v'],e['i']//3,[round(e['hi'][k]-e['lo'][k],1) for k in range(3)],end=' | ')
A=KK+'/character-animations-1.1/Animations/gltf/Rig_Medium/'
want=dict(General=['Idle_A','Idle_B','Interact','PickUp'],MovementBasic=['Walking_A','Running_A','Jump_Full_Short'],Simulation=['Cheering','Waving','Sit_Chair_Idle','Sit_Floor_Idle'],Tools=['Working_A','Working_B','Pickaxing','Digging'])
an={};bones=None
for f,cl in want.items():
    b=open(f'{A}Rig_Medium_{f}.glb','rb').read();n=struct.unpack('<I',b[12:16])[0];g=json.loads(b[20:20+n]);B=b[28+n:]
    def acc(i):
        a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];c=NC[a['type']];x=np.frombuffer(B,CT[a['componentType']],a['count']*c,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,c).astype(float)
        if a['componentType']!=5126:x/=np.iinfo(CT[a['componentType']]).max
        return x
    if bones is None:bones=[dict(n=x.get('name'),r=[round(q,5) for q in x.get('rotation',[0,0,0,1])],t=[round(q,5) for q in x.get('translation',[0,0,0])],c=x.get('children',[])) for x in g['nodes']]
    for a in g['animations']:
        if a['name'] not in cl:continue
        T=max(float(acc(s['input'])[-1][0]) for s in a['samplers']);F=max(2,int(round(T*15))+1);ts=np.linspace(0,T,F);tr={}
        for ch in a['channels']:
            nd=g['nodes'][ch['target']['node']]['name'];pa=ch['target']['path'];s=a['samplers'][ch['sampler']]
            if pa=='rotation' or pa=='translation' and nd=='hips':
                k=acc(s['input'])[:,0];v=acc(s['output'])
                if s.get('interpolation')=='CUBICSPLINE':v=v.reshape(len(k),3,-1)[:,1]
                if pa=='rotation':
                    v=v.copy()
                    for j in range(1,len(v)):
                        if (v[j]*v[j-1]).sum()<0:v[j]*=-1
                o=np.stack([np.interp(ts,k,v[:,j]) for j in range(v.shape[1])],1)
                if pa=='rotation':o/=np.linalg.norm(o,axis=1,keepdims=True)
                if 'slot' in nd or 'toes' in nd:continue
                tr[nd+('.p' if pa=='translation' else '')]=np.round(o,3).ravel().tolist()
        an[a['name']]=dict(d=round(T,3),n=F,t=tr)
json.dump(dict(bones=bones,clips=an),open(OUT+'/moves.json','w'),separators=(',',':'))
print();print(sorted(an),{f:os.path.getsize(OUT+'/'+f) for f in('city.bin','moves.json')})
