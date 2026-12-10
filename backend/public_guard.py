"""Bound request size before JSON parsing and limit public demo traffic."""
import asyncio
from time import monotonic
from threading import Lock
from starlette.responses import JSONResponse

MAX_BODY = 500_000

class PublicGuard:
    def __init__(self, app, origins=(), public=False):
        self.app=app
        self.origins=set(origins)
        self.public=public
        self.tokens=3.0
        self.updated=monotonic()
        self.lock=Lock()
        self.inflight=0

    def admit(self):
        with self.lock:
            now=monotonic()
            self.tokens=min(3.0,self.tokens+(now-self.updated)*0.5)
            self.updated=now
            if self.tokens<1 or self.inflight>=2:
                return False
            self.tokens-=1
            self.inflight+=1
            return True

    async def __call__(self, scope, receive, send):
        if scope['type']!='http' or scope.get('path')!='/analyze' or scope.get('method')!='POST':
            return await self.app(scope,receive,send)
        async def reject(code,detail,headers=None):
            await JSONResponse({'detail':detail},status_code=code,headers=headers)(scope,receive,send)
        headers=dict(scope.get('headers',[]))
        origin=headers.get(b'origin',b'').decode('latin1')
        if self.public and origin and origin not in self.origins:
            return await reject(403,'Origin not permitted')
        if headers.get(b'content-type',b'').split(b';')[0].strip().lower()!=b'application/json':
            return await reject(415,'Expected application/json')
        length=headers.get(b'content-length')
        if length is not None:
            try: length=int(length)
            except ValueError: return await reject(400,'Invalid content length')
            if length<0: return await reject(400,'Invalid content length')
            if length>MAX_BODY: return await reject(413,'Request too large')
        if self.public and not self.admit():
            return await reject(429,'Demo busy; retry later',{'Retry-After':'10'})
        try:
            data=bytearray()
            try:
                async with asyncio.timeout(15):
                    while True:
                        msg=await receive()
                        if msg['type']=='http.disconnect': return
                        chunk=msg.get('body',b'')
                        if len(data)+len(chunk)>MAX_BODY:
                            return await reject(413,'Request too large')
                        data.extend(chunk)
                        if not msg.get('more_body',False): break
            except TimeoutError:
                return await reject(408,'Request body timeout')
            delivered=False
            async def replay():
                nonlocal delivered
                if delivered: return await receive()
                delivered=True
                return {'type':'http.request','body':bytes(data),'more_body':False}
            return await self.app(scope,replay,send)
        finally:
            if self.public:
                with self.lock: self.inflight-=1
