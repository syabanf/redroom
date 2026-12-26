import { gsap } from 'gsap'
import { picture } from './content'
import { followScroll } from './motion'
import { LENS } from './room'

const FLIGHT = { folder: 'fly', count: 45 }
const ORBIT = { folder: 'orbit', count: 33 }
const FRONT = (ORBIT.count - 1) / 2
/** Scroll progress at which the flight leaves, arrives, and the room takes over. */
const LEAVE = 0.05
const ARRIVE = 0.86
const INSIDE = 0.88

const clamp = (value: number, from = 0, to = 1) => Math.min(to, Math.max(from, value))
const ease = (t: number) => t * t * (3 - 2 * t)

/** Loads a run of frames, coarse steps first, so a fast scroll finds something close early on. */
function frameSet({ folder, count }: { folder: string; count: number }, steps: readonly number[], onLoad: () => void) {
  const frames: HTMLImageElement[] = []
  let asked = false
  return {
    load() {
      if (asked) return
      asked = true
      const order = [...new Set(steps.flatMap((step) => Array.from({ length: Math.ceil(count / step) }, (_, i) => i * step)).concat(count - 1))]
      for (const i of order) {
        const frame = new Image()
        frame.onload = () => {
          frames[i] = frame
          onLoad()
        }
        frame.src = picture(`${folder}/${String(i).padStart(2, '0')}`)
      }
    },
    nearest(index: number) {
      for (let away = 0; away < count; away++) {
        const frame = frames[index - away] ?? frames[index + away]
        if (frame) return frame
      }
      return null
    },
  }
}

export interface HouseTour {
  /** Turns the house by a drag in screen pixels. */
  drag(dx: number): void
  rotate(steps: number): void
  travel(inside: boolean): void
  stop(): void
}

/** Plays rendered frames on the canvas: a drag turns the house, scrolling flies through the glass. */
export function startTour({ root, canvas, still, light, onNear, onInside }: { root: HTMLElement; canvas: HTMLCanvasElement; still: boolean; light: boolean; onNear: () => void; onInside: (inside: boolean) => void }): HouseTour {
  const pen = canvas.getContext('2d')!
  let progress = 0
  let near = false
  let inside = false
  const turn = { shown: 0, wanted: 0 }

  const draw = () => {
    const flight = clamp((progress - LEAVE) / (ARRIVE - LEAVE))
    // On departure the house turns back to its front, where the flight begins.
    const angle = turn.shown * (1 - clamp(progress / LEAVE))
    const turned = flight === 0 && Math.abs(angle) >= 0.5
    const frame = turned ? orbit.nearest(clamp(Math.round(FRONT + angle), 0, ORBIT.count - 1)) : fly.nearest(Math.round(flight * (FLIGHT.count - 1)))
    if (!frame) return
    const { width, height } = canvas
    const scale = Math.max(width / LENS.width, height / LENS.height)
    const [w, h] = [LENS.width * scale, LENS.height * scale]
    pen.clearRect(0, 0, width, height)
    // Outside the picture stands on the ground; inside it hangs around the centre, like the room that follows.
    pen.drawImage(frame, (width - w) / 2, (height - h) * (1 - ease(flight) / 2), w, h)
    canvas.dataset.drawn = 'true'
  }
  // A slow computer gets every second frame.
  const steps = light ? [8, 4, 2] : [8, 4, 2, 1]
  const fly = frameSet(FLIGHT, steps, draw)
  const orbit = frameSet(ORBIT, steps, draw)

  const settle = () => {
    orbit.load()
    gsap.to(turn, { shown: turn.wanted, duration: still ? 0 : 0.5, ease: 'power2.out', overwrite: true, onUpdate: draw })
  }
  const move = (to: number) => {
    turn.wanted = clamp(to, -FRONT, FRONT)
    settle()
  }
  const fit = () => {
    const ratio = light ? 1 : Math.min(devicePixelRatio, 1.5)
    canvas.width = Math.round(canvas.clientWidth * ratio)
    canvas.height = Math.round(canvas.clientHeight * ratio)
    draw()
  }
  const watch = new ResizeObserver(fit)
  watch.observe(canvas)

  const follow = (now: number) => {
    progress = now
    const flight = clamp((now - LEAVE) / (ARRIVE - LEAVE))
    root.style.setProperty('--night', String(ease(clamp((flight - 0.05) / 0.6))))
    root.style.setProperty('--copy', String(1 - clamp((flight - 0.04) / 0.18)))
    root.dataset.flying = String(flight > 0.1)
    if (now > 0) fly.load()
    if (now > 0.25 && !near) {
      near = true
      onNear()
    }
    if (now >= INSIDE !== inside) {
      inside = !inside
      onInside(inside)
    }
    draw()
  }
  const unfollow = still ? undefined : followScroll(root, follow)
  // The first picture is on screen already. The frames wait until the page is quiet.
  const quiet = setTimeout(() => {
    if (!still) fly.load()
  }, 1500)

  let trip: gsap.core.Tween | undefined
  const stopTrip = () => void trip?.kill()
  addEventListener('wheel', stopTrip, { passive: true })
  addEventListener('touchstart', stopTrip, { passive: true })

  return {
    drag: (dx) => move(turn.wanted - dx / 20),
    rotate: (steps) => move(turn.wanted + steps),
    travel(goInside) {
      if (still) {
        onNear()
        onInside(goInside)
        return
      }
      fly.load()
      const top = root.getBoundingClientRect().top + scrollY
      const at = { y: scrollY }
      stopTrip()
      trip = gsap.to(at, { y: goInside ? top + (root.offsetHeight - innerHeight) * 0.95 : top, duration: 5, ease: 'power1.inOut', onUpdate: () => scrollTo({ top: at.y, behavior: 'instant' }) })
    },
    stop() {
      clearTimeout(quiet)
      watch.disconnect()
      unfollow?.()
      stopTrip()
      gsap.killTweensOf(turn)
      removeEventListener('wheel', stopTrip)
      removeEventListener('touchstart', stopTrip)
    },
  }
}
