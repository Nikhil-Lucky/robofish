import base64
import unittest
from unittest.mock import patch
import cv2
import numpy as np
from fastapi.testclient import TestClient
from backend.main import app
from backend.processor import decode_yolox, enhance, edge_energy

class BackendTests(unittest.TestCase):
    def setUp(self):
        self.client=TestClient(app)
        self.data=dict(environment='ocean',seconds=60,depth=9.2,speed=0,collected=12,total=48,battery=90,hull=100,nearest=10,closing_speed=0,nearby=0,ph=8.1,turbidity=10,temperature=24,oxygen=7)
    def test_health(self):
        health=self.client.get('/health').json()
        self.assertEqual(health['status'],'online'); self.assertEqual(health['api_version'],'1.5'); self.assertIn('camera_preview',health['capabilities'])
    def test_telemetry(self):
        r=self.client.post('/analyze',json=self.data); self.assertEqual(r.status_code,200); a=r.json(); self.assertEqual(a['completion'],25); self.assertEqual(a['items_per_minute'],12); self.assertEqual(a['risk'],'Low'); self.assertIsNone(a['image'])
    def test_threat(self):
        self.data.update(nearest=7,closing_speed=4,impact_seconds=1); self.assertEqual(self.client.post('/analyze',json=self.data).json()['risk'],'High')
    def test_invalid(self):
        self.data['battery']=101; self.assertEqual(self.client.post('/analyze',json=self.data).status_code,422)
    def test_image(self):
        img=np.zeros((80,100,3),np.uint8); img[:,50:]=200
        ok,jpg=cv2.imencode('.jpg',img); self.assertTrue(ok)
        self.data['frame']=base64.b64encode(jpg).decode()
        with patch('backend.processor.infer',return_value=('missing',[],0)):
            r=self.client.post('/analyze',json=self.data); self.assertEqual(r.status_code,200); a=r.json()['image']; self.assertEqual(a['width'],100); self.assertGreater(a['raw_edge_energy'],0); self.assertEqual(a['model_status'],'missing')
    def test_monitor_preview_and_stages(self):
        img=np.zeros((80,100,3),np.uint8); img[:,50:]=180
        ok,jpg=cv2.imencode('.jpg',img); self.assertTrue(ok)
        self.data['frame']=base64.b64encode(jpg).decode()
        box=dict(x=5.,y=6.,w=20.,h=30.,label='bottle',score=.8,candidate=True)
        with patch('backend.processor.infer',return_value=('ready',[box],4.2)):
            r=self.client.post('/analyze',json=self.data); self.assertEqual(r.status_code,200); a=r.json()
        self.assertEqual(a['api_version'],'1.5')
        out=a['image']; preview=cv2.imdecode(np.frombuffer(base64.b64decode(out['preview_jpeg']),np.uint8),cv2.IMREAD_COLOR)
        self.assertEqual(preview.shape,img.shape); self.assertEqual(out['detections'],[box]); self.assertEqual(out['inference_ms'],4.2)
        stages={x['name']:x for x in a['stages']}
        self.assertEqual(stages['OpenCV processing']['duration_ms'],out['image_ms'])
        self.assertEqual(stages['YOLOX inference']['outcome'],'complete'); self.assertEqual(stages['Preview encoding']['outcome'],'complete')
        self.assertTrue(all(x['duration_ms']>=0 for x in a['stages']))
        self.assertEqual(a['runtime']['device'],'CPU'); self.assertIn('python',a['runtime'])
        self.assertEqual(sorted(x['elapsed_ms'] for x in a['stages']),[x['elapsed_ms'] for x in a['stages']])
    def test_detailed_frame_preview(self):
        img=np.random.default_rng(38).integers(0,256,(720,1280,3),dtype=np.uint8)
        ok,jpg=cv2.imencode('.jpg',img,[cv2.IMWRITE_JPEG_QUALITY,35]); self.assertTrue(ok)
        self.data['frame']=base64.b64encode(jpg).decode()
        with patch('backend.processor.infer',return_value=('ready',[],4.2)):
            r=self.client.post('/analyze',json=self.data)
        self.assertEqual(r.status_code,200)
        out=r.json()['image']; encoded=base64.b64decode(out['preview_jpeg'])
        self.assertLessEqual(len(encoded),350000)
        preview=cv2.imdecode(np.frombuffer(encoded,np.uint8),cv2.IMREAD_COLOR)
        self.assertEqual(preview.shape,img.shape)
    def test_detail_preserving_camera(self):
        # Fine checker texture must remain visible after processing.
        yy,xx=np.indices((360,640))
        l=(110+20*((xx+yy)%2)).astype(np.uint8)
        frame=np.stack([l,l,l],axis=-1)
        out=enhance(frame)
        self.assertEqual(out.shape,frame.shape)
        self.assertGreaterEqual(edge_energy(out),edge_energy(frame)*.85)
        ok,jpg=cv2.imencode('.jpg',frame,[cv2.IMWRITE_JPEG_QUALITY,94]); self.assertTrue(ok)
        self.data['frame']=base64.b64encode(jpg).decode()
        with patch('backend.processor.infer',return_value=('ready',[],4.2)):
            r=self.client.post('/analyze',json=self.data)
        self.assertEqual(r.status_code,200)
        preview=cv2.imdecode(np.frombuffer(base64.b64decode(r.json()['image']['preview_jpeg']),np.uint8),cv2.IMREAD_COLOR)
        self.assertEqual(preview.shape,frame.shape)
        self.assertGreaterEqual(edge_energy(preview),edge_energy(frame)*.65)
    def test_monitor_skipped_camera(self):
        a=self.client.post('/analyze',json=self.data).json()
        self.assertIsNone(a['image']); self.assertEqual(a['stages'][-1]['outcome'],'skipped')
    def test_monitor_unavailable_model(self):
        ok,jpg=cv2.imencode('.jpg',np.zeros((20,20,3),np.uint8)); self.assertTrue(ok)
        self.data['frame']=base64.b64encode(jpg).decode()
        with patch('backend.processor.infer',return_value=('missing',[],0)):
            a=self.client.post('/analyze',json=self.data).json()
        self.assertEqual(a['image']['detections'],[]); self.assertEqual(next(x for x in a['stages'] if x['name']=='YOLOX inference')['outcome'],'unavailable')
    def test_bad_frame(self):
        self.data['frame']='not-a-jpeg'; self.assertEqual(self.client.post('/analyze',json=self.data).status_code,422)
    def test_decoder(self):
        a=np.zeros((1,3549,85),np.float32); a[0,52*20+20,:4]=[.5,.5,2,2]; a[0,52*20+20,4]=.9; a[0,52*20+20,5+39]=.9
        r=decode_yolox(a,416,416); self.assertEqual(len(r),1); self.assertEqual(r[0]['label'],'bottle'); self.assertTrue(r[0]['candidate'])

