import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

/** Starts the scroll and pointer motion of the landing page and returns its clean-up. Without motion the page stays as laid out. */
export function animateLanding(root: HTMLElement) {
  const media = gsap.matchMedia(root)
  media.add('(prefers-reduced-motion: no-preference)', () => {
    const all = (selector: string) => gsap.utils.toArray<HTMLElement>(selector, root)

    // Arrival: the house comes forward while the headline rises behind it.
    gsap.from('[data-house]', { scale: 1.18, duration: 2.2, ease: 'power3.out' })
    gsap.from('[data-line]', { yPercent: 70, rotateX: -50, opacity: 0, duration: 1.3, stagger: 0.14, delay: 0.25, ease: 'power4.out' })
    gsap.from('[data-arrive]', { y: 30, opacity: 0, duration: 0.9, stagger: 0.1, delay: 0.9, ease: 'power3.out', clearProps: 'transform,opacity' })

    for (const title of all('[data-title]')) {
      gsap.from(title.querySelectorAll('[data-letter]'), { yPercent: 115, rotation: 8, duration: 0.9, stagger: 0.03, ease: 'power4.out', scrollTrigger: { trigger: title, start: 'top 85%' } })
    }
    ScrollTrigger.batch(all('[data-reveal]'), {
      start: 'top 92%',
      once: true,
      onEnter: (group) => gsap.to(group, { y: 0, opacity: 1, duration: 1, stagger: 0.1, ease: 'power3.out', clearProps: 'transform,opacity' }),
    })
    gsap.set(all('[data-reveal]'), { y: 70, opacity: 0 })
    for (const picture of all('[data-drift]')) {
      gsap.fromTo(picture, { yPercent: -7 }, { yPercent: 7, ease: 'none', scrollTrigger: { trigger: picture.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } })
    }
    for (const strip of all('[data-strip]')) {
      gsap.fromTo(strip, { xPercent: 0 }, { xPercent: -45, ease: 'none', scrollTrigger: { trigger: strip.parentElement, start: 'top bottom', end: 'bottom top', scrub: 0.8 } })
    }
    gsap.from('[data-tilt]', { rotateX: 32, scale: 0.86, y: 90, ease: 'none', scrollTrigger: { trigger: '[data-tilt]', start: 'top bottom', end: 'top 25%', scrub: 0.6 } })
  })
  media.add('(prefers-reduced-motion: no-preference) and (pointer: fine)', () => {
    const headline = gsap.quickTo('[data-headline]', 'x', { duration: 1.1, ease: 'power3.out' })
    const follow = (e: PointerEvent) => void headline((e.clientX / innerWidth - 0.5) * 36)
    addEventListener('pointermove', follow)
    return () => removeEventListener('pointermove', follow)
  })

  // Opening a service or loading a picture moves everything below it.
  // `true` waits for a scroll in progress, which a refresh would cut short.
  const watch = new ResizeObserver(() => ScrollTrigger.refresh(true))
  watch.observe(root)
  return () => {
    watch.disconnect()
    media.revert()
  }
}

/** Calls `onProgress` with 0 to 1 while `element` scrolls past a sticky child. */
export function followScroll(element: HTMLElement, onProgress: (progress: number) => void) {
  const trigger = ScrollTrigger.create({ trigger: element, start: 'top top', end: 'bottom bottom', onUpdate: (self) => onProgress(self.progress) })
  return () => trigger.kill()
}
