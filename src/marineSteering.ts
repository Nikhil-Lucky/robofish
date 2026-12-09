import { wrapAngle } from './navigation'
import { MARINE_RADIUS, ARM_RADIUS, marineMovementSafe, nearestOnSegment, type MarinePoint } from './marineSafety'
import { MARINE_BOUND, validMarinePosition } from './marineSpawn'
import { largePositionValid } from './largeMarine'
import { RISER } from './dockMechanism'
import type { Rock } from './worldLayout'

const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v))
const distance=(a:MarinePoint,b:MarinePoint)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const headingTo=(a:MarinePoint,b:MarinePoint)=>Math.atan2(b.x-a.x,b.z-a.z)
export type SwimState = { heading:number; pitch:number; goal:MarinePoint|null; blockedFor:number; retryFor:number }
export function newSwimState(heading:number): SwimState {
  return {heading,pitch:0,goal:null,blockedFor:0,retryFor:0}
}
function valid(p:MarinePoint,rocks:readonly Rock[],radius:number) {
  return radius ? largePositionValid(p,rocks,radius) : validMarinePosition(p.x,p.y,p.z,rocks)
}
// Reject the entire route, not just the destination. Rock/pipe tests use the
// same conservative bounds as spawning; rectangular/depth bounds are convex.
export function marinePathClear(a:MarinePoint,b:MarinePoint,rocks:readonly Rock[],radius:number) {
  if(!valid(a,rocks,radius)||!valid(b,rocks,radius))return false
  const a2={x:a.x,y:0,z:a.z},b2={x:b.x,y:0,z:b.z},pipe={x:RISER.x,y:0,z:RISER.z}
  if(distance(nearestOnSegment(a2,b2,pipe),pipe)<=RISER.radius+.9+radius)return false
  for(const [x,z,r] of rocks) {
    const centre={x,y:r*.48,z}
    if(distance(nearestOnSegment(a,b,centre),centre)<=r*1.45+.9+radius)return false
  }
  return true
}
function safeAgainst(a:MarinePoint,b:MarinePoint,robot:MarinePoint,radius:number,arm?:MarinePoint) {
  if(!marineMovementSafe(a,b,[robot],MARINE_RADIUS+radius))return false
  return !arm || marineMovementSafe(a,b,[arm],ARM_RADIUS+radius)
}
export function chooseMarineGoal(p:MarinePoint,heading:number,radius:number,rocks:readonly Rock[],robot:MarinePoint,random:()=>number,threat?:MarinePoint,arm?:MarinePoint):MarinePoint|null {
  const low=Math.max(1.9,radius+.5), high=Math.min(9.3,11.5-radius)
  const away=threat?headingTo(threat,p):heading
  const preferred=away+(threat?0:(random()-.5)*1.3)
  const side=random()<.5?1:-1
  // Prefer long, forward, traversable legs. A deterministic angular sweep and
  // shorter escape legs prevent repeatedly selecting a point behind a rock.
  for(const length of [19+random()*13,12,6,3]) {
    for(let i=0;i<24;i++) {
      const angle=preferred+(i===0?0:Math.ceil(i/2)*Math.PI/12*(i%2?side:-side))
      const y=clamp(p.y+(random()-.5)*Math.min(2.4,length*.26),low,high)
      const b={x:p.x+Math.sin(angle)*length,y,z:p.z+Math.cos(angle)*length}
      if(Math.abs(b.x)>=MARINE_BOUND-radius||Math.abs(b.z)>=MARINE_BOUND-radius)continue
      if(threat&&distance(b,threat)<distance(p,threat)+Math.min(1,length*.25))continue
      if(marinePathClear(p,b,rocks,radius)&&safeAgainst(p,b,robot,radius,arm))return b
    }
  }
  return null
}

// Smooth angular motion, persistent waypoints, and forward travel only once
// aligned. No repulsive-vector cancellation or per-frame random goal changes.
export function advanceMarineSwimmer(state:SwimState,p:MarinePoint,dt:number,speed:number,radius:number,rocks:readonly Rock[],robot:MarinePoint,random:()=>number,pickup?:MarinePoint,deterrent=false) {
  if(dt<=0)return {position:p,turn:0}
  const threat=pickup?nearestOnSegment(robot,pickup,p):robot
  const arm=pickup?threat:undefined
  const nearby=distance(p,threat)<5.2+radius || distance(p,robot)<(deterrent?14:5.2)+radius
  const retreatFrom=distance(p,threat)<=distance(p,robot)?threat:robot
  const goalUnsafe=state.goal!==null&&nearby&&(!safeAgainst(p,state.goal,robot,radius,arm)||distance(state.goal,retreatFrom)<distance(p,retreatFrom)+.8)
  if(goalUnsafe){state.goal=null;state.blockedFor=0}
  if(state.goal&&distance(p,state.goal)<1.25){state.goal=null;state.retryFor=0;state.blockedFor=0}
  state.retryFor=Math.max(0,state.retryFor-dt)
  if(!state.goal&&state.retryFor===0){
    state.goal=chooseMarineGoal(p,state.heading,radius,rocks,robot,random,nearby?retreatFrom:undefined,arm)
    state.retryFor=state.goal ? .65 : 1
  }
  if(!state.goal)return {position:p,turn:0}
  const goal=state.goal
  const delta=wrapAngle(headingTo(p,goal)-state.heading)
  const maxTurn=(radius?.46:.82)*dt
  const turn=clamp(delta,-maxTurn,maxTurn)
  state.heading=wrapAngle(state.heading+turn)
  const error=wrapAngle(headingTo(p,goal)-state.heading)
  const horizontal=Math.hypot(goal.x-p.x,goal.z-p.z)
  const pitchTarget=clamp(Math.atan2(goal.y-p.y,Math.max(.1,horizontal)),-.24,.24)
  state.pitch+=(pitchTarget-state.pitch)*Math.min(1,dt*2.4)
  // Slow to a hold during major turns, instead of swimming in tight circles.
  if(Math.abs(error)>.36)return {position:p,turn:delta}
  const v=(nearby?Math.max(speed,radius?2:1.65):speed)*Math.cos(error)
  const step=Math.min(v*dt,Math.max(0,distance(p,goal)-.5))
  const next={x:p.x+Math.sin(state.heading)*Math.cos(state.pitch)*step,y:clamp(p.y+Math.sin(state.pitch)*step,Math.max(1.9,radius+.5),Math.min(9.3,11.5-radius)),z:p.z+Math.cos(state.heading)*Math.cos(state.pitch)*step}
  if(marinePathClear(p,next,rocks,radius)&&safeAgainst(p,next,robot,radius,arm)) {
    state.blockedFor=0
    return {position:next,turn:delta}
  }
  state.blockedFor+=dt
  if(state.blockedFor>=1.2){state.goal=null;state.blockedFor=0;state.retryFor=.2}
  return {position:p,turn:delta}
}