class PublicGuardTests(unittest.TestCase):
    def test_body_and_type_limits(self):
        client=TestClient(app)
        self.assertEqual(client.post('/analyze',content=b'x'*500001,headers={'Content-Type':'application/json'}).status_code,413)
        self.assertEqual(client.post('/analyze',content='x',headers={'Content-Type':'text/plain'}).status_code,415)
        self.assertEqual(client.post('/analyze',content=iter([b'x'*250001,b'x'*250001]),headers={'Content-Type':'application/json'}).status_code,413)
    def test_public_limits_and_cors(self):
        from fastapi import FastAPI
        from fastapi.middleware.cors import CORSMiddleware
        from backend.public_guard import PublicGuard
        demo=FastAPI()
        @demo.post('/analyze')
        def analyze(data:dict): return data
        origin='https://robofish.vercel.app'
        demo.add_middleware(PublicGuard,origins=[origin],public=True)
        demo.add_middleware(CORSMiddleware,allow_origins=[origin],allow_methods=['POST'],allow_headers=['Content-Type'])
        client=TestClient(demo)
        self.assertEqual(client.post('/analyze',json={},headers={'Origin':'https://wrong.example'}).status_code,403)
        self.assertEqual(client.options('/analyze',headers={'Origin':origin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type'}).status_code,200)
        for _ in range(3):
            response=client.post('/analyze',json={},headers={'Origin':origin})
            self.assertEqual(response.status_code,200)
            self.assertEqual(response.headers['access-control-allow-origin'],origin)
        response=client.post('/analyze',json={},headers={'Origin':origin})
        self.assertEqual(response.status_code,429)
        self.assertEqual(response.headers['access-control-allow-origin'],origin)

if __name__=='__main__': unittest.main()
