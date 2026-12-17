"use client"

import * as React from "react"
import Link from "next/link"
import { Building2, ChevronDown, Download, Minus, Plus, Search, Send, User as UserIcon, UserPlus, X } from "lucide-react"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { toast } from "sonner"

import { useRole } from "@/components/app-shell/role-context"
import { PageHeader } from "@/components/page-header"
import { SimpleSelect } from "@/components/simple-select"
import { AbonnementBadge, StatusBadge } from "@/components/status-badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { UserAvatar } from "@/components/user-avatar"
import { PROFILES, userProfile, type RoleId } from "@/lib/roles"
import { FilterPill } from "@/features/admin/dossiers-list"
import { AccountBadge, AddUser, EditUser, buildRows, intervenantStatus, isCabinetGest, isDormant, lastLogin, type AccountStatus } from "@/features/admin/users-page"
import { EmailsField, SimilarAlert, SuggestInput, cleanEmails, orgSuggestion, personKind, personSuggestion } from "@/features/annuaire/annuaire-fields"
import {
  ABONNEMENTS,
  ORG_TYPES,
  PERSON_TYPES,
  ROLE_ORG,
  contactName,
  orgByName,
  orgDossiers,
  orgIdFor,
  personDossiers,
  searchOrgs,
  similarOrgs,
  similarPeople,
  useAnnuaire,
  type Abonnement,
  type Contact,
  type Organisation,
  type OrgType,
  type PersonEntry,
  type PersonType,
} from "@/lib/annuaire"
import {
  USERS,
  CIVILITES,
  departementFromAddress,
  departementRegion,
  personneName,
  type Account,
  type Dossier,
  type EmailSecondaire,
  type StatusId,
  type User,
  isClosedStatus,
} from "@/lib/data"
import { useStore } from "@/lib/store"
import { cn } from "@/lib/utils"

/**
 * Annuaire global (admin Nereids) : toutes les personnes et organisations connues de l'outil, avec ou sans compte.
 * Les fiches alimentent la saisie des dossiers (suggestions) et évitent les doublons.
 */

const isActive = (d: Dossier) => !isClosedStatus(d.status)

/** Compte de la personne : intervenant (statut d'invitation) ou client (accès ouvert depuis son dossier) */
function accountStatus(p: PersonEntry, dossiers: Dossier[], accounts: Record<string, Account>): { status: AccountStatus; lastLoginAt?: string } | null {
  if (!p.user) return null
  const id = p.user.id
  if (p.user.role !== "client") return { status: intervenantStatus(id, accounts[id]), lastLoginAt: lastLogin(id, accounts[id]) }
  const access = dossiers.find((d) => d.client.userId === id && d.clientAccess)?.clientAccess
  // Client invité depuis l'annuaire, sans dossier : statut de son invitation
  if (!access) return accounts[id] ? { status: intervenantStatus(id, accounts[id]), lastLoginAt: lastLogin(id, accounts[id]) } : null
  // Client de démo (Mehdi Saïdi) : toujours connecté récemment
  if (id === "u-client") return { status: "actif" }
  if (!access.activatedAt) return { status: "invitation" }
  return { status: isDormant(access.activatedAt) ? "dormant" : "actif", lastLoginAt: access.activatedAt }
}

const STATUS_LABEL: Record<AccountStatus, string> = { actif: "Actif", inactif: "Inactif", dormant: "Actif, sans connexion depuis 6 mois", invitation: "Invitation envoyée" }

// ─── Département ─────────────────────────────────────────────────────────────

/** Zone d'intervention d'un utilisateur : ses départements, ou toute sa région */
function zone(p: PersonEntry): string | undefined {
  const u = p.user
  if (!u?.region || u.role === "client") return undefined
  return u.departements?.length ? u.departements.map((d) => d.split(" ")[0]).join(", ") : `toute la région (${u.region})`
}

/**
 * Filtre département : le département de l'adresse, et pour un intervenant sa zone d'intervention
 * (un expert de la Loire qui intervient en Haute-Loire ressort sur « 43 »).
 */
function personInDeps(p: PersonEntry, deps: string[]): boolean {
  const addr = departementFromAddress(p.address)
  if (addr && deps.includes(addr)) return true
  const u = p.user
  if (!u?.region || u.role === "client") return false
  return u.departements?.length ? u.departements.some((d) => deps.includes(d)) : deps.some((d) => departementRegion(d) === u.region)
}

// ─── Export CSV (s'ouvre dans Excel) ────────────────────────────────────────

