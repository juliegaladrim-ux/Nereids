"use client"

import * as React from "react"
import { BellRing, CalendarClock, Repeat, X } from "lucide-react"
import { toast } from "sonner"

import { useRole } from "@/components/app-shell/role-context"
import { DateInput } from "@/components/date-input"
import { DictableTextarea } from "@/components/dictable-textarea"
import { SimpleSelect } from "@/components/simple-select"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { RoleBadge } from "@/components/role-badge"
import { ChoiceCard } from "@/features/admin/create-dossier"
import {
  daysFromNow,
  fullName,
  getUser,
  personneName,
  prochaineRelance,
  relanceEnAlerte,
  type Dossier,
  type RelanceCible,
} from "@/lib/data"
import { formatDate, formatDateTime } from "@/lib/format"
import { useStore } from "@/lib/store"
import { cn } from "@/lib/utils"
import { fromDateInput } from "./dossier-edit"

/**
 * Relances, 1re version (point client 11/12) : une relance part tout de suite, à une date programmée,
 * ou automatiquement à intervalle régulier jusqu'à ce qu'on l'arrête. Après X relances automatiques
 * sans réponse, une alerte part au gestionnaire du dossier. Délais et seuils : valeurs de démo.
 */

type Mode = "maintenant" | "programmer" | "auto"

const FREQUENCES = [2, 3, 7, 15]
const SEUILS = [2, 3, 4, 5]

/** Destinataire d'une relance, pour l'affichage */
export function cibleLabel(d: Dossier, c: RelanceCible): string {
  if (c === "moi") return "Moi-même"
  if (c === "client") return `${personneName(d.client)} (mandant)`
  if (c === "compagnie") return d.compagnie?.nom ?? "Compagnie"
  const u = getUser(d.intervenants[c])
  return u ? `${fullName(u)} (${c === "expert" ? "expert" : "réparateur"})` : c
}

/** Destinataires possibles ; « Moi-même » seulement pour une relance à une date (rappel en attendant la to-do, point client 14/12) */
/** Entrée de la liste des destinataires : le nom et le tag coloré de son rôle (retour user 17/12) */
function cibleNode(d: Dossier, c: RelanceCible): React.ReactNode {
  const row = (name: string, tag?: React.ReactNode) => (
    <span className="flex items-center gap-2">
      {name}
      {tag}
    </span>
  )
  if (c === "moi") return row("Moi-même")
  if (c === "client") return row(personneName(d.client), <RoleBadge role="client" label="Mandant" />)
  if (c === "compagnie") return row(d.compagnie?.nom ?? "Compagnie", <span className="text-xs text-muted-foreground">Compagnie</span>)
  const u = getUser(d.intervenants[c])
  return row(u ? fullName(u) : c, <RoleBadge role={c} />)
}

function cibles(d: Dossier, mode: Mode): RelanceCible[] {
  return [
    ...(mode === "programmer" ? (["moi"] as const) : []),
    "client" as const,
    ...(d.intervenants.expert ? (["expert"] as const) : []),
    ...(d.intervenants.reparateur ? (["reparateur"] as const) : []),
    ...(d.compagnie?.nom ? (["compagnie"] as const) : []),
  ]
}

