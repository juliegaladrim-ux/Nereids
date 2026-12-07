"use client"

import * as React from "react"
import { cn } from "cn"
import { ChevronLeft, ChevronRight } from "lucide-react"

/** Largeur du fondu au bord d'un tableau qui défile */
const FADE = 72

function Table({ className, ...props }: React.ComponentProps<"table">) {
  const container = React.useRef<HTMLDivElement>(null)
  // Colonnes cachées à gauche / à droite : de ce côté, le contenu s'efface en fondu et un chevron fait défiler le tableau
  const [more, setMore] = React.useState({ left: false, right: false })
  // Largeur cumulée des colonnes figées à gauche (cellules `sticky`) : le reste du tableau défile derrière elles
  const [frozen, setFrozen] = React.useState(0)

  const update = React.useCallback(() => {
    const el = container.current
    if (!el) return
    const left = el.scrollLeft > 1
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    setMore((m) => (m.left === left && m.right === right ? m : { left, right }))
    // Décalage de chaque colonne figée = largeur des colonnes figées qui la précèdent
    const table = el.querySelector("table")
    let width = 0
    el.querySelectorAll<HTMLElement>("thead th[data-sticky]").forEach((th, i) => {
      table?.style.setProperty(`--sticky-left-${i}`, `${width}px`)
      width += th.offsetWidth
    })
    setFrozen((f) => (f === width ? f : width))
  }, [])

  React.useEffect(() => {
    const el = container.current
    if (!el) return
    const observer = new ResizeObserver(update)
    observer.observe(el)
    if (el.firstElementChild) observer.observe(el.firstElementChild)
    return () => observer.disconnect()
  }, [update])

  const scroll = (dir: 1 | -1) => {
    const el = container.current
    el?.scrollBy({ left: dir * el.clientWidth * 0.6, behavior: "smooth" })
  }
  const mask =
    more.left || more.right
      ? `linear-gradient(to right, ${more.left ? `black ${frozen}px, transparent ${frozen}px, black ${frozen + FADE}px` : "black"}, ${more.right ? `black calc(100% - ${FADE}px), transparent` : "black"})`
      : undefined
  // Même chevron que les onglets du dossier, à hauteur de l'en-tête ; le fondu derrière lui efface le titre de colonne qu'il recouvre
  const chevron = (dir: 1 | -1) => (
    <div
      className={cn(
        "pointer-events-none absolute top-0 z-10 flex h-11 w-28 items-center px-2 from-card from-50% to-transparent",
        dir === 1 ? "right-0 justify-end bg-linear-to-l" : "bg-linear-to-r"
      )}
      style={dir === -1 ? { left: frozen } : undefined}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label={dir === 1 ? "Colonnes suivantes" : "Colonnes précédentes"}
        onClick={() => scroll(dir)}
        className="pointer-events-auto grid size-7 cursor-pointer place-items-center rounded-full border bg-card text-foreground transition-colors hover:bg-muted"
      >
        {dir === 1 ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
      </button>
    </div>
  )

  return (
    <div className="relative w-full">
      <div
        ref={container}
        data-slot="table-container"
        onScroll={update}
        style={{ maskImage: mask }}
        className="relative w-full overflow-x-auto"
      >
        <table
          data-slot="table"
          className={cn("w-full caption-bottom text-sm", className)}
          {...props}
        />
      </div>
      {/* Bord des colonnes figées, marqué dès que des colonnes passent derrière */}
      {more.left && frozen > 0 && (
        <div
          className="pointer-events-none absolute inset-y-0 w-3 border-l bg-linear-to-r from-black/6 to-transparent"
          style={{ left: frozen }}
        />
      )}
      {more.left && chevron(-1)}
      {more.right && chevron(1)}
    </div>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("bg-muted/60 [&_tr]:border-b", className)}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  )
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "group/row border-b transition-colors hover:bg-muted/50 has-aria-expanded:bg-muted/50 data-[state=selected]:bg-muted",
        className
      )}
      {...props}
    />
  )
}

/** Colonne figée à gauche : `sticky` = son rang parmi les colonnes figées (0 pour la première) */
type Sticky = { sticky?: number }

const stickyStyle = (sticky: number | undefined, style?: React.CSSProperties) =>
  sticky === undefined ? style : { ...style, left: `var(--sticky-left-${sticky}, 0px)` }

function TableHead({ className, sticky, style, ...props }: React.ComponentProps<"th"> & Sticky) {
  return (
    <th
      data-slot="table-head"
      data-sticky={sticky === undefined ? undefined : ""}
      style={stickyStyle(sticky, style)}
      className={cn(
        "h-11 px-2.5 text-left align-middle text-xs font-semibold whitespace-nowrap text-muted-foreground [&:has([role=checkbox])]:pr-0",
        // Fond opaque équivalent à l'en-tête (bg-muted/60 sur la carte) pour masquer les colonnes qui défilent dessous
        sticky !== undefined && "sticky z-[1] bg-[color-mix(in_oklab,var(--muted)_60%,var(--card))]",
        className
      )}
      {...props}
    />
  )
}

function TableCell({ className, sticky, style, ...props }: React.ComponentProps<"td"> & Sticky) {
  return (
    <td
      data-slot="table-cell"
      style={stickyStyle(sticky, style)}
      className={cn(
        "px-2.5 py-3.5 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0",
        // Fond opaque qui suit le survol de la ligne (bg-muted/50 sur la carte)
        sticky !== undefined &&
          "sticky z-[1] bg-card transition-colors group-hover/row:bg-[color-mix(in_oklab,var(--muted)_50%,var(--card))]",
        className
      )}
      {...props}
    />
  )
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
