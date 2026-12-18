from secrets import compare_digest
from hashlib import sha256
from threading import Lock
from time import monotonic
import re
ROOM=re.compile(r'[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{26}',re.ASCII)
USER=re.compile(r'[A-Za-z0-9-]{5,96}',re.ASCII)
def safe(x,p):
 return isinstance(x,str) and p.fullmatch(x) is not None
class PeerService:
 def __init__(self,limit=32,clock=monotonic):
  self.rooms={};self.clock=clock;self.limit=limit;self.lock=Lock()
 def accept(self,v):
  if not isinstance(v,dict) or not safe(v.get('room'),ROOM) or not safe(v.get('id'),USER):return 400,{'ok':False}
  room,uid=v['room'],v['id'];closing=v.get('close') is True
  if not closing and (type(v.get('seq')) is not int or not 0<=v['seq']<=9007199254740991 or v.get('site') not in (None,'left','right')):return 400,{'ok':False}
  t=self.clock()
  with self.lock:
   for ref in list(self.rooms):
    d=self.rooms[ref]
    for key in list(d):
     if t-d[key]['time']>2.2:del d[key]
    if not d:del self.rooms[ref]
   d=self.rooms.get(room)
   if not d and closing:return 200,{'ok':True,'peer':None}
   if d is None:
    if len(self.rooms)>=self.limit:return 503,{'ok':False}
    d={};self.rooms[room]=d
   if closing:
    d.pop(uid,None);return 200,{'ok':True,'peer':None}
   if uid not in d and len(d)>=2:return 409,{'ok':False}
   own=d.get(uid)
   if own is not None and v['seq']<=own['seq']:return 409,{'ok':False}
   d[uid]={'time':t,'seq':v['seq'],'site':v.get('site')}
   other=next(((k,value) for k,value in d.items() if not compare_digest(k,uid) and t-value['time']<1.3),None)
   return 200,{'ok':True,'peer':{'id':sha256(other[0].encode('ascii')).hexdigest()[:32],'seq':other[1]['seq'],'site':other[1]['site']} if other else None}
