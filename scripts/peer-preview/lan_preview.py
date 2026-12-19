from functools import partial
from http.server import ThreadingHTTPServer
from urllib.parse import urlsplit
import json,os,ipaddress
from offline_preview import Preview,respond,ROOT
from peer_service import PeerService
if os.environ.get('PETAL_ENABLE_LOCAL_PEER')!='yes':raise SystemExit('未开启单机临时中继。')
PEERS=PeerService()
class LocalPeer(Preview):
 def do_GET(self):
  if urlsplit(self.path).path=='/__petal_dev/peer-ready':return respond(self,{'ephemeralPeer':True})
  return super().do_GET()
 def do_POST(self):
  if urlsplit(self.path).path!='/__petal_dev/tide-peer':return super().do_POST()
  if self.headers.get('Origin')!='http://'+self.headers.get('Host','') or self.headers.get('Content-Type')!='application/json':return respond(self,{'ok':False},403)
  try:
   size=int(self.headers.get('Content-Length','0'))
   if not 0<size<=640:return respond(self,{'ok':False},413)
   d=json.loads(self.rfile.read(size))
  except (ValueError,UnicodeError):return respond(self,{'ok':False},400)
  st,result=PEERS.accept(d);return respond(self,result,st)
if __name__=='__main__':
 addr=ipaddress.IPv4Address(os.environ.get('PETAL_PRIVATE_PEER_BIND','127.0.0.1'))
 if not addr.is_loopback and not any(addr in ipaddress.IPv4Network(n) for n in ('10.0.0.0/8','172.16.0.0/12','192.168.0.0/16')):
  raise SystemExit('仅允许本机或显式选择的 RFC1918 私有 IPv4 地址。')
 srv=ThreadingHTTPServer((str(addr),0),partial(LocalPeer,directory=ROOT))
 print('http://'+str(addr)+':'+str(srv.server_port)+'/',flush=True)
 srv.serve_forever()
