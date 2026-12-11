"use client"

import * as React from "react"
import { Check, ChevronDown, Search, X } from "lucide-react"

import type { Option } from "@/components/simple-select"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

/**
 * Choix unique dans une longue liste (départements…) : même champ que les autres listes déroulantes,
 * avec une ligne de recherche en tête. `clearable` ajoute une croix pour vider le champ.
 */
export function SearchSelect({
  options,
  value,
  onChange,
  id,
  placeholder = "Sélectionner",
  searchPlaceholder = "Rechercher…",
  clearable,
  className,
}: {
  options: Option[]
  value: string | null
  onChange: (v: string | null) => void
  id?: string
  placeholder?: string
  searchPlaceholder?: string
  clearable?: boolean
  className?: string
}) {
  const [open, setOpen] = React.useState(false)
  const [q, setQ] = React.useState("")
  const selected = options.find((o) => o.value === value)
  const shown = q.trim() ? options.filter((o) => norm(o.label).includes(norm(q))) : options

  function pick(v: string) {
    onChange(v)
    setOpen(false)
    setQ("")
  }

  return (
    <div className={cn("relative w-full", className)}>
      <Popover
        open={open}
        onOpenChange={(o) => {
          setOpen(o)
          if (!o) setQ("")
        }}
      >
        <PopoverTrigger
          id={id}
          className={cn(
            "flex h-10 w-full items-center justify-between gap-1.5 rounded-[6px] border border-input bg-card py-2 pr-2.5 pl-3 text-sm whitespace-nowrap transition-colors outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30 dark:hover:bg-input/50",
            clearable && selected && "pr-9"
          )}
        >
          <span className={cn("truncate", !selected && "text-muted-foreground")}>{selected?.label ?? placeholder}</span>
          {!(clearable && selected) && <ChevronDown className="pointer-events-none size-4 shrink-0 text-muted-foreground" />}
        </PopoverTrigger>
        <PopoverContent align="start" className="w-(--anchor-width) min-w-64 gap-1 p-1">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              className="pl-8"
              placeholder={searchPlaceholder}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && shown[0]) {
                  e.preventDefault()
                  pick(shown[0].value)
                }
              }}
            />
          </div>
          <div role="listbox" className="flex max-h-60 flex-col overflow-y-auto">
            {shown.map((o) => (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={o.value === value}
                onClick={() => pick(o.value)}
                className="relative flex w-full cursor-default items-center rounded-md py-1.5 pr-8 pl-1.5 text-left text-sm outline-hidden select-none hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent"
              >
                {o.label}
                {o.value === value && <Check className="pointer-events-none absolute right-2 size-4" />}
              </button>
            ))}
            {shown.length === 0 && <span className="px-2 py-2 text-sm text-muted-foreground">Aucun résultat</span>}
          </div>
        </PopoverContent>
      </Popover>
      {clearable && selected && (
        <button
          type="button"
          aria-label="Vider le champ"
          onClick={() => onChange(null)}
          className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  )
}
