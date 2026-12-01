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

  const update = React.useCallback(() => {
    const el = container.current
    if (!el) return
    const left = el.scrollLeft > 1
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    setMore((m) => (m.left === left && m.right === right ? m : { left, right }))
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
      ? `linear-gradient(to right, ${more.left ? `transparent, black ${FADE}px` : "black"}, ${more.right ? `black calc(100% - ${FADE}px), transparent` : "black"})`
      : undefined
  // Même chevron que les onglets du dossier, à hauteur de l'en-tête ; le fondu derrière lui efface le titre de colonne qu'il recouvre
  const chevron = (dir: 1 | -1) => (
    <div
      className={cn(
        "pointer-events-none absolute top-0 z-10 flex h-11 w-28 items-center px-2 from-card from-50% to-transparent",
        dir === 1 ? "right-0 justify-end bg-linear-to-l" : "left-0 bg-linear-to-r"
      )}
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
        "border-b transition-colors hover:bg-muted/50 has-aria-expanded:bg-muted/50 data-[state=selected]:bg-muted",
        className
      )}
      {...props}
    />
  )
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "h-11 px-2.5 text-left align-middle text-xs font-semibold whitespace-nowrap text-muted-foreground [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "px-2.5 py-3.5 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0",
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
