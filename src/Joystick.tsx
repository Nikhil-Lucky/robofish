import { useEffect, useRef } from 'react'
import type { PointerEvent } from 'react'
import { joystickVector } from './movement'
import type { JoystickInput } from './movement'

type Props = { value: JoystickInput; onChange: (value: JoystickInput) => void; disabled: boolean }
export default function Joystick({value,onChange,disabled}: Props) {
  const pointer = useRef<number | null>(null)
  useEffect(() => {
    function stop() { pointer.current = null; onChange({x:0,y:0}) }
    window.addEventListener('blur',stop)
    document.addEventListener('visibilitychange',stop)
    return () => { window.removeEventListener('blur',stop); document.removeEventListener('visibilitychange',stop) }
  },[onChange])
  function move(e: PointerEvent<HTMLDivElement>) {
    const bounds=e.currentTarget.getBoundingClientRect()
    onChange(joystickVector((e.clientX-bounds.left-bounds.width/2)/(bounds.width*.34),(bounds.top+bounds.height/2-e.clientY)/(bounds.height*.34)))
  }
  function release(e: PointerEvent<HTMLDivElement>) {
    if(pointer.current!==e.pointerId) return
    pointer.current=null
    onChange({x:0,y:0})
  }
  return <div className="joystick-area" aria-label="Touch movement joystick">
    <div className="joystick-ring" data-disabled={disabled} onPointerDown={e=>{if(disabled||pointer.current!==null||e.button!==0)return;e.preventDefault();pointer.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);move(e)}} onPointerMove={e=>{if(!disabled&&pointer.current===e.pointerId)move(e)}} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
      <span className="joy-n">↑</span><span className="joy-s">↓</span><span className="joy-w">‹</span><span className="joy-e">›</span>
      <div className="joystick-knob" style={{left:`${50+value.x*34}%`,top:`${50-value.y*34}%`}}/>
    </div>
  </div>
}
