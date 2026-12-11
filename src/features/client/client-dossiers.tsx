"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ChevronRight, Search } from "lucide-react"

import { useRole } from "@/components/app-shell/role-context"
import { CountBubble } from "@/components/count-bubble"
import { Immat } from "@/components/immat"
import { PageHeader } from "@/components/page-header"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { isClosedStatus, type Dossier } from "@/lib/data"
import { visibleDossiers } from "@/lib/access"
import { formatDate } from "@/lib/format"
import { useStore } from "@/lib/store"
import { cn } from "@/lib/utils"
import { CLIENT_STEPS, clientDocsStatus, clientTypeLabel } from "./client-docs"

type View = "en_cours" | "termines"
const isClosed = (d: Dossier) => isClosedStatus(d.status)

/** Étape du dossier vue par le client (frise en 5 étapes) */
const stepOf = (d: Dossier) => Math.max(0, CLIENT_STEPS.findIndex((s) => s.statuses.includes(d.status)))

/** Ce que le client doit faire, s'il y a quelque chose à faire */
function todoOf(d: Dossier): string | null {
  if (isClosed(d)) return null
  if (!d.clientAccess?.submittedAt) return "Dossier à compléter"
  if (d.pilotage.quiDoitAgir === "client") return d.pilotage.prochaineAction
  const { missing } = clientDocsStatus(d)
  return missing.length ? `${missing.length} document${missing.length > 1 ? "s" : ""} à ajouter` : null
}

/** « Mes dossiers » du client : même présentation que les intervenants (onglets, recherche, tableau ; cartes sur mobile) */
export function ClientDossiers() {
  const { role, user, href } = useRole()
  const { dossiers } = useStore()
  const router = useRouter()
  const [view, setView] = React.useState<View>("en_cours")
  const [q, setQ] = React.useState("")

  const all = visibleDossiers(dossiers, role.id, user.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const counts = { en_cours: all.filter((d) => !isClosed(d)).length, termines: all.filter(isClosed).length }
  const s = q.trim().toLowerCase()
  const rows = all
    .filter((d) => (view === "termines" ? isClosed(d) : !isClosed(d)))
    .filter(
      (d) =>
        !s ||
        [d.ref, d.refs.sinistre, d.vehicule.immat, d.vehicule.immat.replace(/-/g, ""), d.vehicule.marque, d.vehicule.modele]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(s),
    )

  return (
    <div className="w-full">
      <PageHeader title="Mes dossiers" />

      <Tabs value={view} onValueChange={(v) => setView(v as View)} className="mb-3">
        <TabsList variant="line">
          {(
            [
              ["en_cours", "En cours"],
              ["termines", "Terminés"],
            ] as const
          ).map(([id, label]) => (
            <TabsTrigger key={id} value={id} className="px-3">
              {label}
              <CountBubble n={counts[id]} />
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2.5">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Véhicule, immat., référence…" className="h-8 rounded-full pl-9" />
        </div>
      </div>

      {rows.length === 0 && (
        <p className="rounded-xl border bg-card py-10 text-center text-muted-foreground">
          {s ? "Aucun dossier ne correspond à cette recherche." : view === "termines" ? "Aucun dossier terminé." : "Aucun dossier en cours."}
        </p>
      )}

      {/* Ordinateur : tableau */}
      {rows.length > 0 && (
        <div className="hidden overflow-hidden rounded-xl border bg-card lg:block">
          <p className="px-4 py-3 text-xs text-muted-foreground">
            {rows.length} dossier{rows.length > 1 ? "s" : ""}
          </p>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Véhicule</TableHead>
                <TableHead>Dossier</TableHead>
                <TableHead>Avancement</TableHead>
                <TableHead>À faire</TableHead>
                <TableHead className="pr-4">Mis à jour</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((d) => {
                const todo = todoOf(d)
                return (
                  <TableRow key={d.id} className="cursor-pointer" onClick={() => router.push(href(`dossiers/${d.id}`))}>
                    <TableCell className="pl-4">
                      <Link href={href(`dossiers/${d.id}`)} className="font-semibold text-brand-ink hover:underline" onClick={(e) => e.stopPropagation()}>
                        {d.vehicule.marque} {d.vehicule.modele}
                      </Link>
                      <div className="mt-1">
                        <Immat value={d.vehicule.immat} />
                      </div>
                    </TableCell>
                    <TableCell>
                      <div>{d.ref}</div>
                      <div className="text-xs text-muted-foreground">{clientTypeLabel(d)}</div>
                    </TableCell>
                    <TableCell>
                      <Progress d={d} />
                    </TableCell>
                    <TableCell>
                      {todo ? <TodoBadge>{todo}</TodoBadge> : <span className="text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell className="pr-4">{formatDate(d.updatedAt)}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Mobile : une carte par dossier */}
      <ul className="flex flex-col gap-3 lg:hidden">
        {rows.map((d) => {
          const todo = todoOf(d)
          return (
            <li key={d.id}>
              <Link
                href={href(`dossiers/${d.id}`)}
                className={cn("group flex items-center gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-brand/50", todo && "border-brand/30")}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="font-semibold">
                      {d.vehicule.marque} {d.vehicule.modele}
                    </p>
                    <Immat value={d.vehicule.immat} />
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {clientTypeLabel(d)} · <span className="whitespace-nowrap">{d.ref}</span>
                  </p>
                  <Progress d={d} className="mt-3" />
                  {todo ? (
                    <TodoBadge className="mt-3">À faire : {todo}</TodoBadge>
                  ) : (
                    !isClosed(d) && <p className="mt-3 text-sm text-muted-foreground">Rien à faire de votre côté · mis à jour le {formatDate(d.updatedAt)}</p>
                  )}
                </div>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Avancement en 5 étapes, version compacte */
function Progress({ d, className }: { d: Dossier; className?: string }) {
  const i = stepOf(d)
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div className="flex gap-1" aria-hidden>
        {CLIENT_STEPS.map((s, k) => (
          <span key={s.label} className={cn("h-1.5 w-5 rounded-full", k <= i ? "bg-brand" : "bg-border")} />
        ))}
      </div>
      <span className="text-sm font-medium whitespace-nowrap">
        {isClosed(d) ? `Terminé le ${formatDate(d.cloture?.at ?? d.updatedAt)}` : `Étape ${i + 1}/${CLIENT_STEPS.length} · ${CLIENT_STEPS[i].label}`}
      </span>
    </div>
  )
}

function TodoBadge({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 rounded-md bg-brand-soft px-2.5 py-1 text-sm font-semibold text-brand-ink", className)}>
      <span className="size-1.5 shrink-0 rounded-full bg-brand" />
      {children}
    </span>
  )
}
