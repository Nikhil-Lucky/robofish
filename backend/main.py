"""Stateless Python API; browser remains authoritative for simulation control."""
import os
import platform
from threading import BoundedSemaphore
from time import perf_counter
from datetime import datetime, timezone
from typing import Literal
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, ConfigDict
from .processor import process_image, model_status
from .public_guard import PublicGuard
from cv2 import __version__ as _opencv_version


API_VERSION='1.5'
app=FastAPI(title='RoboFish Python Service',version=API_VERSION)
origins=[x.strip() for x in os.getenv('ROBOFISH_ORIGINS','').split(',') if x.strip()]
public=os.getenv('ROBOFISH_PUBLIC','0')=='1'
app.add_middleware(PublicGuard,origins=origins,public=public)
if origins:
    app.add_middleware(CORSMiddleware,allow_origins=origins,allow_methods=['GET','POST'],allow_headers=['Content-Type'])
slots=BoundedSemaphore(1)

class Reading(BaseModel):
    model_config=ConfigDict(allow_inf_nan=False,extra='forbid')
    environment: Literal['ocean','river','lake']
    seconds: float=Field(ge=0,le=1e8)
    depth: float=Field(ge=0,le=20)
    speed: float=Field(ge=0,le=100)
    collected: int=Field(ge=0,le=10000)
    total: int=Field(ge=1,le=10000)
    battery: float=Field(ge=0,le=100)
    hull: float=Field(ge=0,le=100)
    nearest: float|None=Field(default=None,ge=0,le=1000)
    closing_speed: float=Field(ge=0,le=100)
    impact_seconds: float|None=Field(default=None,ge=0,le=1000)
    nearby: int=Field(ge=0,le=10000)
    ph: float|None=Field(default=None,ge=0,le=14)
    turbidity: float|None=Field(default=None,ge=0,le=10000)
    temperature: float|None=Field(default=None,ge=-10,le=100)
    oxygen: float|None=Field(default=None,ge=0,le=100)
    frame: str|None=Field(default=None,max_length=470000)

@app.get('/health')
def health():
    return {'status':'online','api_version':API_VERSION,'capabilities':['camera_preview','stage_durations','detail_preserving_preview'],'service':'RoboFish Python','python':platform.python_version(),'model_status':model_status()}

@app.post('/analyze')
def analyze(data:Reading):
    if data.collected>data.total: raise HTTPException(422,'Collected count exceeds total')
    if not slots.acquire(blocking=False): raise HTTPException(503,'Python processor busy; retry later')
    start=perf_counter(); stages=[]
    previous=0.0
    def stage(name,detail,duration=None,outcome='complete',elapsed_at=None):
        nonlocal previous
        elapsed=round((perf_counter()-start)*1000 if elapsed_at is None else elapsed_at,2)
        duration=round(max(0,elapsed-previous) if duration is None else duration,2)
        stages.append({'name':name,'detail':detail,'elapsed_ms':elapsed,'duration_ms':duration,'outcome':outcome})
        previous=elapsed
    try:
        stage('Telemetry validation',f'{data.environment} · virtual sensor payload accepted')
        risk='High' if (data.nearest is not None and data.nearest<=3.8) or (data.impact_seconds is not None and data.impact_seconds<=2 and data.closing_speed>=1.5) else 'Medium' if data.nearest is not None and data.nearest<=8 else 'Low'
        advisory='Emergency docking recommended' if data.hull<=35 or data.battery<=30 else 'Protective hold / safe retreat' if risk=='High' else 'Monitor nearby marine life' if risk=='Medium' else 'Continue mission'
        stage('Threat assessment',f'{risk} · {advisory}')
        water={'ph':data.ph,'turbidity':data.turbidity,'temperature':data.temperature,'oxygen':data.oxygen,'source':'virtual sensors'}
        stage('Water readings',f'{sum(v is not None for v in (data.ph,data.turbidity,data.temperature,data.oxygen))}/4 readings received')
        completion=round(100*data.collected/data.total,2)
        per_minute=round(data.collected*60/data.seconds,2) if data.seconds>0 else 0
        stage('Mission statistics',f'{data.collected}/{data.total} collected · {completion}%')
        image=None
        if data.frame:
            image_start=(perf_counter()-start)*1000
            try: image=process_image(data.frame)
            except ValueError as exc: raise HTTPException(422,str(exc)) from exc
            stage('OpenCV processing',f'{image["width"]} × {image["height"]} · detail-preserving LAB contrast / light sharpening',image['image_ms'],elapsed_at=image_start+image['image_ms'])
            stage('YOLOX inference',f'{len(image["detections"])} detections · CPU inference + decoding {image["inference_ms"]} ms' if image['model_status']=='ready' else f'Model {image["model_status"]}; no valid inference result',image['inference_pipeline_ms'],'complete' if image['model_status']=='ready' else 'unavailable',elapsed_at=image_start+image['image_ms']+image['inference_pipeline_ms'])
            stage('Preview encoding','Processed JPEG' if image['preview_jpeg'] else 'Preview unavailable',image['preview_ms'],'complete' if image['preview_jpeg'] else 'unavailable')
        else:
            stage('Camera processing','No frame supplied',0,'skipped')
        return {'api_version':API_VERSION,'request_id':str(uuid4()),'timestamp':datetime.now(timezone.utc).isoformat(),'elapsed_ms':round((perf_counter()-start)*1000,2),'runtime':{'python':platform.python_version(),'opencv':_opencv_version,'device':'CPU'},'risk':risk,'advisory':advisory,'completion':completion,'items_per_minute':per_minute,'water':water,'image':image,'stages':stages,'model_status':model_status(),'source':'Python FastAPI / simulation inputs; advisory only'}
    finally:
        slots.release()