function downloadCsv(name: string, header: string[], rows: (string | number | undefined)[][]) {
  const cell = (v: string | number | undefined) => {
    const t = String(v ?? "")
    return /[";\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
  }
  // BOM + point-virgule : accents et colonnes reconnus par Excel en français
  const csv = "\uFEFF" + [header, ...rows].map((r) => r.map(cell).join(";")).join("\r\n")
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
  const a = document.createElement("a")
  a.href = url
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

const otherEmails = (xs?: EmailSecondaire[]) => (xs ?? []).map((e) => (e.label ? `${e.label} : ${e.email}` : e.email)).join(", ")

// ─── Type de contact (filtre de l'annuaire unique, point client 11/12) ──────

type ContactType = "nereids" | "cabinet" | "garage" | "juridique" | "assurance" | "client" | "autre"

const CONTACT_TYPES: Record<ContactType, string> = {
  nereids: "Nereids",
  cabinet: "Cabinet d'expertise",
  garage: "Réparateur",
  juridique: "Intervenant suiveur",
  assurance: "Compagnie d'assurance",
  client: "Client",
  autre: "Autre",
}

function personContactType(p: PersonEntry, orgs: Organisation[]): ContactType {
  const u = p.user
  if (u) {
    if (u.role === "client") return "client"
    // Help You n'est qu'un cabinet parmi d'autres (point client 14/12) : seuls les comptes Nereids sont « Nereids »
    if (u.role === "admin_cabinet" || u.role === "expert" || isCabinetGest(u, orgs) || isCabinetGestionnaire(u)) return "cabinet"
    if (u.role === "admin" || u.role === "gestionnaire") return "nereids"
    if (u.role === "reparateur") return "garage"
    if (u.role === "suiveur") return u.autre ? "autre" : "juridique"
  }
  if (p.isClient || p.type === "client") return "client"
  if (p.type === "expert") return "cabinet"
  if (p.type === "reparateur") return "garage"
  if (p.type === "juridique" || p.type === "assurance") return p.type
  return p.org?.type ?? "autre"
}

/**
 * Type de contact affiché dans le tableau : les libellés des listes de l'ajout
 * (rôle du compte, type de la personne ou de son organisation)
 */
function personLabel(p: PersonEntry): string {
  const u = p.user
  if (u) return roleLabel(u)
  if (p.isClient || p.type === "client") return "Client"
  if (p.type) return PERSON_TYPES[p.type].label
  return p.org ? ORG_TYPES[p.org.type].label : "Autre"
}

/** Gestionnaire d'un cabinet (Help You ou autre) : tout gestionnaire qui n'est pas de Nereids */
const isCabinetGestionnaire = (u: User) => u.role === "gestionnaire" && userProfile(u) !== "gestionnaire_nereids"

/** Libellé du rôle dans l'annuaire : « Gestionnaire cabinet » plutôt que « Gestionnaire Help You » (point client 14/12) */
function roleLabel(u: User): string {
  if (u.role === "client") return "Client"
  if (isCabinetGestionnaire(u)) return "Gestionnaire cabinet"
  return PROFILES.find((x) => x.id === userProfile(u))?.label ?? u.role
}

const ORG_CONTACT_TYPE: Record<OrgType, ContactType> = { cabinet: "cabinet", garage: "garage", juridique: "juridique", assurance: "assurance", autre: "autre" }

/** Détail d'un type de contact dans le filtre : le rôle du compte, sinon le genre de fiche */
function entrySubType(e: Entry): string {
  if (e.kind === "org") return "Organisations"
  if (e.role) return e.role
  if (e.p.isClient || e.p.type === "client") return "Client"
  if (e.p.type === "expert") return "Expert"
  if (e.p.type === "reparateur") return "Réparateur"
  return "Contacts"
}
/** Ordre du détail : rôles connus d'abord (expert avant admin cabinet), contacts sans rôle à la fin */
const SUB_ORDER = ["Administrateur Nereids", "Gestionnaire Nereids", "Administrateur cabinet", "Gestionnaire cabinet", "Expert"]
const subRank = (sub: string) => (sub === "Contacts" ? 99 : SUB_ORDER.indexOf(sub) === -1 ? 50 : SUB_ORDER.indexOf(sub))

/**
 * Filtre « Type de contact » (retours user 11/12) : une ligne par type, qui coche tout le type d'un clic
 * (organisations comprises ; proposées à part seulement pour l'expertise) ; le détail des rôles n'apparaît, en retrait,
 * que si le type en a plusieurs (ex. Expertise : Expert, Admin cabinet, Cabinet). Valeurs : « type|détail ».
 */
function TypeFilter({ entries, value, onChange }: { entries: Entry[]; value: string[]; onChange: (v: string[]) => void }) {
  const types = (Object.keys(CONTACT_TYPES) as ContactType[])
    .map((t) => {
      const ofType = entries.filter((e) => e.type === t)
      const subs = [...new Set(ofType.map(entrySubType))]
        .sort((a, b) => subRank(a) - subRank(b) || a.localeCompare(b, "fr"))
        .map((sub) => ({ key: `${t}|${sub}`, label: sub }))
      // Les organisations ne sont proposées à part que pour l'expertise (« Cabinet »), sinon comprises dans le type
      const shown = subs.flatMap((x) => (x.label !== "Organisations" ? [x] : t === "cabinet" ? [{ ...x, label: "Cabinet" }] : []))
      return { t, count: ofType.length, subs, shown }
    })
    .filter((x) => x.count > 0)
  const set = new Set(value)
  // « Tout sélectionner » : tous les types
  const allKeys = [...new Set(entries.map((e) => `${e.type}|${entrySubType(e)}`))]
  const allPicked = allKeys.filter((k) => set.has(k)).length
  const setKeys = (keys: string[], on: boolean) => onChange(on ? [...new Set([...value, ...keys])] : value.filter((v) => !keys.includes(v)))
  // Pastille : un type entièrement coché compte pour 1
  const badge = types.reduce((n, x) => {
    const picked = x.subs.filter((s) => set.has(s.key)).length
    return n + (picked === x.subs.length ? 1 : picked)
  }, 0)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex h-8 items-center gap-1.5 rounded-full border border-input bg-card pr-2.5 pl-3 text-sm whitespace-nowrap transition-colors outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
          badge > 0 && "border-foreground font-medium",
        )}
      >
        Type de contact
        {badge > 0 && (
          <span className="inline-flex size-5 items-center justify-center rounded-full bg-foreground text-[0.7rem] font-semibold text-background tabular-nums">{badge}</span>
        )}
        <ChevronDown className="size-4 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-[min(34rem,var(--available-height))] w-auto min-w-56">
        <DropdownMenuCheckboxItem checked={allPicked === allKeys.length} onCheckedChange={() => onChange(allPicked === allKeys.length ? [] : allKeys)} className="font-medium">
          Tout sélectionner
          {allPicked > 0 && allPicked < allKeys.length && <Minus className="absolute right-2 size-4" />}
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        {types.map(({ t, subs, shown }) => {
          const keys = subs.map((s) => s.key)
          const picked = keys.filter((k) => set.has(k)).length
          const all = picked === keys.length
          return (
            <React.Fragment key={t}>
              <DropdownMenuCheckboxItem checked={all} onCheckedChange={() => setKeys(keys, !all)} className="font-medium">
                {/* « Cabinets » coche tout : admins cabinet, gestionnaires, experts et fiches cabinet (point client 14/12) */}
                {t === "cabinet" ? "Cabinets" : CONTACT_TYPES[t]}
                {/* Coché en partie : un tiret à la place de la coche */}
                {picked > 0 && !all && <Minus className="absolute right-2 size-4" />}
              </DropdownMenuCheckboxItem>
              {shown.length > 1 &&
                shown.map((s) => (
                  <DropdownMenuCheckboxItem key={s.key} checked={set.has(s.key)} onCheckedChange={(c) => setKeys([s.key], c)} className="pl-6 text-muted-foreground">
                    {s.label}
                  </DropdownMenuCheckboxItem>
                ))}
            </React.Fragment>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Une ligne du tableau : une personne (avec ou sans compte) ou une organisation */
type Entry =
  | { kind: "person"; id: string; name: string; type: ContactType; label: string; p: PersonEntry; account: { status: AccountStatus; lastLoginAt?: string } | null; role?: string }
  | { kind: "org"; id: string; name: string; type: ContactType; label: string; o: Organisation }

type AddKind = "personnes" | "organisations" | "utilisateur"

export function AnnuairePage() {
  const { dossiers, accounts } = useStore()
  const { people, orgs } = useAnnuaire()
  const userRows = buildRows(dossiers, accounts)
  const [q, setQ] = React.useState("")
  const [types, setTypes] = React.useState<string[]>([])
  const [statuts, setStatuts] = React.useState<string[]>([])
  const [deps, setDeps] = React.useState<string[]>([])
  /** Lignes cochées pour l'export */
  const [selected, setSelected] = React.useState<Set<string>>(new Set())
  /** Ajout en cours : le choix personne / organisation / compte utilisateur se fait dans la modale */
  const [adding, setAdding] = React.useState<AddKind | null>(null)
  /** Fiche ouverte (id) */
  const [openPerson, setOpenPerson] = React.useState<string | null>(null)
  const [openUser, setOpenUser] = React.useState<string | null>(null)
  const [openOrg, setOpenOrg] = React.useState<string | null>(null)
  /** Cabinet saisi à l'ajout d'un expert : sa fiche s'ouvre en création, à compléter */
  const [creatingOrg, setCreatingOrg] = React.useState(false)
  /** Cabinet pour lequel on crée une fiche expert */
  const [newExpertFor, setNewExpertFor] = React.useState<Organisation | null>(null)
  const openRow = userRows.find((r) => r.key === openUser)

  const query = q.trim().toLowerCase()
  const matches = (...xs: (string | undefined)[]) => !query || xs.some((x) => x?.toLowerCase().includes(query))

  const entries: Entry[] = [
    ...people.map(
      (p): Entry => ({
        kind: "person",
        id: p.id,
        name: contactName(p),
        type: personContactType(p, orgs),
        label: personLabel(p),
        p,
        account: accountStatus(p, dossiers, accounts),
        // Même libellé que la liste « Rôle » de l'ajout (Gestionnaire Nereids, Gestionnaire Help You, Expert…)
        role: p.user ? roleLabel(p.user) : undefined,
      }),
    ),
    ...orgs.map((o): Entry => ({ kind: "org", id: o.id, name: o.nom, type: ORG_CONTACT_TYPE[o.type], label: ORG_TYPES[o.type].label, o })),
  ].sort((a, b) => a.name.localeCompare(b.name, "fr"))

  const typeKey = (e: Entry) => `${e.type}|${entrySubType(e)}`
  const statutOptions = [
    ...(["actif", "invitation", "inactif"] as AccountStatus[]).map((s) => ({ value: s, label: STATUS_LABEL[s] })),
    { value: "sans", label: "Sans compte" },
  ]
  // Départements présents dans l'annuaire (adresses + zones d'intervention)
  const depOptions = [
    ...new Set([
      ...[...people, ...orgs].map((x) => departementFromAddress(x.address)),
      ...people.flatMap((p) => (p.user?.role !== "client" ? (p.user?.departements ?? []) : [])),
    ]),
  ]
    .filter((d): d is string => !!d)
    .sort()
    .map((d) => ({ value: d, label: d }))

  const visible = entries.filter((e) => {
    if (types.length && !types.includes(typeKey(e))) return false
    if (e.kind === "person") {
      const p = e.p
      if (!matches(e.name, `${p.lastName} ${p.firstName}`, p.email, p.phone, p.org?.nom, p.user?.structure, ...(p.autresEmails ?? []).map((x) => x.email))) return false
      // « Sans connexion depuis 6 mois » reste un compte actif (simple alerte sur la ligne)
      const statut = !e.account ? "sans" : e.account.status === "dormant" ? "actif" : e.account.status
      if (statuts.length && !statuts.includes(statut)) return false
      if (deps.length && !personInDeps(p, deps)) return false
      return true
    }
    const o = e.o
    if (!matches(o.nom, o.email, o.phone, o.siret, ...(o.autresEmails ?? []).map((x) => x.email))) return false
    // Une organisation n'a pas de compte : le filtre Statut du compte ne la retient pas
    if (statuts.length) return false
    if (deps.length && !deps.includes(departementFromAddress(o.address) ?? "")) return false
    return true
  })
  const hasFilters = !!q || types.length > 0 || statuts.length > 0 || deps.length > 0

  const visibleIds = visible.map((x) => x.id)
  const allChecked = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id))
  const someChecked = !allChecked && visibleIds.some((id) => selected.has(id))
  const toggle = (id: string, on: boolean) =>
    setSelected((cur) => {
      const next = new Set(cur)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })

  /** Exporte la sélection, ou toute la liste affichée (filtres appliqués) */
  function exportRows() {
    const rows = selected.size ? entries.filter((e) => selected.has(e.id)) : visible
    downloadCsv(
      "annuaire",
      ["Nom", "Type de contact", "Rôle", "Organisation", "Fonction", "E-mail principal", "Autres e-mails", "Téléphone", "Adresse", "Département", "Zone d'intervention", "Statut du compte", "Dossiers en cours"],
      rows.map((e) => {
        if (e.kind === "org") {
          const o = e.o
          return [o.nom, CONTACT_TYPES[e.type], "", "", "", o.email, otherEmails(o.autresEmails), o.phone, o.address, departementFromAddress(o.address), "", "", orgDossiers(o, dossiers, people).filter(isActive).length]
        }
        const p = e.p
        return [
          [p.civilite, p.firstName, p.lastName].filter(Boolean).join(" ") || e.name,
          CONTACT_TYPES[e.type],
          e.role,
          p.org?.nom ?? (p.user && p.user.role !== "client" ? p.user.structure : ""),
          p.fonction,
          p.email,
          otherEmails(p.autresEmails),
          p.phone,
          p.address,
          departementFromAddress(p.address),
          zone(p),
          e.account ? STATUS_LABEL[e.account.status] : "Sans compte",
          p.user?.role === "admin" ? "Tous" : personDossiers(p, dossiers).filter(isActive).length,
        ]
      }),
    )
    toast.success(`${rows.length} fiche${rows.length > 1 ? "s" : ""} exportée${rows.length > 1 ? "s" : ""}`)
  }

  function openEntry(e: Entry) {
    if (e.kind === "org") return setOpenOrg(e.id)
    // Compte utilisateur (hors client) : la fiche du compte (rôle, zone d'intervention, actif / inactif)
    if (e.p.user && e.p.user.role !== "client") return setOpenUser(e.p.user.id)
    setOpenPerson(e.id)
  }

  // Une personne est soit un simple contact, soit un compte utilisateur (invitation) : choix sous « Une personne »
  const kindChoice = (value: AddKind) => (
    <>
      <KindChoice value={value} onChange={setAdding} />
      {value !== "organisations" && <AccessChoice account={value === "utilisateur"} onChange={(a) => setAdding(a ? "utilisateur" : "personnes")} />}
    </>
  )

  return (
    <>
      <PageHeader
        title="Annuaire"
        description="Toutes les personnes et organisations de l'outil, avec ou sans compte."
        actions={
          <Button onClick={() => setAdding("personnes")}>
            <Plus /> Ajouter
          </Button>
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2.5">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom, e-mail, téléphone, SIRET…" className="h-8 rounded-full pl-9" />
        </div>
        <TypeFilter entries={entries} value={types} onChange={setTypes} />
        <FilterPill value={statuts} onChange={setStatuts} label="Statut du compte" options={statutOptions} />
        <FilterPill value={deps} onChange={setDeps} label="Département" options={depOptions} />
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto"
            onClick={() => {
              setQ("")
              setTypes([])
              setStatuts([])
              setDeps([])
            }}
          >
            <X /> Effacer
          </Button>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 px-4 py-2">
          <p className="text-xs text-muted-foreground">
            {selected.size > 0 ? `${selected.size} sélectionnée${selected.size > 1 ? "s" : ""} sur ${visible.length}` : `${visible.length} fiche${visible.length > 1 ? "s" : ""}`}
          </p>
          <div className="flex items-center gap-2">
            {selected.size > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
                Désélectionner
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={exportRows} disabled={selected.size === 0 && visible.length === 0}>
              <Download /> {selected.size > 0 ? `Exporter la sélection (${selected.size})` : hasFilters ? "Exporter la liste" : "Tout exporter"}
            </Button>
          </div>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-10 pl-4">
                <Checkbox
                  aria-label="Tout sélectionner"
                  checked={allChecked}
                  indeterminate={someChecked}
                  onCheckedChange={(c) => setSelected(c ? new Set([...selected, ...visibleIds]) : new Set([...selected].filter((id) => !visibleIds.includes(id))))}
                />
              </TableHead>
              <TableHead>Nom</TableHead>
              <TableHead>Type de contact</TableHead>
              <TableHead>Département</TableHead>
              <TableHead>Téléphone</TableHead>
              <TableHead>Dossiers en cours</TableHead>
              <TableHead className="pr-4">Statut du compte</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.length === 0 && <EmptyRow cols={7} />}
            {visible.map((e) => (
              <TableRow key={`${e.kind}-${e.id}`} className="cursor-pointer" data-state={selected.has(e.id) ? "selected" : undefined} onClick={() => openEntry(e)}>
                {/* La case ne doit pas ouvrir la fiche */}
                <TableCell className="w-10 pl-4" onClick={(ev) => ev.stopPropagation()}>
                  <Checkbox aria-label={`Sélectionner ${e.name}`} checked={selected.has(e.id)} onCheckedChange={(c) => toggle(e.id, !!c)} />
                </TableCell>
                {e.kind === "person" ? (
                  <>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <UserAvatar user={e.p} role={e.p.user?.role ?? (e.p.isClient ? "client" : undefined)} className="size-8" />
                        <div className="min-w-0">
                          <div className="font-semibold text-brand-ink">{e.name}</div>
                          <EmailLine email={e.p.email} others={e.p.autresEmails} />
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{e.label}</TableCell>
                    <TableCell>
                      <DepCell address={e.p.address} zone={zone(e.p)} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{e.p.phone || "—"}</TableCell>
                    <TableCell className="tabular-nums">
                      {e.p.user?.role === "admin" ? <span className="text-muted-foreground">Tous</span> : personDossiers(e.p, dossiers).filter(isActive).length}
                    </TableCell>
                    <TableCell className="pr-4">{e.account ? <AccountBadge {...e.account} /> : <span className="text-sm text-muted-foreground">Sans compte</span>}</TableCell>
                  </>
                ) : (
                  <>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
                          <Building2 className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="font-semibold text-brand-ink">{e.name}</div>
                          <EmailLine email={e.o.email} others={e.o.autresEmails} />
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="flex items-center gap-2">
                        {e.label}
                        {e.o.type === "cabinet" && <AbonnementBadge abonnement={e.o.abonnement} />}
                      </span>
                    </TableCell>
                    <TableCell>
                      <DepCell address={e.o.address} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{e.o.phone || "—"}</TableCell>
                    <TableCell className="tabular-nums">{orgDossiers(e.o, dossiers, people).filter(isActive).length}</TableCell>
                    <TableCell className="pr-4 text-muted-foreground">—</TableCell>
                  </>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Un seul ajout : on choisit d'abord personne (contact ou compte utilisateur) ou organisation, le formulaire suit */}
      <Dialog open={!!adding} onOpenChange={(o) => !o && setAdding(null)}>
        <DialogContent>
          {adding === "personnes" && (
            <PersonDialog
              kindChoice={kindChoice(adding)}
              onOpen={(id) => {
                setAdding(null)
                setOpenPerson(id)
              }}
              onOpenOrg={(id, creating) => {
                setAdding(null)
                setOpenOrg(id)
                setCreatingOrg(!!creating)
              }}
              onDone={() => setAdding(null)}
            />
          )}
          {adding === "organisations" && (
            <OrgDialog
              kindChoice={kindChoice(adding)}
              onOpen={(id) => {
                setAdding(null)
                setOpenOrg(id)
              }}
              onOpenPerson={(id) => {
                setAdding(null)
                setOpenPerson(id)
              }}
              onAddExpert={(o) => {
                setAdding(null)
                setNewExpertFor(o)
              }}
              onDone={() => setAdding(null)}
            />
          )}
          {adding === "utilisateur" && <AddUser kindChoice={kindChoice(adding)} onDone={() => setAdding(null)} />}
        </DialogContent>
      </Dialog>

      <Dialog open={!!openRow} onOpenChange={(o) => !o && setOpenUser(null)}>
        <DialogContent>{openRow && <EditUser key={openRow.key} row={openRow} onDone={() => setOpenUser(null)} />}</DialogContent>
      </Dialog>

      <Dialog open={!!openPerson} onOpenChange={(o) => !o && setOpenPerson(null)}>
        <DialogContent>
          {openPerson && (
            <PersonDialog
              key={openPerson}
              entry={people.find((p) => p.id === openPerson)}
              onOpen={setOpenPerson}
              onOpenOrg={(id, creating) => {
                setOpenPerson(null)
                setOpenOrg(id)
                setCreatingOrg(!!creating)
              }}
              onDone={() => setOpenPerson(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!openOrg}
        onOpenChange={(o) => {
          if (o) return
          setOpenOrg(null)
          setCreatingOrg(false)
        }}
      >
        <DialogContent>
          {openOrg && (
            <OrgDialog
              key={openOrg}
              org={orgs.find((o) => o.id === openOrg)}
              creating={creatingOrg}
              onOpen={(id) => {
                setOpenOrg(id)
                setCreatingOrg(false)
              }}
              onOpenPerson={(id) => {
                setOpenOrg(null)
                setOpenPerson(id)
              }}
              onAddExpert={(o) => {
                setOpenOrg(null)
                setNewExpertFor(o)
              }}
              onDone={() => {
                setOpenOrg(null)
                setCreatingOrg(false)
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Expert créé depuis la fiche de son cabinet : même fiche que « Ajouter une personne », type et cabinet pré-remplis */}
      <Dialog open={!!newExpertFor} onOpenChange={(o) => !o && setNewExpertFor(null)}>
        <DialogContent>
          {newExpertFor && (
            <PersonDialog
              preset={{ type: "expert", org: newExpertFor.nom }}
              onOpen={(id) => {
                setNewExpertFor(null)
                setOpenPerson(id)
              }}
              onOpenOrg={(id) => {
                setNewExpertFor(null)
                setOpenOrg(id)
              }}
              onDone={(added) => {
                // Retour sur la fiche du cabinet, où le nouvel expert apparaît
                if (added) setOpenOrg(newExpertFor.id)
                setNewExpertFor(null)
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

/** Choix en tête de la modale d'ajout : personne ou organisation */
function KindChoice({ value, onChange }: { value: AddKind; onChange: (t: AddKind) => void }) {
  // Compte utilisateur = une personne avec un accès à l'outil
  const current = value === "utilisateur" ? "personnes" : value
  return (
    <div role="radiogroup" aria-label="Que voulez-vous ajouter ?" className="grid gap-3 sm:grid-cols-2">
      {(
        [
          ["personnes", "Une personne", UserIcon],
          ["organisations", "Une organisation", Building2],
        ] as const
      ).map(([id, label, Icon]) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={current === id}
          onClick={() => current !== id && onChange(id)}
          className={cn(
            "flex cursor-pointer items-center gap-2.5 rounded-lg border bg-card p-3 text-left text-sm font-medium transition-colors hover:border-brand",
            current === id && "border-brand bg-brand-soft/60 text-brand-ink",
          )}
        >
          <Icon className="size-4 shrink-0" />
          {label}
        </button>
      ))}
    </div>
  )
}

/** Personne ou organisation (garage, compagnie…) : simple contact de l'annuaire, ou compte utilisateur invité par e-mail */
function AccessChoice({ account, onChange, className }: { account: boolean; onChange: (account: boolean) => void; className?: string }) {
  return (
    <Field className={className}>
      <FieldLabel>Accès à l&apos;outil</FieldLabel>
      <RadioGroup value={account ? "compte" : "contact"} onValueChange={(v) => onChange(v === "compte")} className="grid gap-2 sm:grid-cols-2">
        {(
          [
            ["contact", "Contact", "Fiche de l'annuaire, sans compte"],
            ["compte", "Compte utilisateur", "Invitation par e-mail pour se connecter"],
          ] as const
        ).map(([id, label, hint]) => (
          <label
            key={id}
            className="flex cursor-pointer items-start gap-3 rounded-lg border bg-card p-3 transition-colors hover:border-brand/50 has-data-checked:border-brand has-data-checked:bg-brand-soft"
          >
            <RadioGroupItem value={id} className="mt-0.5" />
            <span className="min-w-0">
              <span className="block text-sm font-medium">{label}</span>
              <span className="block text-xs text-muted-foreground">{hint}</span>
            </span>
          </label>
        ))}
      </RadioGroup>
    </Field>
  )
}

function DepCell({ address, zone }: { address?: string; zone?: string }) {
  const dep = departementFromAddress(address)
  return (
    <>
      {dep ?? <span className="text-muted-foreground">—</span>}
      {zone && <div className="text-xs text-muted-foreground">Intervient : {zone}</div>}
    </>
  )
}

function EmptyRow({ cols }: { cols: number }) {
  return (
    <TableRow>
      <TableCell colSpan={cols} className="py-10 text-center text-muted-foreground">
        Aucune fiche ne correspond.
      </TableCell>
    </TableRow>
  )
}

function EmailLine({ email, others = [] }: { email?: string; others?: EmailSecondaire[] }) {
  return (
    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span className="truncate">{email || "—"}</span>
      {others.length > 0 && (
        <span className="shrink-0 rounded-full bg-muted px-1.5 font-medium" title={others.map((e) => `${e.label ? `${e.label} : ` : ""}${e.email}`).join("\n")}>
          +{others.length}
        </span>
      )}
    </div>
  )
}

// ─── Fiche personne ─────────────────────────────────────────────────────────

type PersonForm = {
  /** Personne sans compte uniquement (le rôle d'un utilisateur se gère dans la fiche de son compte) */
  type: PersonType | null
  civilite: string
  firstName: string
  lastName: string
  org: string
  /** Type de l'organisation si elle n'existe pas encore dans l'annuaire */
  orgType: OrgType
  email: string
  autresEmails: EmailSecondaire[]
  phone: string
  phone2: string
  address: string
}

function PersonDialog({
  entry,
  kindChoice,
  preset,
  onOpen,
  onOpenOrg,
  onDone,
}: {
  entry?: PersonEntry
  /** Ajout depuis l'annuaire : choix personne / organisation, au-dessus du formulaire */
  kindChoice?: React.ReactNode
  /** Nouvelle fiche pré-remplie (expert créé depuis la fiche de son cabinet) */
  preset?: { type: PersonType; org: string }
  onOpen: (id: string) => void
  /** creating : cabinet tout juste saisi, sa fiche s'ouvre en création */
  onOpenOrg: (id: string, creating?: boolean) => void
  /** added : une fiche a été enregistrée */
  onDone: (added?: boolean) => void
}) {
  const { dossiers, accounts, updateAccount, saveContact, saveOrg } = useStore()
  const { people, orgs } = useAnnuaire()
  const user = entry?.user
  const [v, setV] = React.useState<PersonForm>({
    type: entry ? (entry.type ?? (entry.isClient ? "client" : "autre")) : (preset?.type ?? null),
    civilite: entry?.civilite ?? "",
    firstName: entry?.firstName ?? "",
    lastName: entry?.lastName ?? "",
    org: entry?.org?.nom ?? (user && ROLE_ORG[user.role] ? (user.structure ?? "") : (preset?.org ?? "")),
    orgType: (user && ROLE_ORG[user.role]) ?? "autre",
    email: entry?.email ?? "",
    autresEmails: entry?.autresEmails ?? [],
    phone: entry?.phone ?? "",
    phone2: entry?.phone2 ?? "",
    address: entry?.address ?? "",
  })
  const [tried, setTried] = React.useState(false)
  const set = <K extends keyof PersonForm>(k: K, val: PersonForm[K]) => setV((p) => ({ ...p, [k]: val }))
  // Organisation imposée par le rôle (utilisateur) ou par le type choisi (expert → cabinet…).
  // Les admins Nereids et gestionnaires Help You n'ont pas d'organisation dans l'annuaire (structure interne)
  const orgType = user ? ROLE_ORG[user.role] : v.type ? PERSON_TYPES[v.type].org : undefined
  const hasOrg = user ? !!orgType : !!v.type
  const missingType = !user && !v.type
  // Un expert est toujours rattaché à un cabinet
  const orgRequired = !user && v.type === "expert"
  const missingOrg = orgRequired && !v.org.trim()
  const missingName = !v.lastName.trim() && !v.firstName.trim()
  const missingEmail = !!user && !/^\S+@\S+\.\S+$/.test(v.email.trim())

  const orgChoices = orgType ? orgs.filter((o) => o.type === orgType) : orgs
  const existingOrg = orgByName(v.org, orgChoices)
  // Nouvel expert dont le cabinet n'est pas dans l'annuaire : on enchaîne sur la fiche du cabinet à compléter
  const newCabinet = !entry && orgRequired && !!v.org.trim() && !existingOrg
  const similar = similarPeople(people, { ...v, autresEmails: cleanEmails(v.autresEmails) }, entry?.id)
  const account = entry ? accountStatus(entry, dossiers, accounts) : null
  const linked = entry ? personDossiers(entry, dossiers).sort((a, b) => Number(isActive(b)) - Number(isActive(a)) || b.createdAt.localeCompare(a.createdAt)) : []

  function save(e: React.FormEvent) {
    e.preventDefault()
    setTried(true)
    if (missingType || missingOrg || missingName || missingEmail) return
    const autresEmails = cleanEmails(v.autresEmails)
    const base = {
      civilite: v.civilite || undefined,
      firstName: v.firstName.trim(),
      lastName: v.lastName.trim(),
      email: v.email.trim() || undefined,
      autresEmails: autresEmails.length ? autresEmails : undefined,
      phone: v.phone.trim() || undefined,
      phone2: v.phone2.trim() || undefined,
      address: v.address.trim() || undefined,
    }
    // Nouvelle organisation saisie : on crée sa fiche
    let orgId = existingOrg?.id
    if (hasOrg && v.org.trim() && !existingOrg) {
      const o: Organisation = { id: orgIdFor(v.org), type: orgType ?? v.orgType, nom: v.org.trim() }
      saveOrg(o)
      orgId = o.id
    }
    if (user) {
      const now = new Date().toISOString()
      const structure = orgType ? (existingOrg?.nom ?? v.org.trim()) : undefined
      updateAccount(user.id, (a) => ({
        // Compte de démo déjà actif : la modification ne le repasse pas en invitation en attente
        ...(a ?? (USERS.some((u) => u.id === user.id) ? { invitedAt: now, activatedAt: now } : { invitedAt: now })),
        profile: { ...a?.profile, ...base, email: base.email ?? user.email, phone: base.phone ?? "", ...(structure && { structure }) },
      }))
    } else {
      const c: Contact = {
        id: entry?.id ?? `c-n-${Date.now().toString(36)}`,
        type: v.type ?? undefined,
        ...base,
        fonction: entry?.fonction,
        orgId: hasOrg && v.org.trim() ? orgId : undefined,
      }
      saveContact(c)
    }
    toast.success(entry ? "Fiche modifiée" : "Personne ajoutée à l'annuaire")
    if (newCabinet && orgId) onOpenOrg(orgId, true)
    else onDone(true)
  }

  return (
    <form onSubmit={save} noValidate className="grid gap-5">
      <DialogHeader>
        {entry && <UserAvatar user={entry} role={user?.role ?? (entry.isClient ? "client" : undefined)} className="mb-1 size-11 text-sm" />}
        <DialogTitle>{entry ? contactName(entry) : kindChoice ? "Ajouter à l'annuaire" : "Ajouter une personne"}</DialogTitle>
        {/* Ajout depuis l'annuaire : pas de sous-titre sous « Ajouter à l'annuaire » */}
        {(entry || !kindChoice) && (
          <DialogDescription>{entry ? personKind(entry) : "Client, contact d'une compagnie, d'un garage… sans compte dans l'outil."}</DialogDescription>
        )}
      </DialogHeader>
      {kindChoice}

      <div className="grid gap-4">
        {entry && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-muted/60 px-3 py-2.5">
            <span className="text-sm text-muted-foreground">Compte</span>
            {account ? <AccountBadge {...account} /> : <span className="text-sm font-medium">Sans compte</span>}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          {!user && (
            <Field data-invalid={(tried && missingType) || undefined} className="sm:col-span-2">
              <FieldLabel htmlFor="p-type">Type</FieldLabel>
              <SimpleSelect
                id="p-type"
                placeholder="Choisir"
                value={v.type}
                // L'organisation dépend du type : on la vide si elle n'est plus du bon type
                onChange={(t) =>
                  t &&
                  setV((p) => {
                    const org = PERSON_TYPES[t as PersonType].org
                    const keep = !org || orgByName(p.org, orgs)?.type === org
                    return { ...p, type: t as PersonType, org: keep ? p.org : "" }
                  })
                }
                // Réparateur (garage) et compagnie d'assurance sont des organisations : plus proposés pour une nouvelle personne
                options={(Object.keys(PERSON_TYPES) as PersonType[])
                  .filter((t) => !ORG_ONLY_TYPES.includes(t) || v.type === t)
                  .map((t) => ({ value: t, label: PERSON_TYPES[t].label }))}
              />
            </Field>
          )}
          <Field className="sm:col-span-2 sm:max-w-xs">
            <FieldLabel htmlFor="p-civilite">Civilité (optionnel)</FieldLabel>
            <SimpleSelect
              id="p-civilite"
              placeholder="Choisir"
              value={v.civilite || null}
              onChange={(c) => set("civilite", c ?? "")}
              options={CIVILITES.map((c) => ({ value: c, label: c }))}
            />
          </Field>
          <Field data-invalid={(tried && missingName) || undefined}>
            <FieldLabel htmlFor="p-first">Prénom</FieldLabel>
            <Input id="p-first" value={v.firstName} onChange={(e) => set("firstName", e.target.value)} />
          </Field>
          <Field data-invalid={(tried && missingName) || undefined}>
            <FieldLabel htmlFor="p-last">Nom</FieldLabel>
            <Input id="p-last" value={v.lastName} onChange={(e) => set("lastName", e.target.value)} />
          </Field>
          {hasOrg && (
            <Field data-invalid={(tried && missingOrg) || undefined} className="sm:col-span-2">
              <FieldLabel htmlFor="p-org">
                {orgType === "cabinet" ? "Cabinet" : orgType ? ORG_TYPES[orgType].label : "Organisation"}
                {!user && !orgRequired && " (optionnel)"}
              </FieldLabel>
              <SuggestInput
                id="p-org"
                value={v.org}
                aria-invalid={(tried && missingOrg) || undefined}
                placeholder="Rechercher dans l'annuaire"
                onChange={(e) => set("org", e.target.value)}
                suggestions={existingOrg ? [] : searchOrgs(orgChoices, v.org).map(orgSuggestion)}
                onPick={(id) => set("org", orgs.find((o) => o.id === id)?.nom ?? v.org)}
              />
              {v.org.trim() && !existingOrg && (
                <FieldDescription>
                  {newCabinet
                    ? "Ce cabinet n'est pas dans l'annuaire : après l'ajout de l'expert, vous compléterez sa fiche cabinet."
                    : "Nouvelle organisation : sa fiche sera créée dans l'annuaire."}
                </FieldDescription>
              )}
            </Field>
          )}
          {hasOrg && !orgType && v.org.trim() && !existingOrg && (
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="p-orgtype">Type de l&apos;organisation</FieldLabel>
              <SimpleSelect
                id="p-orgtype"
                value={v.orgType}
                onChange={(t) => t && set("orgType", t as OrgType)}
                options={(Object.keys(ORG_TYPES) as OrgType[]).map((t) => ({ value: t, label: ORG_TYPES[t].label }))}
              />
            </Field>
          )}
          <div className="sm:col-span-2">
            <EmailsField
              id="p"
              value={{ email: v.email, autresEmails: v.autresEmails }}
              onChange={(e) => setV((p) => ({ ...p, ...e }))}
              invalid={tried && missingEmail}
              description={user ? "Utilisé pour la connexion et les notifications." : "Repris par défaut dans les dossiers."}
            />
          </div>
          <Field>
            <FieldLabel htmlFor="p-phone">Téléphone</FieldLabel>
            <Input id="p-phone" type="tel" value={v.phone} onChange={(e) => set("phone", e.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="p-phone2">Deuxième téléphone (optionnel)</FieldLabel>
            <Input id="p-phone2" type="tel" value={v.phone2} onChange={(e) => set("phone2", e.target.value)} />
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="p-address">Adresse postale</FieldLabel>
            <Input id="p-address" placeholder="N°, rue, code postal, ville" value={v.address} onChange={(e) => set("address", e.target.value)} />
          </Field>
        </div>

        <SimilarAlert
          title={entry ? "Doublon possible" : "Déjà dans l'annuaire ?"}
          action="Ouvrir cette fiche"
          items={similar.map((s) => ({ ...s, entry: personSuggestion(s.entry) }))}
          onUse={onOpen}
        />

        {entry && (
          <p className="text-xs text-muted-foreground">Les dossiers existants gardent les infos saisies à leur création : seuls les nouveaux dossiers reprendront cette fiche.</p>
        )}

        {entry?.org && (
          <LinkedSection title="Organisation">
            <button type="button" onClick={() => onOpenOrg(entry.org!.id)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-muted/50">
              <Building2 className="size-4 text-muted-foreground" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-brand-ink">{entry.org.nom}</span>
                <span className="block text-xs text-muted-foreground">{ORG_TYPES[entry.org.type].label}</span>
              </span>
            </button>
          </LinkedSection>
        )}

        {entry && user?.role !== "admin" && <DossierLinks dossiers={linked} />}
      </div>

      <DialogFooter sticky>
        <Button type="button" variant="outline" onClick={() => onDone()}>
          Annuler
        </Button>
        <Button type="submit">{entry ? "Enregistrer" : newCabinet ? "Ajouter et créer la fiche cabinet" : "Ajouter"}</Button>
      </DialogFooter>
    </form>
  )
}

// ─── Fiche organisation ───────────────────────────────────────────────────────

/** Types qui sont toujours une organisation, jamais une personne */
const ORG_ONLY_TYPES: PersonType[] = ["reparateur", "assurance"]

/** Organisations qui peuvent avoir leur propre compte : cabinet (administrateur cabinet), réparateur, compagnie, intervenant suiveur et autre (droits du suiveur) */
const ORG_ACCOUNT_ROLE: Partial<Record<OrgType, RoleId>> = { cabinet: "admin_cabinet", garage: "reparateur", assurance: "suiveur", juridique: "suiveur", autre: "suiveur" }

function OrgDialog({
  org,
  creating,
  kindChoice,
  onOpen,
  onOpenPerson,
  onAddExpert,
  onDone,
}: {
  org?: Organisation
  /** Ajout depuis l'annuaire : choix personne / organisation, au-dessus du formulaire */
  kindChoice?: React.ReactNode
  /** Fiche créée à l'ajout d'un expert (nom déjà saisi) : présentée comme une création */
  creating?: boolean
  onOpen: (id: string) => void
  onOpenPerson: (id: string) => void
  onAddExpert: (cabinet: Organisation) => void
  /** added : une fiche a été enregistrée */
  onDone: (added?: boolean) => void
}) {
  const { dossiers, saveOrg, inviteUser } = useStore()
  const { people, orgs } = useAnnuaire()
  /** Ajout d'un garage ou d'une compagnie avec un compte : l'organisation se connecte avec son e-mail principal */
  const [compte, setCompte] = React.useState(false)
  const [v, setV] = React.useState({
    type: org?.type ?? ("assurance" as OrgType),
    nom: org?.nom ?? "",
    abonnement: (org?.abonnement ?? null) as Abonnement | null,
    maxExperts: org?.maxExperts?.toString() ?? "",
    siret: org?.siret ?? "",
    email: org?.email ?? "",
    autresEmails: org?.autresEmails ?? [],
    phone: org?.phone ?? "",
    address: org?.address ?? "",
  })
  const [tried, setTried] = React.useState(false)
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV((p) => ({ ...p, [k]: val }))
  const missingNom = !v.nom.trim()
  // Cabinet d'expertise : l'abonnement souscrit est obligatoire (il fixe les droits des gestionnaires sur ses dossiers)
  const missingAbonnement = v.type === "cabinet" && !v.abonnement
  const canHaveAccount = !org && !!kindChoice
  const accountRole = canHaveAccount ? ORG_ACCOUNT_ROLE[v.type] : undefined
  const account = compte && !!accountRole
  const missingEmail = account && !/^\S+@\S+\.\S+$/.test(v.email.trim())
  const similar = similarOrgs(orgs, v, org?.id)
  const members = org ? people.filter((p) => p.orgId === org.id) : []
  const linked = org ? orgDossiers(org, dossiers, people).sort((a, b) => Number(isActive(b)) - Number(isActive(a)) || b.createdAt.localeCompare(a.createdAt)) : []

  function save(e: React.FormEvent) {
    e.preventDefault()
    setTried(true)
    if (missingNom || missingAbonnement || missingEmail) return
    const autresEmails = cleanEmails(v.autresEmails)
    saveOrg({
      // Garde le RIB et le logo renseignés par le cabinet
      ...org,
      id: org?.id ?? orgIdFor(v.nom),
      type: v.type,
      nom: v.nom.trim(),
      abonnement: v.type === "cabinet" ? v.abonnement! : undefined,
      maxExperts: v.type === "cabinet" && Number(v.maxExperts) > 0 ? Number(v.maxExperts) : undefined,
      siret: v.siret.trim() || undefined,
      email: v.email.trim() || undefined,
      autresEmails: autresEmails.length ? autresEmails : undefined,
      phone: v.phone.trim() || undefined,
      address: v.address.trim() || undefined,
    })
    if (account && accountRole) {
      // Compte sans prénom ni nom : affiché sous le nom de l'organisation
      inviteUser({
        id: `u-n-${Date.now().toString(36)}`,
        role: accountRole,
        firstName: "",
        lastName: "",
        email: v.email.trim(),
        autresEmails: autresEmails.length ? autresEmails : undefined,
        phone: v.phone.trim(),
        structure: v.nom.trim(),
        fonction: "",
        address: v.address.trim() || undefined,
        // « Autre » : droits d'un suiveur, affiché « Autre »
        ...(v.type === "autre" && { autre: true }),
      })
      toast.success("Invitation envoyée", { description: `${v.nom.trim()} recevra un e-mail pour activer son compte.` })
    } else toast.success(creating ? "Fiche cabinet créée" : org ? "Fiche modifiée" : "Organisation ajoutée à l'annuaire")
    onDone(true)
  }

  return (
    <form onSubmit={save} noValidate className="grid gap-5">
      <DialogHeader>
        {org && !creating && (
          <span className="mb-1 grid size-11 place-items-center rounded-full bg-muted text-muted-foreground">
            <Building2 className="size-5" />
          </span>
        )}
        <DialogTitle>{creating ? "Créer la fiche cabinet" : org ? org.nom : "Ajouter à l'annuaire"}</DialogTitle>
        {(creating || org) && <DialogDescription>{creating ? "L'expert est ajouté. Complétez la fiche de son cabinet." : org && ORG_TYPES[org.type].label}</DialogDescription>}
      </DialogHeader>
      {kindChoice}
      {/* Compte utilisateur : seuls les types qui ont un compte (cabinet, réparateur, compagnie, protection juridique) restent proposés */}
      {canHaveAccount && (
        <AccessChoice
          account={compte}
          onChange={(a) => {
            setCompte(a)
            if (a && !ORG_ACCOUNT_ROLE[v.type]) set("type", "garage")
          }}
        />
      )}

      <div className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="o-type">Type</FieldLabel>
            <SimpleSelect
              id="o-type"
              value={v.type}
              onChange={(t) => t && set("type", t as OrgType)}
              options={(Object.keys(ORG_TYPES) as OrgType[])
                .filter((t) => !compte || ORG_ACCOUNT_ROLE[t])
                .map((t) => ({ value: t, label: ORG_TYPES[t].label }))}
            />
          </Field>
          {v.type === "cabinet" && (
            <Field data-invalid={(tried && missingAbonnement) || undefined} className="sm:col-span-2">
              <FieldLabel htmlFor="o-abonnement">Abonnement souscrit</FieldLabel>
              <SimpleSelect
                id="o-abonnement"
                placeholder="Choisir"
                value={v.abonnement}
                onChange={(a) => set("abonnement", a as Abonnement | null)}
                options={(Object.keys(ABONNEMENTS) as Abonnement[]).map((a) => ({ value: a, label: ABONNEMENTS[a].label }))}
              />
              <FieldDescription>
                {v.abonnement ? ABONNEMENTS[v.abonnement].detail : "Fixe les droits des gestionnaires Help You sur les dossiers de ce cabinet."}
              </FieldDescription>
            </Field>
          )}
          {v.type === "cabinet" && (
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="o-max">Nombre d&apos;experts prévu au contrat</FieldLabel>
              <Input id="o-max" inputMode="numeric" value={v.maxExperts} onChange={(e) => set("maxExperts", e.target.value.replace(/\D/g, ""))} className="sm:max-w-40" />
              <FieldDescription>Au-delà, le cabinet ne peut plus ajouter d&apos;expert. Vide : pas de limite.</FieldDescription>
            </Field>
          )}
          <Field data-invalid={(tried && missingNom) || undefined}>
            <FieldLabel htmlFor="o-nom">Nom</FieldLabel>
            <Input id="o-nom" value={v.nom} onChange={(e) => set("nom", e.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="o-siret">N° de SIRET</FieldLabel>
            <Input id="o-siret" inputMode="numeric" placeholder="14 chiffres" value={v.siret} onChange={(e) => set("siret", e.target.value)} />
          </Field>
          <div className="sm:col-span-2">
            <EmailsField
              id="o"
              value={{ email: v.email, autresEmails: v.autresEmails }}
              onChange={(e) => setV((p) => ({ ...p, ...e }))}
              invalid={tried && missingEmail}
              description={account ? "" : "Repris par défaut dans les dossiers."}
            />
          </div>
          <Field>
            <FieldLabel htmlFor="o-phone">Téléphone</FieldLabel>
            <Input id="o-phone" type="tel" value={v.phone} onChange={(e) => set("phone", e.target.value)} />
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="o-address">Adresse postale</FieldLabel>
            <Input id="o-address" placeholder="N°, rue, code postal, ville" value={v.address} onChange={(e) => set("address", e.target.value)} />
          </Field>
        </div>

        <SimilarAlert
          title={org ? "Doublon possible" : "Déjà dans l'annuaire ?"}
          action="Ouvrir cette fiche"
          items={similar.map((s) => ({ ...s, entry: orgSuggestion(s.entry) }))}
          onUse={onOpen}
        />

        {org && (
          <p className="text-xs text-muted-foreground">Les dossiers existants gardent les infos saisies à leur création : seuls les nouveaux dossiers reprendront cette fiche.</p>
        )}

        {org && (
          <LinkedSection title={`${org.type === "cabinet" ? "Experts" : "Personnes"} (${members.length})`}>
            {members.length === 0 ? (
              <p className="px-3 py-2.5 text-sm text-muted-foreground">Aucune personne rattachée.</p>
            ) : (
              members.map((p) => (
                <button key={p.id} type="button" onClick={() => onOpenPerson(p.id)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-muted/50">
                  <UserAvatar user={p} role={p.user?.role} className="size-7" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-brand-ink">{contactName(p)}</span>
                    <span className="block truncate text-xs text-muted-foreground">{[personKind(p), p.email].filter(Boolean).join(" · ")}</span>
                  </span>
                </button>
              ))
            )}
            {org.type === "cabinet" && (
              <button type="button" onClick={() => onAddExpert(org)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm font-medium text-brand-ink hover:bg-muted/50">
                <UserPlus className="size-4" /> Créer une fiche expert
              </button>
            )}
          </LinkedSection>
        )}

        {org && <DossierLinks dossiers={linked} />}
      </div>

      <DialogFooter sticky>
        <Button type="button" variant="outline" onClick={() => onDone()}>
          Annuler
        </Button>
        {account ? (
          <Button type="submit">
            <Send /> Envoyer l&apos;invitation
          </Button>
        ) : (
          <Button type="submit">{creating ? "Créer la fiche cabinet" : org ? "Enregistrer" : "Ajouter"}</Button>
        )}
      </DialogFooter>
    </form>
  )
}

// ─── Éléments communs ─────────────────────────────────────────────────────────

function LinkedSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-t pt-5">
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      <div className="divide-y rounded-lg border">{children}</div>
    </div>
  )
}

function DossierLinks({ dossiers }: { dossiers: Dossier[] }) {
  const { href } = useRole()
  return (
    <LinkedSection title={`Dossiers (${dossiers.length})`}>
      {dossiers.length === 0 ? (
        <p className="px-3 py-2.5 text-sm text-muted-foreground">Aucun dossier.</p>
      ) : (
        dossiers.map((d) => (
          <Link key={d.id} href={href(`dossiers/${d.id}`)} className={cn("flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-muted/50")}>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-brand-ink">{d.ref}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {personneName(d.client)} · {d.vehicule.marque} {d.vehicule.modele}
              </span>
            </span>
            <StatusBadge status={d.status as StatusId} />
          </Link>
        ))
      )}
    </LinkedSection>
  )
}
