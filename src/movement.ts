export type Drive = 'forward' | 'reverse' | 'left' | 'right' | 'rise' | 'dive'

export type JoystickInput = { x: number; y: number }
const clampAxis = (n: number) => Math.max(-1,Math.min(1,Number.isFinite(n)?n:0))
export function joystickVector(x: number,y: number): JoystickInput {
  if(!Number.isFinite(x)||!Number.isFinite(y))return {x:0,y:0}
  const length=Math.hypot(x,y)
  if(length<.12)return {x:0,y:0}
  const magnitude=(Math.min(1,length)-.12)/.88
  return {x:x/length*magnitude,y:y/length*magnitude}
}
export function movementAxes(held: readonly Drive[], joystick: JoystickInput = {x:0,y:0}) {
  const has = (command: Drive) => Number(held.includes(command))
  const forward=clampAxis(has('forward')-has('reverse')+joystick.y)
  return {
    thrust: forward * (forward>=0?2.25:1.45),
    turn: clampAxis(has('left')-has('right')-joystick.x)*1.55,
    vertical: (has('rise') - has('dive')) * 1.3,
  }
}

export function updateHeld(current: readonly Drive[], command: Drive, pressed: boolean): Drive[] {
  return pressed ? current.includes(command) ? [...current] : [...current, command] : current.filter(key => key !== command)
}
