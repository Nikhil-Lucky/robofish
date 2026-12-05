export type Drive = 'forward' | 'reverse' | 'left' | 'right' | 'rise' | 'dive'

export function movementAxes(held: readonly Drive[]) {
  const has = (command: Drive) => Number(held.includes(command))
  return {
    thrust: (has('forward') - has('reverse')) * (held.includes('forward') ? 2.25 : 1.45),
    turn: (has('left') - has('right')) * 1.55,
    vertical: (has('rise') - has('dive')) * 1.3,
  }
}

export function updateHeld(current: readonly Drive[], command: Drive, pressed: boolean): Drive[] {
  return pressed ? current.includes(command) ? [...current] : [...current, command] : current.filter(key => key !== command)
}
