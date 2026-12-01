"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"

import { cn } from "@/lib/utils"

/** Place gardée à droite des onglets pour le chevron */
const CHEVRON = 36

/**
 * Barre d'onglets trop large pour l'écran : pas de barre de défilement, un chevron de chaque côté selon ce qui reste à voir.
 * Au départ, la zone s'arrête au milieu d'un onglet : à moitié visible, il montre qu'il y en a d'autres.
 */
export function TabsScroller({ children, className }: { children: React.ReactNode; className?: string }) {
  const outer = React.useRef<HTMLDivElement>(null)
  const view = React.useRef<HTMLDivElement>(null)
  /** Largeur de la zone visible quand les onglets débordent (null = tout tient) */
  const [width, setWidth] = React.useState<number | null>(null)
  const [more, setMore] = React.useState({ left: false, right: false })

  const update = React.useCallback(() => {
    const el = view.current
    if (!el) return
    const left = el.scrollLeft > 1
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    setMore((m) => (m.left === left && m.right === right ? m : { left, right }))
  }, [])

  React.useEffect(() => {
    const box = outer.current
    const el = view.current
    const list = el?.firstElementChild
    if (!box || !el || !list) return
    const measure = () => {
      const start = list.getBoundingClientRect().left
      const tabs = [...list.querySelectorAll<HTMLElement>("[role=tab]")].map((t) => t.getBoundingClientRect())
      const room = box.clientWidth
      if (list.getBoundingClientRect().width <= room + 1) setWidth(null)
      else {
        // Dernier onglet dont la moitié tient à côté du chevron
        const middles = tabs.map((t) => t.left - start + t.width / 2).filter((m) => m <= room - CHEVRON)
        setWidth(middles.at(-1) ?? room - CHEVRON)
      }
      requestAnimationFrame(update)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    observer.observe(list)
    return () => observer.disconnect()
  }, [update])

  const scroll = (dir: 1 | -1) => view.current?.scrollBy({ left: dir * view.current.clientWidth * 0.6, behavior: "smooth" })

  const chevron = (dir: 1 | -1) => (
    <button
      type="button"
      tabIndex={-1}
      aria-label={dir === 1 ? "Onglets suivants" : "Onglets précédents"}
      onClick={() => scroll(dir)}
      className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border bg-card text-foreground transition-colors hover:bg-muted"
    >
      {dir === 1 ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
    </button>
  )

  return (
    <div ref={outer} className={cn("relative min-w-0", className)}>
      <div
        ref={view}
        onScroll={update}
        // Un onglet à moitié caché vient en entier à l'écran quand on l'ouvre
        onClick={(e) => (e.target as HTMLElement).closest("[role=tab]")?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" })}
        style={{ width: width ?? undefined }}
        className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>
      {width !== null && more.left && (
        <div className="absolute top-0 left-0 flex h-10 items-center bg-linear-to-r from-background via-background to-transparent pr-6">{chevron(-1)}</div>
      )}
      {width !== null && more.right && (
        <div className="absolute top-0 flex h-10 items-center" style={{ left: width }}>
          <span className="pointer-events-none absolute inset-y-0 right-full w-8 bg-linear-to-l from-background to-transparent" />
          <span className="pl-1">{chevron(1)}</span>
        </div>
      )}
    </div>
  )
}
