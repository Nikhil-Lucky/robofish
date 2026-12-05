import type { Point } from './navigation'

export type Waypoint = Point & { y?: number }
export type SpatialPoint = Point & { y: number }
export type SpatialObstacle = SpatialPoint & { radius: number }
export type VerticalConfig = { cruiseY: number; minY: number; maxY: number; obstacles: readonly SpatialObstacle[] }

// Obstacles already include the conservative robot hull radius and safety margin.
export function segmentSafe3D(a: SpatialPoint, b: SpatialPoint, config: VerticalConfig): boolean {
  if ([a,b].some(p=>p.y<config.minY-1e-8||p.y>config.maxY+1e-8)) return false
  const dx=b.x-a.x, dy=b.y-a.y, dz=b.z-a.z
  const length=dx*dx+dy*dy+dz*dz
  return config.obstacles.every(o=>{
    const t=length?Math.max(0,Math.min(1,((o.x-a.x)*dx+(o.y-a.y)*dy+(o.z-a.z)*dz)/length)):0
    return Math.hypot(a.x+t*dx-o.x,a.y+t*dy-o.y,a.z+t*dz-o.z)>=o.radius-1e-8
  })
}

export function overRoute(start: SpatialPoint, goal: Point, config: VerticalConfig): SpatialPoint[] | null {
  const end={...goal,y:config.cruiseY}
  const base=Math.max(start.y,config.cruiseY)
  // A vertical climb, horizontal crossing and controlled descent. Check the entire segments.
  const steps=Math.max(0,Math.ceil((config.maxY-base)/.25))
  for(let i=0;i<=steps;i++){
    const y=Math.min(config.maxY,base+i*.25)
    const a={x:start.x,z:start.z,y}, b={...goal,y}
    if(segmentSafe3D(start,a,config)&&segmentSafe3D(a,b,config)&&segmentSafe3D(b,end,config)){
      const result:SpatialPoint[]=[]
      let previous=start
      for(const p of [a,b,end]){
        if(Math.hypot(p.x-previous.x,p.y-previous.y,p.z-previous.z)>1e-6)result.push(p)
        previous=p
      }
      return result.length?result:[end]
    }
  }
  return null
}
