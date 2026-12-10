import base64
import unittest
from unittest.mock import patch
import cv2
import numpy as np
from fastapi.testclient import TestClient
from backend.main import app
from backend.processor import decode_yolox

class BackendTests(unittest.TestCase):
    def setUp(self):
        self.client=TestClient(app)
        self.data=dict(environment='ocean',seconds=60,depth=9.2,speed=0,collected=12,total=48,battery=90,hull=100,nearest=10,closing_speed=0,nearby=0,ph=8.1,turbidity=10,temperature=24,oxygen=7)
    def test_health(self): self.assertEqual(self.client.get('/health').json()['status'],'online')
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
    def test_bad_frame(self):
        self.data['frame']='not-a-jpeg'; self.assertEqual(self.client.post('/analyze',json=self.data).status_code,422)
    def test_decoder(self):
        a=np.zeros((1,3549,85),np.float32); a[0,52*20+20,:4]=[.5,.5,2,2]; a[0,52*20+20,4]=.9; a[0,52*20+20,5+39]=.9
        r=decode_yolox(a,416,416); self.assertEqual(len(r),1); self.assertEqual(r[0]['label'],'bottle'); self.assertTrue(r[0]['candidate'])
if __name__=='__main__': unittest.main()
