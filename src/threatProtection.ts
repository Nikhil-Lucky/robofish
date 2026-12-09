import { MARINE_RADIUS, marineMovementSafe, type MarinePoint } from './marineSafety'
import type { LargeSpecies } from './largeMarine'

export type ThreatAnimal = { id:number; species:LargeSpecies; position:MarinePoint }
export type ThreatLevel = 'Low' | 'Medium' | 'High'
export type ThreatEvent = { seconds:number; message:string; level:ThreatLevel }
export type ThreatSnapshot = {
  level:ThreatLevel; nearest:number|null; species:LargeSpecies|null; nearby:number;
  health:number; encounters:number; highEncounters:number; retreats:number; returns:number;
  contacts:number; action:string; events:readonly ThreatEvent[]; emergency:boolean
}
// Clearance is from the conservative animal envelope to the robot hull.
const HULL = 2.5
const WATCH = 8, HIGH = 3.8, RELEASE = 5.5, RETURN_AFTER = 5
const dist=(a:MarinePoint,b:MarinePoint)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const gap=(p:MarinePoint,a:ThreatAnimal)=>dist(p,a.position)-(a.position.radius??0)-HULL
export class ThreatProtection {
  private state:ThreatSnapshot = this.initial()
  private highFor=0
  private clearFor=0
  private activeEncounter=false
  private highCounted=false
  private retreatCounted=false
  private returnRequested=false
  private contactIds=new Set<number>()
  private initial():ThreatSnapshot {return {level:'Low',nearest:null,species:null,nearby:0,health:100,encounters:0,highEncounters:0,retreats:0,returns:0,contacts:0,action:'Monitoring',events:[],emergency:false}}
  reset(){this.state=this.initial();this.highFor=0;this.clearFor=0;this.activeEncounter=false;this.highCounted=false;this.retreatCounted=false;this.returnRequested=false;this.contactIds.clear()}
  private log(seconds:number,message:string){this.state.events=[...this.state.events,{seconds, message,level:this.state.level}].slice(-120)}
  observe(robot:MarinePoint,animals:readonly ThreatAnimal[],dt:number,seconds:number,running:boolean,atDock:boolean){
    const sorted=animals.map(a=>({a,g:gap(robot,a)})).sort((a,b)=>a.g-b.g)
    const nearest=sorted[0]; const g=nearest?.g??Infinity
    this.state.nearby=sorted.filter(x=>x.g<=WATCH).length
    this.state.nearest=g<=WATCH?Math.max(0,g):null
    this.state.species=g<=WATCH?nearest.a.species:null
    const wasHigh=this.state.emergency
    const high=g<=HIGH||(wasHigh&&g<=RELEASE)
    this.state.level=high?'High':g<=WATCH?'Medium':'Low'
    this.state.emergency=high
    if(!running){this.state.action='Monitoring - paused';return}
    if(g<=WATCH){
      this.clearFor=0
      if(!this.activeEncounter){this.activeEncounter=true;this.state.encounters++;this.log(seconds,`Large marine life nearby: ${nearest.a.species}`)}
    }else{
      this.clearFor+=dt
      if(this.activeEncounter&&this.clearFor>=2){this.activeEncounter=false;this.highCounted=false;this.retreatCounted=false;this.returnRequested=false;this.log(seconds,'Marine encounter cleared')}
    }
    if(high){
      if(!this.highCounted){this.highCounted=true;this.state.highEncounters++;this.log(seconds,'High risk - collection and normal movement suspended')}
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
  retreat(seconds:number,moved:boolean){this.state.action=moved?'Emergency retreat':'Safety hold - no safe escape';if(moved&&!this.retreatCounted){this.retreatCounted=true;this.state.retreats++;this.log(seconds,'Safe retreat initiated')}}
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