export function RelanceDialog({ dossier: d, open, onOpenChange }: { dossier: Dossier; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { user, role } = useRole()
  const { addEvent, updateDossier } = useStore()
  const who = d.pilotage.quiDoitAgir
  const [mode, setMode] = React.useState<Mode>("maintenant")
  const options = cibles(d, mode)
  const [cible, setCible] = React.useState<RelanceCible>(
    who === "expert" || who === "reparateur" || who === "client" ? (options.includes(who) ? who : "client") : options.includes("compagnie") ? "compagnie" : "client",
  )
  const [date, setDate] = React.useState("")
  const [frequence, setFrequence] = React.useState("7")
  const [seuil, setSeuil] = React.useState("3")
  const greeting = (c: RelanceCible) => {
    if (c === "client") return d.client.kind === "morale" ? "" : ` ${d.client.firstName}`
    if (c === "compagnie" || c === "moi") return ""
    const u = getUser(d.intervenants[c])
    return u ? ` ${u.firstName}` : ""
  }
  const template = (c: RelanceCible) =>
    c === "moi"
      ? `Rappel : vérifier la réception de ${d.pilotage.attente.toLowerCase()} pour le dossier ${d.ref} (${d.vehicule.immat}).`
      : `Bonjour${greeting(c)},\n\nSauf erreur de notre part, nous sommes toujours en attente de : ${d.pilotage.attente.toLowerCase()} pour le dossier ${d.ref} (${d.vehicule.immat}).\n\nMerci de faire le nécessaire dans les meilleurs délais.\n\nBien cordialement,\n${user.firstName} ${user.lastName} — ${role.id === "gestionnaire" ? user.structure : "Nereids"}`
  const [msg, setMsg] = React.useState(() => template(cible))
  const recipient = (c: RelanceCible) => (c === "compagnie" ? "admin" : c === "moi" ? role.id : c)
  const valid = !!msg.trim() && (mode !== "programmer" || !!date)

  function pickMode(m: Mode) {
    setMode(m)
    // « Moi-même » n'existe que pour une relance à une date
    if (m !== "programmer" && cible === "moi") pickCible("client")
  }

  function pickCible(c: string | null) {
    if (!c) return
    setCible(c as RelanceCible)
    setMsg(template(c as RelanceCible))
  }

  function submit() {
    const now = new Date().toISOString()
    const body = msg.split("\n").filter(Boolean)[1]
    if (mode === "maintenant") {
      addEvent(d.id, { kind: "relance", author: user.id, title: `Relance envoyée — ${cibleLabel(d, cible)}`, body, recipients: [recipient(cible)] })
      updateDossier(d.id, (x) => ({ ...x, pilotage: { ...x.pilotage, echeance: daysFromNow(3) } }))
      toast.success("Relance envoyée", { description: "Tracée dans le suivi · nouvelle échéance dans 3 jours." })
    } else if (mode === "programmer") {
      const at = fromDateInput(date, 9)!
      const quand = formatDateTime(at)
      updateDossier(d.id, (x) => ({
        ...x,
        relancesProgrammees: [...(x.relancesProgrammees ?? []), { id: `rp-${Date.now().toString(36)}`, at, cible, message: msg.trim(), by: user.id }],
      }))
      addEvent(d.id, { kind: "relance", author: user.id, title: `${cible === "moi" ? "Rappel programmé" : "Relance programmée"} le ${quand} — ${cibleLabel(d, cible)}`, internal: true })
      toast.success(cible === "moi" ? "Rappel programmé" : "Relance programmée", { description: `Elle partira le ${quand}.` })
    } else {
      const f = Number(frequence)
      updateDossier(d.id, (x) => ({
        ...x,
        relanceAuto: { cible, frequence: f, alerteApres: Number(seuil), message: msg.trim(), startedAt: now, by: user.id, envoyees: 1, derniereAt: now },
      }))
      addEvent(d.id, { kind: "relance", author: user.id, title: `Relance automatique activée — ${cibleLabel(d, cible)}`, body: `Tous les ${f} jours. ${body ?? ""}`.trim(), recipients: [recipient(cible)] })
      toast.success("Relance automatique activée", { description: `1re relance envoyée, puis tous les ${f} jours.` })
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Relancer</DialogTitle>
          <DialogDescription>Envoyée par e-mail et tracée dans le suivi du dossier.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div role="radiogroup" aria-label="Quand ?" className="grid gap-2 sm:grid-cols-3">
            <ChoiceCard compact selected={mode === "maintenant"} onClick={() => pickMode("maintenant")} icon={<BellRing className="size-4" />} title="Maintenant" />
            <ChoiceCard compact selected={mode === "programmer"} onClick={() => pickMode("programmer")} icon={<CalendarClock className="size-4" />} title="À une date" />
            <ChoiceCard
              compact
              selected={mode === "auto"}
              onClick={() => pickMode("auto")}
              icon={<Repeat className="size-4" />}
              title="Automatique"
              description={d.relanceAuto ? "Remplace celle en cours" : undefined}
            />
          </div>
          <Field>
            <FieldLabel htmlFor="relance-cible">Destinataire</FieldLabel>
            <SimpleSelect id="relance-cible" value={cible} onChange={pickCible} options={options.map((c) => ({ value: c, label: cibleLabel(d, c), node: cibleNode(d, c) }))} />
          </Field>
          {mode === "programmer" && (
            <Field>
              <FieldLabel htmlFor="relance-date">Date et heure d&apos;envoi *</FieldLabel>
              <DateInput id="relance-date" withTime value={date} onChange={setDate} min={daysFromNow(1).slice(0, 10)} />
            </Field>
          )}
          {mode === "auto" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="relance-freq">Fréquence</FieldLabel>
                <SimpleSelect id="relance-freq" value={frequence} onChange={(v) => v && setFrequence(v)} options={FREQUENCES.map((n) => ({ value: String(n), label: `Tous les ${n} jours` }))} />
              </Field>
              <Field>
                <FieldLabel htmlFor="relance-seuil">Alerte après</FieldLabel>
                <SimpleSelect id="relance-seuil" value={seuil} onChange={(v) => v && setSeuil(v)} options={SEUILS.map((n) => ({ value: String(n), label: `${n} relances sans réponse` }))} />
              </Field>
              <FieldDescription className="sm:col-span-2">
                La 1re relance part tout de suite. Elle s&apos;arrête dès que le destinataire répond dans le suivi, ou à la main depuis le dossier. L&apos;alerte va au gestionnaire du dossier, qui rappelle le destinataire.
              </FieldDescription>
            </div>
          )}
          <DictableTextarea id="relance" label="Message (modèle modifiable)" rows={8} value={msg} onValueChange={setMsg} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button onClick={submit} disabled={!valid}>
            {mode === "maintenant" ? "Envoyer la relance" : mode === "programmer" ? "Programmer la relance" : "Activer la relance automatique"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Icône ronde de la liste des dossiers : une relance automatique tourne (rouge au seuil d'alerte) */
export function RelanceAutoIcon({ dossier: d }: { dossier: Dossier }) {
  const r = d.relanceAuto
  if (!r) return null
  const alerte = relanceEnAlerte(r)
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className={cn(
              "inline-grid size-6 shrink-0 cursor-default place-items-center rounded-full",
              alerte ? "bg-tone-alert-bg text-tone-alert" : "bg-brand-soft text-brand-ink",
            )}
          />
        }
        aria-label={alerte ? "Relance automatique : alerte" : "Relance automatique active"}
      >
        <BellRing className="size-3.5" />
      </TooltipTrigger>
      <TooltipContent className="flex-col items-start gap-0.5">
        <span className="font-semibold">{alerte ? `${r.envoyees} relances sans réponse : à rappeler` : "Relance automatique active"}</span>
        <span>
          {cibleLabel(d, r.cible)} · tous les {r.frequence} jours · {r.envoyees}/{r.alerteApres} envoyées
        </span>
        {!alerte && <span>Prochaine le {formatDate(prochaineRelance(r))}</span>}
      </TooltipContent>
    </Tooltip>
  )
}

/** Sur la fiche dossier (Nereids, gestionnaire) : relance automatique en cours, relances programmées, alerte */
export function RelancesEnCours({ dossier: d }: { dossier: Dossier }) {
  const { user } = useRole()
  const { updateDossier, addEvent } = useStore()
  const r = d.relanceAuto
  const prog = [...(d.relancesProgrammees ?? [])].sort((a, b) => a.at.localeCompare(b.at))
  if (!r && prog.length === 0) return null
  const alerte = relanceEnAlerte(r)
  const gest = getUser(d.intervenants.gestionnaire)

  function stop() {
    if (!r) return
    updateDossier(d.id, (x) => ({ ...x, relanceAuto: undefined }))
    addEvent(d.id, { kind: "relance", author: user.id, title: `Relance automatique arrêtée — ${cibleLabel(d, r.cible)}`, body: `${r.envoyees} relance(s) envoyée(s).`, internal: true })
    toast.success("Relance automatique arrêtée")
  }
  function cancel(id: string) {
    updateDossier(d.id, (x) => ({ ...x, relancesProgrammees: (x.relancesProgrammees ?? []).filter((p) => p.id !== id) }))
    toast.success("Relance programmée annulée")
  }

  return (
    <div className="mt-2 flex flex-col gap-1.5 text-sm">
      {r && (
        <div
          className={cn(
            "flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg px-2.5 py-1.5",
            alerte ? "bg-tone-alert-bg text-tone-alert" : "bg-brand-soft/70 text-brand-ink",
          )}
        >
          <span className={cn("grid size-5 place-items-center rounded-full", alerte ? "bg-tone-alert text-white" : "bg-brand text-white")}>
            <BellRing className="size-3" />
          </span>
          <span className="font-medium">
            {alerte ? `${r.envoyees} relances sans réponse` : "Relance automatique"} · {cibleLabel(d, r.cible)}
          </span>
          <span className="opacity-80">
            tous les {r.frequence} jours · {r.envoyees}/{r.alerteApres} envoyées
            {alerte ? ` · alerte envoyée à ${gest ? fullName(gest) : "Nereids"} : à rappeler` : ` · prochaine le ${formatDate(prochaineRelance(r))}`}
          </span>
          <Button variant="ghost" size="xs" className="ml-auto" onClick={stop}>
            Arrêter
          </Button>
        </div>
      )}
      {prog.map((p) => (
        <div key={p.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-muted/70 px-2.5 py-1.5 text-muted-foreground">
          <CalendarClock className="size-4" />
          <span>
            Relance programmée le <span className="font-medium text-foreground">{formatDateTime(p.at)}</span> · {cibleLabel(d, p.cible)}
          </span>
          <Button variant="ghost" size="icon-xs" className="ml-auto" aria-label="Annuler la relance programmée" onClick={() => cancel(p.id)}>
            <X />
          </Button>
        </div>
      ))}
    </div>
  )
}
