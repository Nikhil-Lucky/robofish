import { MARINE_RADIUS, marineMovementSafe, type MarinePoint } from './marineSafety'
import type { LargeSpecies } from './largeMarine'

export type ThreatAnimal = { id:number; species:LargeSpecies; position:MarinePoint }
export type ThreatLevel = 'Low' | 'Medium' | 'High'
export type ThreatEvent = { seconds:number; message:string; level:ThreatLevel }
export type ThreatSnapshot = {
  level:ThreatLevel; nearest:number|null; species:LargeSpecies|null; nearby:number;
  health:number; encounters:number; highEncounters:number; retreats:number; returns:number;
  contacts:number; action:string; fieldActive:boolean; fieldActivations:number; fieldSeconds:number; lockdown:boolean; lockdowns:number; approachSpeed:number; impactSeconds:number|null; events:readonly ThreatEvent[]; emergency:boolean
}
// Clearance is from the conservative animal envelope to the robot hull.
const HULL = 2.5
const WATCH = 8, HIGH = 3.8, RELEASE = 5.5, RETURN_AFTER = 5
const dist=(a:MarinePoint,b:MarinePoint)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const gap=(p:MarinePoint,a:ThreatAnimal)=>dist(p,a.position)-(a.position.radius??0)-HULL
// Pure simulation: estimate relative velocity and time to a safety-envelope entry.
// Reject discontinuities such as reset/teleport. No physical electrical parameters.
export function predictApproach(relative:MarinePoint,previous:MarinePoint|undefined,radius:number,dt:number) {
  const none={closing:0,seconds:null as number|null,critical:false}
  if(!previous||dt<.001||dt>.25)return none
  const vx=(relative.x-previous.x)/dt,vy=(relative.y-previous.y)/dt,vz=(relative.z-previous.z)/dt
  const speed=Math.hypot(vx,vy,vz),d=Math.hypot(relative.x,relative.y,relative.z)
  if(speed<.001||speed>12||d<.001)return none
  const dot=relative.x*vx+relative.y*vy+relative.z*vz,closing=Math.max(0,-dot/d)
  const bound=radius+HULL+HIGH
  const discriminant=dot*dot-speed*speed*(d*d-bound*bound)
  const t=d<=bound?0:discriminant>=0?(-dot-Math.sqrt(discriminant))/(speed*speed):Infinity
  const critical=closing>=1.5&&dot<0&&t>=0&&t<=2
  return {closing,seconds:critical?t:null,critical}
}
export class ThreatProtection {
  private state:ThreatSnapshot = this.initial()
  private highFor=0
  private clearFor=0
  private activeEncounter=false
  private highCounted=false
  private retreatCounted=false
  private returnRequested=false
  private contactIds=new Set<number>()
  private previous=new Map<number,MarinePoint>()
  private lockdownCounted=false
  private initial():ThreatSnapshot {return {level:'Low',nearest:null,species:null,nearby:0,health:100,encounters:0,highEncounters:0,retreats:0,returns:0,contacts:0,action:'Monitoring',fieldActive:false,fieldActivations:0,fieldSeconds:0,lockdown:false,lockdowns:0,approachSpeed:0,impactSeconds:null,events:[],emergency:false}}
  reset(){this.state=this.initial();this.highFor=0;this.clearFor=0;this.activeEncounter=false;this.highCounted=false;this.retreatCounted=false;this.returnRequested=false;this.contactIds.clear();this.previous.clear();this.lockdownCounted=false}
  private log(seconds:number,message:string){this.state.events=[...this.state.events,{seconds, message,level:this.state.level}].slice(-120)}
  observe(robot:MarinePoint,animals:readonly ThreatAnimal[],dt:number,seconds:number,running:boolean,atDock:boolean,fieldAvailable=true){
    const sorted=animals.map(a=>{
      const relative={x:a.position.x-robot.x,y:a.position.y-robot.y,z:a.position.z-robot.z}
      const prediction=predictApproach(relative,this.previous.get(a.id),a.position.radius??0,dt)
      return {a,g:gap(robot,a),...prediction}
    }).sort((a,b)=>a.g-b.g)
    this.previous=new Map(animals.map(a=>[a.id,{x:a.position.x-robot.x,y:a.position.y-robot.y,z:a.position.z-robot.z}]))
    const predicted=sorted.filter(x=>x.critical).sort((a,b)=>(a.seconds??Infinity)-(b.seconds??Infinity))[0]
    this.state.approachSpeed=Math.max(0,...sorted.filter(x=>x.g<=WATCH+8).map(x=>x.closing))
    this.state.impactSeconds=predicted?.seconds??null
    const nearest=sorted[0]; const g=nearest?.g??Infinity
    this.state.nearby=sorted.filter(x=>x.g<=WATCH).length
    this.state.nearest=g<=WATCH||predicted?Math.max(0,g):null
    this.state.species=g<=WATCH||predicted?nearest.a.species:null
    const wasHigh=this.state.emergency
    const high=g<=HIGH||Boolean(predicted)||(wasHigh&&g<=RELEASE)
    this.state.level=high?'High':g<=WATCH?'Medium':'Low'
    this.state.emergency=high
    if(!running){this.state.action='Monitoring - paused';this.state.fieldActive=false;this.state.lockdown=false;this.previous.clear();return}
    const field=fieldAvailable&&!atDock&&high&&sorted.some(x=>x.a.species==='reef-shark'&&(x.g<=RELEASE||x.critical))
    if(field&&!this.state.fieldActive){this.state.fieldActivations++;this.log(seconds,'Simulated shark deterrent activated')}
    if(!field&&this.state.fieldActive)this.log(seconds,'Simulated deterrent deactivated')
    this.state.fieldActive=field
    if(field)this.state.fieldSeconds+=dt
    if(!high||atDock){this.state.lockdown=false;this.lockdownCounted=false}
    if(g<=WATCH||predicted){
      this.clearFor=0
      if(!this.activeEncounter){this.activeEncounter=true;this.state.encounters++;this.log(seconds,`Large marine life nearby: ${nearest.a.species}`)}
    }else{
      this.clearFor+=dt
      if(this.activeEncounter&&this.clearFor>=2){this.activeEncounter=false;this.highCounted=false;this.retreatCounted=false;this.returnRequested=false;this.log(seconds,'Marine encounter cleared')}
    }
    if(high){
      if(!this.highCounted){this.highCounted=true;this.state.highEncounters++;this.log(seconds,predicted?'Predicted rapid approach - emergency protection':'High risk - collection and normal movement suspended')}
      if(!atDock)this.highFor+=dt
    }else this.highFor=0
    const touching=new Set(sorted.filter(x=>x.g<=0).map(x=>x.a.id))
    for(const id of touching)if(!this.contactIds.has(id)){this.state.contacts++;this.log(seconds,'Simulated hull contact')}
    if(touching.size)this.state.health=Math.max(0,this.state.health-dt*8)
    this.contactIds=touching
    if(atDock&&!high&&!touching.size)this.state.health=Math.min(100,this.state.health+dt*15)
    this.state.action=atDock?(high?'Docked - safety hold':this.state.health<100?'Docked - hull recovery':'Docked - protected'):high?'Safety hold':this.state.level==='Medium'?'Monitoring nearby animal':'Monitoring'
  }
  get emergency(){return this.state.emergency}
  get canResume(){return !this.emergency&&this.state.health>=80}
  get needsReturn(){return !this.returnRequested&&(this.highFor>=RETURN_AFTER||this.state.health<=35)}
  markReturn(seconds:number){this.returnRequested=true;this.state.returns++;this.log(seconds,'Emergency return to dock requested')}
  get fieldActive(){return this.state.fieldActive}
  retreat(seconds:number,moved:boolean){
    this.state.lockdown=!moved
    this.state.action=moved?(this.state.fieldActive?'Deterrent active - emergency retreat':'Emergency retreat'):'Protective lockdown - no safe escape'
    if(moved&&!this.retreatCounted){this.retreatCounted=true;this.state.retreats++;this.log(seconds,'Safe retreat initiated')}
    if(!moved&&!this.lockdownCounted){this.lockdownCounted=true;this.state.lockdowns++;this.log(seconds,'Protective lockdown - collection retracted, propulsion held')}
  }
  returning(){if(!this.emergency)this.state.action='Emergency return to dock'}
  snapshot():ThreatSnapshot{return {...this.state}}
}
// Test multiple escape headings/depths and only move when the closest large
// animal clearance increases. Existing all-animal swept clearance still applies.
export function chooseRetreat(p:MarinePoint,animals:readonly ThreatAnimal[],all:readonly MarinePoint[],step:number,valid:(next:MarinePoint)=>boolean):MarinePoint|null {
  if(!animals.length||step<=0)return null
  const sorted=[...animals].sort((a,b)=>gap(p,a)-gap(p,b)), a=sorted[0].position
  const start=Math.min(...animals.map(x=>gap(p,x)))
  const heading=Math.atan2(p.x-a.x,p.z-a.z)
  let best:MarinePoint|null=null,bestGap=start+1e-6
  for(const delta of [0,Math.PI/6,-Math.PI/6,Math.PI/3,-Math.PI/3,Math.PI/2,-Math.PI/2,Math.PI])for(const pitch of [0,.5,-.5,Math.PI/2,-Math.PI/2]){
    const next={x:p.x+Math.sin(heading+delta)*Math.cos(pitch)*step,y:p.y+Math.sin(pitch)*step,z:p.z+Math.cos(heading+delta)*Math.cos(pitch)*step}
    const g=Math.min(...animals.map(x=>gap(next,x)))
    if(g>bestGap&&valid(next)&&marineMovementSafe(p,next,all,MARINE_RADIUS)){best=next;bestGap=g}
  }
  return best
}
