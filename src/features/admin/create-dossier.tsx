"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  BookUser,
  Car,
  Check,
  ChevronDown,
  CircleDashed,
  Gavel,
  Paperclip,
  Plus,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from "lucide-react"

import { useRole } from "@/components/app-shell/role-context"
import { DateInput } from "@/components/date-input"
import { DictableTextarea } from "@/components/dictable-textarea"
import { MultiSelect } from "@/components/multi-select"
import { Logo } from "@/components/logo"
import { SimpleSelect } from "@/components/simple-select"
import { SearchSelect } from "@/components/search-select"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  DOC_CATEGORIES,
  CIVILITES,
  DOSSIER_TYPES,
  LITIGE_ASSUR_TYPES,
  OBJETS_MISSION,
  OBJETS_PANNE,
  REGION_DEPARTEMENTS,
  SINISTRE_TYPES,
  TYPES_FRAIS,
  TYPES_MISSION,
  allUsers,
  compagnieLabel,
  daysFromNow,
  departementRegion,
  expectedDocs,
  fullName,
  personneName,
  type DocCategory,
  type Dossier,
  type DossierType,
  type LitigeAssurantielType,
  type OuiNonNsp,
  type Personne,
  type SinistreType,
  type TimelineEvent,
  type User,
  dossierRef,
  isDisabled,
} from "@/lib/data"
import { fromDateInput } from "@/features/dossier/dossier-edit"
import { formatDateTime } from "@/lib/format"
import { NewUserForm } from "@/features/admin/user-form"
import { SimilarAlert, SuggestInput, orgSuggestion, personSuggestion } from "@/features/annuaire/annuaire-fields"
import { norm, searchOrgs, searchPeople, similarOrgs, similarPeople, useAnnuaire, type OrgType } from "@/lib/annuaire"
import { nextDossierRef, useStore } from "@/lib/store"
import { cn } from "@/lib/utils"

/** Client ou propriétaire en cours de saisie */
export type PersonneForm = {
  kind: "physique" | "morale"
  civilite?: string
  firstName: string
  lastName: string
  societe: string
  siret: string
  phone: string
  /** Deuxième téléphone et deuxième e-mail (facultatifs) */
  phone2: string
  email: string
  email2: string
  address: string
  /** Fiche de l'annuaire choisie (ses infos sont copiées dans le dossier) */
  contactId?: string
}

export const EMPTY_PERSONNE: PersonneForm = { kind: "physique", firstName: "", lastName: "", societe: "", siret: "", phone: "", phone2: "", email: "", email2: "", address: "" }

type Form = {
  type?: DossierType
  sinistreType?: SinistreType
  litigeType?: LitigeAssurantielType
  /** Département d'intervention (la région en est déduite) */
  departement: string | null
  client: PersonneForm
  /** Le mandant est-il le propriétaire du véhicule ? Coché par défaut */
  clientProprietaire: boolean
  proprietaire: PersonneForm
  /** Le mandant est-il le lésé ? Coché par défaut (point client 11/12 : mandant, lésé et propriétaire peuvent être 3 personnes) */
  mandantLese: boolean
  lese: PersonneForm
  vehicule: { marque: string; modele: string; immat: string; vin: string }
  compagnie: { nom: string; email: string; email2: string; phone: string; phone2: string; address: string; reference: string }
  tiers: { nom: string; phone: string; phone2: string; email: string; email2: string }[]
  probleme: { description: string; date: string }
  docs: Partial<Record<DocCategory, string[]>>
  autres: string[]
  gestionnaire: string | null
  expert: string | null
  reparateur: string | null
  /** Envoyer le dossier au client (invitation e-mail) — activé par défaut, sauf pour les sinistres */
  clientAccount: boolean
  /** Sinistre : objet de la mission */
  objetMission: string | null
  /** Litige automobile : type de mission, objets de la panne ou du litige (choix multiple) */
  typeMission: string | null
  objetsPanne: string[]
  panneAutre: string
  /** Litige assurantiel : précision quand l'objet du litige est « Autre » */
  litigeAutre: string
  /** Litige assurantiel : cabinet d'expertise visé */
  cabinet: { nom: string; email: string; email2: string; phone: string; phone2: string; address: string; reference: string }
  /** Lieu d'expertise (ou le réparateur) et date si elle est déjà fixée */
  lieu: { nom: string; adresse: string; phone: string; phone2: string; email: string; email2: string; estReparateur: boolean }
  dateExpertise: string
  /** Immobilisation du véhicule et frais de gardiennage (tous les types de dossier) */
  immobilise: OuiNonNsp | null
  lieuImmoIdem: boolean
  lieuImmo: string
  frais: OuiNonNsp | null
  typeFrais: string
  /** Frais de gardiennage : depuis le / jusqu'au (facultatif) et montant TTC par jour */
  fraisDepuis: string
  fraisJusqua: string
  fraisMontant: string
  /** Notes libres qui alimentent l'onglet Général */
  declaration: string
  souhait: string
  /** Honoraires et envoi */
  prix: string
  prixMode: "ttc" | "ht"
  afficherPrix: boolean
  obsTarif: string
  signatureMandat: boolean
}

const EMPTY: Form = {
  departement: null,
  client: EMPTY_PERSONNE,
  clientProprietaire: true,
  proprietaire: EMPTY_PERSONNE,
  mandantLese: true,
  lese: EMPTY_PERSONNE,
  vehicule: { marque: "", modele: "", immat: "", vin: "" },
  compagnie: { nom: "", email: "", email2: "", phone: "", phone2: "", address: "", reference: "" },
  tiers: [{ nom: "", phone: "", phone2: "", email: "", email2: "" }],
  probleme: { description: "", date: "" },
  docs: {},
  autres: [],
  gestionnaire: null,
  expert: null,
  reparateur: null,
  clientAccount: true,
  objetMission: null,
  typeMission: null,
  objetsPanne: [],
  panneAutre: "",
  litigeAutre: "",
  cabinet: { nom: "", email: "", email2: "", phone: "", phone2: "", address: "", reference: "" },
  lieu: { nom: "", adresse: "", phone: "", phone2: "", email: "", email2: "", estReparateur: false },
  dateExpertise: "",
  immobilise: null,
  lieuImmoIdem: true,
  lieuImmo: "",
  frais: null,
  typeFrais: TYPES_FRAIS[0],
  fraisDepuis: "",
  fraisJusqua: "",
  fraisMontant: "",
  declaration: "",
  souhait: "",
  prix: "",
  prixMode: "ttc",
  afficherPrix: true,
  obsTarif: "",
  signatureMandat: true,
}

const TYPE_ICONS: Record<DossierType, React.ComponentType<{ className?: string }>> = {
  sinistre: Car,
  litige_auto: Gavel,
  litige_assurantiel: ShieldAlert,
}

const FAKE_FILES: Partial<Record<DocCategory, string>> = {
  constat: "Constat amiable.pdf",
  carte_grise: "Carte grise.pdf",
  photos: "Photo dommage.jpg",
  facture_achat: "Facture d'achat.pdf",
  facture: "Facture réparation.pdf",
  entretien: "Factures d'entretien.pdf",
  controle_technique: "Contrôle technique.pdf",
  recherche_marche: "Annonces similaires.pdf",
  rapport_compagnie: "Rapport compagnie.pdf",
}

// ─── Données fictives pour les champs laissés vides ─────────────────────────
export const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]
export const digits = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join("")
export const letters = (n: number) => Array.from({ length: n }, () => pick("ABCDEFGHJKLMNPQRSTVWXYZ".split(""))).join("")
const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "")

const FIRST_NAMES = ["Camille", "Lucas", "Manon", "Hugo", "Léa", "Thomas", "Chloé", "Nicolas", "Sarah", "Julien", "Inès", "Antoine"]
const LAST_NAMES = ["Martin", "Bernard", "Dubois", "Moreau", "Laurent", "Girard", "Roux", "Fournier", "Morel", "Lefèvre", "Mercier", "Blanc"]
const VEHICULES: [string, string][] = [
  ["Peugeot", "308"], ["Renault", "Clio"], ["Citroën", "C3"], ["Volkswagen", "Golf"], ["Toyota", "Yaris"],
  ["Dacia", "Sandero"], ["BMW", "Série 1"], ["Audi", "A3"], ["Tesla", "Model 3"], ["Fiat", "500"],
]
const COMPAGNIES = ["AXA", "Allianz", "MAIF", "MACIF", "Groupama", "Matmut", "GMF", "Generali"]
const TIERS = ["Garage du Centre", "Auto Services Lyon", "Carrosserie Martin", "Vendeur particulier"]
const SOCIETES = ["Transports Vial", "Ambulances du Velay", "Taxi Forez", "BTP Rhône Services", "Location Auto 43"]
const ADRESSES = [
  "12 rue de la République, 43000 Le Puy-en-Velay",
  "5 avenue de la Libération, 42000 Saint-Étienne",
  "28 boulevard Gambetta, 43200 Yssingeaux",
  "3 place Bellecour, 69002 Lyon",
]

/** Personne laissée incomplète : on remplit les vides avec des données fictives */
export function personneDefaults(p: PersonneForm): PersonneForm {
  const firstName = p.firstName.trim() || pick(FIRST_NAMES)
  const lastName = p.lastName.trim() || pick(LAST_NAMES)
  const societe = p.societe.trim() || pick(SOCIETES)
  const morale = p.kind === "morale"
  return {
    ...p,
    firstName: morale ? "" : firstName,
    lastName: morale ? "" : lastName,
    societe: morale ? societe : "",
    siret: morale ? p.siret.trim() || `${digits(3)} ${digits(3)} ${digits(3)} ${digits(5)}` : "",
    phone: p.phone.trim() || `06 ${digits(2)} ${digits(2)} ${digits(2)} ${digits(2)}`,
    email: p.email.trim() || (morale ? `contact@${slug(societe)}.fr` : `${slug(firstName)}.${slug(lastName)}@gmail.com`),
    address: p.address.trim() || pick(ADRESSES),
  }
}

export const toPersonne = (p: PersonneForm): Personne => ({
  kind: p.kind === "morale" ? "morale" : undefined,
  civilite: p.kind === "morale" ? undefined : p.civilite || undefined,
  firstName: p.firstName,
  lastName: p.lastName,
  societe: p.societe || undefined,
  siret: p.siret || undefined,
  phone: p.phone,
  phone2: p.phone2.trim() || undefined,
  email: p.email,
  email2: p.email2.trim() || undefined,
  address: p.address || undefined,
  contactId: p.contactId,
})

export const DEPARTEMENTS = Object.values(REGION_DEPARTEMENTS)
  .flat()
  .sort()
  .map((d) => ({ value: d, label: d }))
const DESCRIPTIONS = [
  "Choc arrière à un feu rouge, pare-choc et hayon endommagés.",
  "Réparation non conforme après passage au garage, bruit persistant au freinage.",
  "Indemnisation proposée jugée insuffisante par le client.",
  "Accrochage en stationnement, portière avant gauche enfoncée.",
]

function withRandomDefaults(f: Form): Form {
  const type = f.type ?? pick(Object.keys(DOSSIER_TYPES) as DossierType[])
  const [marque, modele] = pick(VEHICULES)
  const compagnie = pick(COMPAGNIES)
  return {
    ...f,
    type,
    sinistreType: type === "sinistre" ? (f.sinistreType ?? pick(Object.keys(SINISTRE_TYPES) as SinistreType[])) : undefined,
    litigeType:
      type === "litige_assurantiel"
        ? (f.litigeType ?? pick((Object.keys(LITIGE_ASSUR_TYPES) as LitigeAssurantielType[]).filter((l) => l !== "autre")))
        : undefined,
    objetMission: type === "sinistre" ? (f.objetMission ?? pick(OBJETS_MISSION)) : null,
    typeMission: type === "litige_auto" ? (f.typeMission ?? pick(TYPES_MISSION)) : null,
    objetsPanne: type === "litige_auto" && f.objetsPanne.length === 0 ? [pick(OBJETS_PANNE.filter((o) => o !== "Autre"))] : f.objetsPanne,
    departement: f.departement ?? "43 Haute-Loire",
    client: personneDefaults(f.client),
    proprietaire: f.clientProprietaire ? f.proprietaire : personneDefaults(f.proprietaire),
    lese: f.mandantLese ? f.lese : personneDefaults(f.lese),
    vehicule: {
      marque: f.vehicule.marque.trim() || marque,
      modele: f.vehicule.modele.trim() || (f.vehicule.marque.trim() ? "" : modele),
      immat: f.vehicule.immat.trim() || `${letters(2)}-${digits(3)}-${letters(2)}`,
      vin: f.vehicule.vin.trim() || `VF${letters(1)}${digits(14)}`,
    },
    compagnie: {
      nom: f.compagnie.nom.trim() || compagnie,
      email: f.compagnie.email.trim() || `sinistres@${slug(f.compagnie.nom.trim() || compagnie)}.fr`,
      phone: f.compagnie.phone.trim() || `09 ${digits(2)} ${digits(2)} ${digits(2)} ${digits(2)}`,
      address: f.compagnie.address.trim() || `${1 + Math.floor(Math.random() * 90)} rue de la Bourse, 75002 Paris`,
      reference: f.compagnie.reference.trim() || `SIN-${digits(8)}`,
      phone2: f.compagnie.phone2,
      email2: f.compagnie.email2,
    },
    tiers: f.tiers.some((t) => t.nom.trim())
      ? f.tiers
      : [{ nom: pick(TIERS), phone: `04 ${digits(2)} ${digits(2)} ${digits(2)} ${digits(2)}`, phone2: "", email: "", email2: "" }],
    probleme: {
      description: f.probleme.description.trim() || pick(DESCRIPTIONS),
      date: f.probleme.date || daysFromNow(-Math.floor(Math.random() * 60) - 1).slice(0, 10),
    },
  }
}

export function CreateDossier() {
  const { user, role, href } = useRole()
  const { dossiers, createDossier, inviteUser } = useStore()
  const router = useRouter()
  // Gestionnaire Help You : le dossier lui est rattaché, l'assignation de l'expert reste à Nereids
  const isGest = role.id === "gestionnaire"
  // Expert : le dossier qu'il crée lui est assigné
  const isExpert = role.id === "expert"
  const [form, setF] = React.useState<Form>(isGest ? { ...EMPTY, gestionnaire: user.id } : isExpert ? { ...EMPTY, expert: user.id } : EMPTY)
  const f = form
  /** Experts / réparateurs saisis à la main (hors liste) */
  const [added, setAdded] = React.useState<User[]>([])
  /** Bloc Expertise replié par défaut */
  const [expertiseOpen, setExpertiseOpen] = React.useState(false)
  const [piecesOpen, setPiecesOpen] = React.useState(false)
  const [intervOpen, setIntervOpen] = React.useState(false)
  const [creating, setCreating] = React.useState<NewRole | null>(null)

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }))
  const setIn = <K extends "vehicule" | "compagnie" | "cabinet" | "probleme">(k: K, field: keyof Form[K], v: string) =>
    setF((p) => ({ ...p, [k]: { ...p[k], [field]: v } }))

  const typeComplete =
    !!f.type &&
    (f.type !== "sinistre" || !!f.sinistreType) &&
    (f.type !== "litige_assurantiel" || !!f.litigeType)
  const docsExpected = f.type ? expectedDocs(f.type, f.litigeType, f.sinistreType) : []
  const minPhotos = f.litigeType === "imputable" ? 3 : 1
  // Assurance adverse : recours direct uniquement. Les autres sinistres n'ont pas de section « parties ».
  const hasParties = f.type === "litige_auto" || f.type === "litige_assurantiel" || (f.type === "sinistre" && f.sinistreType === "recours_direct")

  // Complétude affichée dans les étapes (non bloquante : les vides sont remplis à la création)
  const errors = {
    type: !typeComplete,
    clientNom: f.client.kind === "morale" ? !f.client.societe.trim() : !f.client.lastName.trim() || !f.client.firstName.trim(),
    clientContact: !f.client.phone.trim() && !f.client.email.trim(),
    // L'invitation part par e-mail : pas d'envoi sans adresse
    clientEmail: f.clientAccount && !f.client.email.trim(),
    immat: !f.vehicule.immat.trim(),
    marque: !f.vehicule.marque.trim(),
  }

  const missingDocs = docsExpected.filter((c) => {
    const n = f.docs[c]?.length ?? 0
    return c === "photos" ? n < minPhotos : n === 0
  })

  function addFile(c: DocCategory) {
    const name = FAKE_FILES[c] ?? `${DOC_CATEGORIES[c]}.pdf`
    const list = f.docs[c] ?? []
    const fileName = c === "photos" ? `Photo dommage ${list.length + 1}.jpg` : name
    set("docs", { ...f.docs, [c]: [...list, fileName] })
  }
  function removeFile(c: DocCategory, i: number) {
    set("docs", { ...f.docs, [c]: (f.docs[c] ?? []).filter((_, j) => j !== i) })
  }

  function submit() {
    // Proto : aucun champ bloquant, les champs laissés vides sont remplis avec des données fictives
    const f = withRandomDefaults(form)
    const minPhotos = f.litigeType === "imputable" ? 3 : 1
    const missingDocs = expectedDocs(f.type!, f.litigeType, f.sinistreType).filter((c) => {
      const n = f.docs[c]?.length ?? 0
      return c === "photos" ? n < minPhotos : n === 0
    })
    const now = new Date().toISOString()
    const ref = nextDossierRef(dossiers)
    const people = [...allUsers(), ...added]
    const expertUser = people.find((u) => u.id === f.expert)
    const repUser = people.find((u) => u.id === f.reparateur)
    // Gestionnaire + expert assignés, ou dossier créé par l'expert lui-même
    const assigned = (!!f.gestionnaire && !!f.expert) || (isExpert && !!f.expert)
    const invite = f.clientAccount
    const status = assigned ? "en_etude" : "nouveau"
    const hasParties = f.type === "litige_auto" || f.type === "litige_assurantiel" || (f.type === "sinistre" && f.sinistreType === "recours_direct")

    // Lieu d'expertise : celui du réparateur assigné si la case est cochée
    const lieuNom = f.lieu.estReparateur && repUser ? repUser.structure : f.lieu.nom.trim()
    const lieuAdresse = f.lieu.estReparateur && repUser ? (repUser.address ?? "") : f.lieu.adresse.trim()
    const lieu = [lieuNom, lieuAdresse].filter(Boolean).join(", ")
    const lieuCoord =
      f.lieu.estReparateur && repUser
        ? { lieuPhone: repUser.phone || undefined, lieuPhone2: repUser.phone2 || undefined, lieuEmail: repUser.email || undefined, lieuEmail2: undefined }
        : { lieuPhone: f.lieu.phone.trim() || undefined, lieuPhone2: f.lieu.phone2.trim() || undefined, lieuEmail: f.lieu.email.trim() || undefined, lieuEmail2: f.lieu.email2.trim() || undefined }
    const dateExpertise = fromDateInput(f.dateExpertise)
    const immobilise = f.immobilise
    const lieuImmo = immobilise === "oui" ? (f.lieuImmoIdem ? lieu : f.lieuImmo.trim()) : ""
    const prix = Number(f.prix.replace(/\s/g, "").replace(",", "."))

    const documents = [
      ...Object.entries(f.docs).flatMap(([cat, files]) =>
        (files ?? []).map((name, i) => ({
          id: `d-${ref}-${cat}-${i}`,
          name,
          category: cat as DocCategory,
          addedBy: user.id,
          addedAt: now,
          size: "1,0 Mo",
        })),
      ),
      ...f.autres.map((name, i) => ({ id: `d-${ref}-autre-${i}`, name, category: "autre" as const, addedBy: user.id, addedAt: now, size: "500 Ko" })),
    ]

    const timeline: TimelineEvent[] = [
      {
        id: `e-${ref}-1`,
        at: now,
        kind: "creation",
        author: user.id,
        title: "Dossier créé",
        body: [
          DOSSIER_TYPES[f.type!].label,
          f.sinistreType && SINISTRE_TYPES[f.sinistreType].label,
          f.litigeType && LITIGE_ASSUR_TYPES[f.litigeType].label,
        ]
          .filter(Boolean)
          .join(" — "),
      },
    ]
    if (documents.length)
      timeline.push({ id: `e-${ref}-2`, at: now, kind: "document", author: user.id, title: `${documents.length} document(s) ajouté(s)` })
    if (f.gestionnaire || f.expert || f.reparateur)
      timeline.push({
        id: `e-${ref}-3`,
        at: now,
        kind: "assignation",
        author: user.id,
        title: "Intervenants assignés",
        body: [f.gestionnaire, f.expert, f.reparateur]
          .filter(Boolean)
          .map((id) => fullName(people.find((u) => u.id === id)))
          .join(" · "),
      })
    if (status !== "nouveau")
      timeline.push({ id: `e-${ref}-4`, at: now, kind: "status", author: "system", title: "Statut → En étude" })
    if (dateExpertise)
      timeline.push({
        id: `e-${ref}-5`,
        at: now,
        kind: "expertise",
        author: user.id,
        title: "Date d'expertise provisoire à confirmer",
        body: [formatDateTime(dateExpertise), lieu].filter(Boolean).join(" — "),
      })

    const d: Dossier = {
      id: ref,
      ref: dossierRef(f.client, now, expertUser?.structure),
      type: f.type!,
      sinistreType: f.sinistreType,
      litigeType: f.litigeType,
      litigeAutre: f.litigeType === "autre" ? f.litigeAutre.trim() || undefined : undefined,
      objetMission: f.type === "sinistre" ? (f.objetMission ?? undefined) : undefined,
      typeMission: f.type === "litige_auto" ? (f.typeMission ?? undefined) : undefined,
      objetsPanne: f.type === "litige_auto" ? f.objetsPanne : undefined,
      panneAutre: f.type === "litige_auto" && f.objetsPanne.includes("Autre") ? f.panneAutre.trim() || undefined : undefined,
      createdBy: user.id,
      status,
      createdAt: now,
      updatedAt: now,
      client: { ...toPersonne(f.client), userId: allUsers().find((u) => u.id === f.client.contactId && u.role === "client")?.id },
      proprietaire: f.clientProprietaire ? undefined : toPersonne(f.proprietaire),
      lese: f.mandantLese ? undefined : toPersonne(f.lese),
      vehicule: { ...f.vehicule, immat: f.vehicule.immat.toUpperCase(), vin: f.vehicule.vin || undefined },
      compagnie: hasParties && f.type !== "litige_auto" && f.compagnie.nom ? { ...f.compagnie, phone2: f.compagnie.phone2 || undefined, email2: f.compagnie.email2 || undefined } : undefined,
      cabinetVise: f.type === "litige_assurantiel" && f.cabinet.nom.trim() ? { ...f.cabinet, phone2: f.cabinet.phone2 || undefined, email2: f.cabinet.email2 || undefined } : undefined,
      tiers:
        f.type === "litige_auto"
          ? f.tiers.filter((t) => t.nom).map((t) => ({ nom: t.nom, phone: t.phone || undefined, phone2: t.phone2 || undefined, email: t.email || undefined, email2: t.email2 || undefined }))
          : undefined,
      refs: { sinistre: f.compagnie.reference || undefined },
      region: departementRegion(f.departement!) ?? "Auvergne-Rhône-Alpes",
      departement: f.departement!,
      intervenants: {
        gestionnaire: f.gestionnaire ?? undefined,
        expert: f.expert ?? undefined,
        reparateur: f.reparateur ?? undefined,
        suiveurs: [],
      },
      pilotage: assigned
        ? {
            ouEnEst: "Dossier créé et transmis à l'expert pour étude.",
            attente: missingDocs.length ? `Validation de l'expert · ${missingDocs.length} pièce(s) manquante(s)` : "Validation du dossier par l'expert",
            prochaineAction: "Étudier le dossier et valider le recours",
            quiDoitAgir: "expert",
            echeance: daysFromNow(3),
          }
        : {
            ouEnEst: "Dossier créé, en attente d'assignation.",
            attente: f.gestionnaire ? "Assignation d'un expert" : "Assignation d'un gestionnaire et d'un expert",
            prochaineAction: "Assigner les intervenants",
            quiDoitAgir: "nereids",
            echeance: daysFromNow(1),
          },
      // Date saisie à la création : l'expertise est considérée comme programmée (convocations à envoyer depuis la fiche)
      expertise: { convoques: [], date: dateExpertise, lieu: lieu || undefined, ...(lieu ? lieuCoord : {}) },
      documents,
      timeline,
      description: f.probleme.description || undefined,
      declaration: f.declaration.trim() || undefined,
      souhait: f.souhait.trim() || undefined,
      immobilisation: immobilise
        ? {
            immobilise,
            lieu: lieuImmo || undefined,
            frais: immobilise === "oui" ? (f.frais ?? undefined) : undefined,
            typeFrais: immobilise === "oui" && f.frais === "oui" ? f.typeFrais : undefined,
            depuis: immobilise === "oui" && f.frais === "oui" ? fromDateInput(f.fraisDepuis) : undefined,
            jusqua: immobilise === "oui" && f.frais === "oui" ? fromDateInput(f.fraisJusqua) : undefined,
            montantJour: immobilise === "oui" && f.frais === "oui" && Number(f.fraisMontant.replace(",", ".")) > 0 ? Number(f.fraisMontant.replace(",", ".")) : undefined,
          }
        : undefined,
      tarif: {
        prix: Number.isFinite(prix) && f.prix.trim() ? prix : undefined,
        mode: f.prixMode,
        afficher: f.afficherPrix,
        observations: f.obsTarif.trim() || undefined,
        signatureMandat: f.signatureMandat,
      },
      // Mandat sans signature : la lettre de mission est considérée comme validée d'emblée
      validation: f.signatureMandat ? undefined : { mission: "ok", devis: "a_faire", reglement: "a_faire" },
      clientAccess: invite ? { invitedAt: now } : undefined,
      noClientAccount: invite ? undefined : true,
    }
    createDossier(d)
    // Intervenant ajouté à la main : invité comme depuis « Utilisateurs »
    added.filter((u) => u.id === f.expert || u.id === f.reparateur).forEach(inviteUser)
    toast.success(`Dossier ${ref} créé`, {
      description: [
        assigned && "Les intervenants assignés ont été notifiés.",
        isGest && !assigned && "Nereids est notifié pour assigner l'expert.",
        invite ? "Le dossier a été envoyé au mandant par e-mail." : "Aucun compte ouvert pour le mandant.",
      ].filter(Boolean).join(" ") || undefined,
    })
    router.push(href(`dossiers/${ref}`))
  }

  const sectionNum = (n: number) => (
    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand/10 text-xs font-semibold text-brand-ink">{n}</span>
  )
  // Numéros des sections (certaines n'apparaissent que selon le type de dossier)
  let n = 1
  const nClient = ++n
  const nParties = hasParties ? ++n : 0
  const nExpertise = ++n
  const nPieces = ++n
  const nInterv = ++n
  const nDemande = ++n
  const nTarif = ++n

  return (
    // Assistant plein écran façon Deel : logo + fermeture en haut, étapes à droite, actions en pied de page
    <div className="fixed inset-0 z-40 flex flex-col bg-background">
      <header className="flex h-14 shrink-0 items-center gap-4 border-b bg-card px-4 sm:px-6">
        <Logo />
        <span className="h-6 w-px bg-border" />
        <span className="text-sm font-semibold">Nouveau dossier</span>
        <Button variant="ghost" size="icon" className="ml-auto" aria-label="Fermer" render={<Link href={href("dossiers")} />} nativeButton={false}>
          <X />
        </Button>
      </header>

      <div className="flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl px-4 pt-8 pb-28 sm:px-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">Nouveau dossier</h1>
        <p className="mt-1 text-[15px] text-muted-foreground">Renseignez l&apos;essentiel : le reste pourra être complété plus tard.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* 1. Type */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">{sectionNum(1)} Type de dossier</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <div className="grid gap-3 sm:grid-cols-3">
                {(Object.keys(DOSSIER_TYPES) as DossierType[]).map((t) => {
                  const Icon = TYPE_ICONS[t]
                  return (
                    <ChoiceCard
                      key={t}
                      selected={f.type === t}
                      onClick={() => setF((p) => ({ ...p, type: t, sinistreType: undefined, litigeType: undefined, clientAccount: t !== "sinistre" }))}
                      icon={<Icon className="size-5" />}
                      title={DOSSIER_TYPES[t].label}
                      description={DOSSIER_TYPES[t].description}
                    />
                  )
                })}
              </div>

              {f.type === "sinistre" && (
                <div className="flex flex-col gap-5">
                  <div className="flex flex-col gap-3">
                    <p className="text-sm font-medium">Type de sinistre</p>
                    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                      {(Object.keys(SINISTRE_TYPES) as SinistreType[]).map((s) => (
                        <ChoiceCard key={s} compact selected={f.sinistreType === s} onClick={() => set("sinistreType", s)} title={SINISTRE_TYPES[s].label} />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {f.type && (
                <div className="grid items-start gap-4 sm:grid-cols-2">
                  {f.type === "sinistre" && (
                    <Field>
                      <FieldLabel htmlFor="objet-mission">Objet de la mission</FieldLabel>
                      <SimpleSelect
                        id="objet-mission"
                        placeholder="Choisir un objet"
                        options={OBJETS_MISSION.map((o) => ({ value: o, label: o }))}
                        value={f.objetMission}
                        onChange={(v) => set("objetMission", v)}
                      />
                    </Field>
                  )}
                  {f.type === "litige_auto" && (
                    <Field>
                      <FieldLabel htmlFor="type-mission">Type de mission</FieldLabel>
                      <SimpleSelect
                        id="type-mission"
                        placeholder="Choisir un type de mission"
                        options={TYPES_MISSION.map((o) => ({ value: o, label: o }))}
                        value={f.typeMission}
                        onChange={(v) => set("typeMission", v)}
                      />
                    </Field>
                  )}
                  {f.type === "litige_assurantiel" && (
                    <Field>
                      <FieldLabel htmlFor="objet-litige">Objet du litige</FieldLabel>
                      <SimpleSelect
                        id="objet-litige"
                        placeholder="Choisir un objet"
                        options={(Object.keys(LITIGE_ASSUR_TYPES) as LitigeAssurantielType[]).map((l) => ({ value: l, label: LITIGE_ASSUR_TYPES[l].label }))}
                        value={f.litigeType ?? null}
                        onChange={(v) => set("litigeType", (v as LitigeAssurantielType | null) ?? undefined)}
                      />
                    </Field>
                  )}
                  <Field>
                  <FieldLabel htmlFor="dep">Département d&apos;intervention</FieldLabel>
                  <SearchSelect id="dep" placeholder="Choisir un département" searchPlaceholder="Numéro ou nom du département" options={DEPARTEMENTS} value={f.departement} onChange={(v) => set("departement", v)} />
                </Field>
                </div>
              )}

              {f.type === "litige_auto" && (
                <div className="flex flex-col gap-5">
                  <Field>
                    <FieldLabel htmlFor="objets-panne">Objet de la panne ou du litige</FieldLabel>
                    <MultiSelect
                      id="objets-panne"
                      options={OBJETS_PANNE}
                      value={f.objetsPanne}
                      onChange={(v) => set("objetsPanne", v)}
                      emptyLabel="Aucun objet sélectionné"
                      filterPlaceholder="Filtrer la liste (ex. boîte, fuite, voyant)…"
                    />
                  </Field>
                  {f.objetsPanne.includes("Autre") && (
                    <Field className="sm:max-w-sm">
                      <FieldLabel htmlFor="panne-autre">Précisez l&apos;objet (Autre)</FieldLabel>
                      <Input id="panne-autre" value={f.panneAutre} onChange={(e) => set("panneAutre", e.target.value)} />
                    </Field>
                  )}
                </div>
              )}

              {f.type === "litige_assurantiel" && (
                <div className="flex flex-col gap-5">
                  {f.litigeType === "autre" && (
                    <Field className="sm:max-w-sm">
                      <FieldLabel htmlFor="litige-autre">Précisez l&apos;objet du litige</FieldLabel>
                      <Input id="litige-autre" value={f.litigeAutre} onChange={(e) => set("litigeAutre", e.target.value)} />
                    </Field>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {typeComplete && (
            <>
              {/* 2. Client & véhicule */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">{sectionNum(nClient)} Mandant et véhicule</CardTitle>
                </CardHeader>
                <CardContent>
                  <FieldGroup>
                    <PersonneFields id="c" value={f.client} onChange={(v) => set("client", v)} />

                    <div className="grid gap-4 border-t pt-5 sm:grid-cols-2">
                      <Field>
                        <FieldLabel htmlFor="v-immat">Immatriculation</FieldLabel>
                        <Input id="v-immat" className="uppercase" placeholder="AB-123-CD" value={f.vehicule.immat} onChange={(e) => setIn("vehicule", "immat", e.target.value)} />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="v-vin">VIN</FieldLabel>
                        <Input id="v-vin" className="uppercase" placeholder="Si disponible" value={f.vehicule.vin} onChange={(e) => setIn("vehicule", "vin", e.target.value)} />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="v-marque">Marque</FieldLabel>
                        <Input id="v-marque" value={f.vehicule.marque} onChange={(e) => setIn("vehicule", "marque", e.target.value)} />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="v-modele">Modèle</FieldLabel>
                        <Input id="v-modele" value={f.vehicule.modele} onChange={(e) => setIn("vehicule", "modele", e.target.value)} />
                      </Field>
                    </div>

                    {/* Propriétaire et lésé : le mandant par défaut, sinon on saisit leurs coordonnées */}
                    <Field orientation="horizontal">
                      <Checkbox id="v-proprio" checked={f.clientProprietaire} onCheckedChange={(v) => set("clientProprietaire", !!v)} />
                      <FieldLabel htmlFor="v-proprio" className="font-normal">
                        Le mandant est le propriétaire du véhicule
                      </FieldLabel>
                    </Field>
                    {!f.clientProprietaire && (
                      <div className="flex flex-col gap-4 rounded-lg border p-4">
                        <p className="text-sm font-medium">Propriétaire du véhicule</p>
                        <PersonneFields id="p" value={f.proprietaire} onChange={(v) => set("proprietaire", v)} />
                      </div>
                    )}
                    <Field orientation="horizontal">
                      <Checkbox id="v-lese" checked={f.mandantLese} onCheckedChange={(v) => set("mandantLese", !!v)} />
                      <FieldLabel htmlFor="v-lese" className="font-normal">
                        Le mandant est le lésé
                      </FieldLabel>
                    </Field>
                    {!f.mandantLese && (
                      <div className="flex flex-col gap-4 rounded-lg border p-4">
                        <p className="text-sm font-medium">Lésé</p>
                        <PersonneFields id="l" value={f.lese} onChange={(v) => set("lese", v)} />
                      </div>
                    )}
                  </FieldGroup>
                </CardContent>
              </Card>

              {/* 3. Compagnie / parties */}
              {hasParties && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      {sectionNum(nParties)} {f.type === "litige_auto" ? "Parties au litige" : f.type === "litige_assurantiel" ? "Compagnie et cabinet visés" : compagnieLabel(f.type!)}
                    </CardTitle>
                    <CardDescription>
                      {f.type === "sinistre" && "Compagnie du tiers responsable, si elle est connue."}
                      {f.type === "litige_assurantiel" && "La compagnie contestée par le mandant, et le cabinet d'expertise qui a rendu le rapport contesté."}
                      {f.type === "litige_auto" && "Vendeur, garage…"}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <FieldGroup>
                      {f.type === "litige_auto" &&
                        f.tiers.map((t, i) => (
                          <div key={i} className="grid gap-4 sm:grid-cols-3">
                            <Field>
                              <FieldLabel>Tiers {i + 1} — nom ou raison sociale</FieldLabel>
                              <OrgSuggest
                                value={t.nom}
                                placeholder="Ex. garage, vendeur…"
                                onChange={(nom) => set("tiers", f.tiers.map((x, j) => (j === i ? { ...x, nom } : x)))}
                                onPick={(o) => set("tiers", f.tiers.map((x, j) => (j === i ? { ...x, nom: o.nom, phone: o.phone ?? "", email: o.email ?? "" } : x)))}
                              />
                            </Field>
                            <Field>
                              <FieldLabel>Téléphone</FieldLabel>
                              <Input type="tel" value={t.phone} onChange={(e) => set("tiers", f.tiers.map((x, j) => (j === i ? { ...x, phone: e.target.value } : x)))} />
                            </Field>
                            <Field>
                              <FieldLabel>E-mail</FieldLabel>
                              <div className="flex gap-2">
                                <Input type="email" value={t.email} onChange={(e) => set("tiers", f.tiers.map((x, j) => (j === i ? { ...x, email: e.target.value } : x)))} />
                                {i > 0 && (
                                  <Button variant="ghost" size="icon" aria-label="Retirer" onClick={() => set("tiers", f.tiers.filter((_, j) => j !== i))}>
                                    <Trash2 />
                                  </Button>
                                )}
                              </div>
                            </Field>
                            <Field>
                              <FieldLabel>Deuxième téléphone (optionnel)</FieldLabel>
                              <Input type="tel" value={t.phone2} onChange={(e) => set("tiers", f.tiers.map((x, j) => (j === i ? { ...x, phone2: e.target.value } : x)))} />
                            </Field>
                            <Field>
                              <FieldLabel>Deuxième e-mail (optionnel)</FieldLabel>
                              <Input type="email" value={t.email2} onChange={(e) => set("tiers", f.tiers.map((x, j) => (j === i ? { ...x, email2: e.target.value } : x)))} />
                            </Field>
                          </div>
                        ))}
                      {f.type === "litige_auto" && f.tiers.length < 2 && (
                        <Button variant="outline" size="sm" className="w-fit" onClick={() => set("tiers", [...f.tiers, { nom: "", phone: "", phone2: "", email: "", email2: "" }])}>
                          <Plus /> Ajouter un 2ᵉ tiers
                        </Button>
                      )}

                      {f.type !== "litige_auto" && (
                        <div className="grid gap-4 sm:grid-cols-2">
                          <Field>
                            <FieldLabel htmlFor="co-nom">Nom de la compagnie</FieldLabel>
                            <OrgSuggest
                              id="co-nom"
                              types={["assurance", "juridique"]}
                              value={f.compagnie.nom}
                              onChange={(nom) => setIn("compagnie", "nom", nom)}
                              onPick={(o) => setF((p) => ({ ...p, compagnie: { ...p.compagnie, nom: o.nom, email: o.email ?? "", phone: o.phone ?? "", address: o.address ?? "" } }))}
                            />
                          </Field>
                          <Field>
                            <FieldLabel htmlFor="co-ref">Référence sinistre</FieldLabel>
                            <Input id="co-ref" value={f.compagnie.reference} onChange={(e) => setIn("compagnie", "reference", e.target.value)} />
                          </Field>
                          <Field>
                            <FieldLabel htmlFor="co-phone">Téléphone</FieldLabel>
                            <Input id="co-phone" type="tel" value={f.compagnie.phone} onChange={(e) => setIn("compagnie", "phone", e.target.value)} />
                          </Field>
                          <Field>
                            <FieldLabel htmlFor="co-mail">E-mail</FieldLabel>
                            <Input id="co-mail" type="email" value={f.compagnie.email} onChange={(e) => setIn("compagnie", "email", e.target.value)} />
                          </Field>
                          <Field>
                            <FieldLabel htmlFor="co-phone2">Deuxième téléphone (optionnel)</FieldLabel>
                            <Input id="co-phone2" type="tel" value={f.compagnie.phone2} onChange={(e) => setIn("compagnie", "phone2", e.target.value)} />
                          </Field>
                          <Field>
                            <FieldLabel htmlFor="co-mail2">Deuxième e-mail (optionnel)</FieldLabel>
                            <Input id="co-mail2" type="email" value={f.compagnie.email2} onChange={(e) => setIn("compagnie", "email2", e.target.value)} />
                          </Field>
                          <Field className="sm:col-span-2">
                            <FieldLabel htmlFor="co-address">Adresse postale</FieldLabel>
                            <Input id="co-address" value={f.compagnie.address} onChange={(e) => setIn("compagnie", "address", e.target.value)} />
                          </Field>
                        </div>
                      )}

                      {/* Litige assurantiel : même bloc pour le cabinet d'expertise visé */}
                      {f.type === "litige_assurantiel" && (
                        <div className="flex flex-col gap-4 border-t pt-5">
                          <p className="text-sm font-medium">Cabinet d&apos;expertise visé</p>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <Field>
                              <FieldLabel htmlFor="cab-nom">Nom du cabinet</FieldLabel>
                              <OrgSuggest
                                id="cab-nom"
                                types={["cabinet"]}
                                value={f.cabinet.nom}
                                onChange={(nom) => setIn("cabinet", "nom", nom)}
                                onPick={(o) => setF((p) => ({ ...p, cabinet: { ...p.cabinet, nom: o.nom, email: o.email ?? "", phone: o.phone ?? "", address: o.address ?? "" } }))}
                              />
                            </Field>
                            <Field>
                              <FieldLabel htmlFor="cab-ref">Référence du cabinet</FieldLabel>
                              <Input id="cab-ref" value={f.cabinet.reference} onChange={(e) => setIn("cabinet", "reference", e.target.value)} />
                            </Field>
                            <Field>
                              <FieldLabel htmlFor="cab-phone">Téléphone</FieldLabel>
                              <Input id="cab-phone" type="tel" value={f.cabinet.phone} onChange={(e) => setIn("cabinet", "phone", e.target.value)} />
                            </Field>
                            <Field>
                              <FieldLabel htmlFor="cab-mail">E-mail</FieldLabel>
                              <Input id="cab-mail" type="email" value={f.cabinet.email} onChange={(e) => setIn("cabinet", "email", e.target.value)} />
                            </Field>
                            <Field>
                              <FieldLabel htmlFor="cab-phone2">Deuxième téléphone (optionnel)</FieldLabel>
                              <Input id="cab-phone2" type="tel" value={f.cabinet.phone2} onChange={(e) => setIn("cabinet", "phone2", e.target.value)} />
                            </Field>
                            <Field>
                              <FieldLabel htmlFor="cab-mail2">Deuxième e-mail (optionnel)</FieldLabel>
                              <Input id="cab-mail2" type="email" value={f.cabinet.email2} onChange={(e) => setIn("cabinet", "email2", e.target.value)} />
                            </Field>
                            <Field className="sm:col-span-2">
                              <FieldLabel htmlFor="cab-address">Adresse postale</FieldLabel>
                              <Input id="cab-address" value={f.cabinet.address} onChange={(e) => setIn("cabinet", "address", e.target.value)} />
                            </Field>
                          </div>
                        </div>
                      )}

                      {f.litigeType === "imputable" && (
                        <div className="grid gap-4 border-t pt-5 sm:grid-cols-[1fr_200px]">
                          <DictableTextarea
                            id="pb-desc"
                            label="Problème constaté"
                            value={f.probleme.description}
                            onValueChange={(v) => setIn("probleme", "description", v)}
                            placeholder="Décrivez le dommage et ses circonstances"
                          />
                          <Field>
                            <FieldLabel htmlFor="pb-date">Date de constatation</FieldLabel>
                            <DateInput id="pb-date" value={f.probleme.date} onChange={(val) => setIn("probleme", "date", val)} />
                          </Field>
                        </div>
                      )}
                    </FieldGroup>
                  </CardContent>
                </Card>
              )}

              {/* Expertise : lieu, date si déjà fixée, immobilisation */}
              <Card>
                <CardHeader>
                  <CardTitle>
                    <button
                      type="button"
                      className="flex w-full cursor-pointer items-center gap-2 text-left"
                      aria-expanded={expertiseOpen}
                      onClick={() => setExpertiseOpen((o) => !o)}
                    >
                      {sectionNum(nExpertise)} Expertise
                      <ChevronDown className={cn("ml-auto size-4 text-muted-foreground transition-transform", !expertiseOpen && "-rotate-90")} />
                    </button>
                  </CardTitle>
                  <CardDescription>Lieu et date de l&apos;expertise, si vous les connaissez déjà.</CardDescription>
                </CardHeader>
                {expertiseOpen && <CardContent>
                  <FieldGroup>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field>
                        <FieldLabel htmlFor="lieu-nom">Lieu d&apos;expertise</FieldLabel>
                        <Input
                          id="lieu-nom"
                          placeholder="Garage, domicile, société…"
                          disabled={f.lieu.estReparateur}
                          value={f.lieu.estReparateur ? "" : f.lieu.nom}
                          onChange={(e) => set("lieu", { ...f.lieu, nom: e.target.value })}
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="lieu-adresse">Adresse du lieu</FieldLabel>
                        <Input
                          id="lieu-adresse"
                          placeholder="N°, rue, code postal, ville"
                          disabled={f.lieu.estReparateur}
                          value={f.lieu.estReparateur ? "" : f.lieu.adresse}
                          onChange={(e) => set("lieu", { ...f.lieu, adresse: e.target.value })}
                        />
                      </Field>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {(
                        [
                          ["phone", "Téléphone du lieu", "tel"],
                          ["email", "E-mail du lieu", "email"],
                          ["phone2", "Deuxième téléphone (optionnel)", "tel"],
                          ["email2", "Deuxième e-mail (optionnel)", "email"],
                        ] as const
                      ).map(([k, label, type]) => (
                        <Field key={k}>
                          <FieldLabel htmlFor={"lieu-" + k}>{label}</FieldLabel>
                          <Input id={"lieu-" + k} type={type} disabled={f.lieu.estReparateur} value={f.lieu.estReparateur ? "" : f.lieu[k]} onChange={(e) => set("lieu", { ...f.lieu, [k]: e.target.value })} />
                        </Field>
                      ))}
                    </div>
                    <Field orientation="horizontal">
                      <Checkbox id="lieu-rep" checked={f.lieu.estReparateur} onCheckedChange={(v) => set("lieu", { ...f.lieu, estReparateur: !!v })} />
                      <div className="flex flex-col gap-0.5">
                        <FieldLabel htmlFor="lieu-rep" className="font-normal">
                          Le lieu d&apos;expertise est le réparateur
                        </FieldLabel>
                        {f.lieu.estReparateur && <FieldDescription>Le lieu sera celui du réparateur choisi dans « Intervenants ».</FieldDescription>}
                      </div>
                    </Field>

                    <Field className="sm:max-w-sm">
                      <FieldLabel htmlFor="date-exp">Date d&apos;expertise (si déjà fixée)</FieldLabel>
                      <DateInput id="date-exp" withTime value={f.dateExpertise} onChange={(v) => set("dateExpertise", v)} />
                      <FieldDescription>Par exemple quand vous représentez une personne convoquée : la date est déjà fixée.</FieldDescription>
                    </Field>

                    <div className="flex flex-col gap-5 border-t pt-5">
                        <OuiNonNspField label="Le véhicule est-il immobilisé ?" value={f.immobilise} onChange={(v) => set("immobilise", v)} />
                        {f.immobilise === "oui" && (
                          <>
                            <Field orientation="horizontal">
                              <Checkbox id="immo-idem" checked={f.lieuImmoIdem} onCheckedChange={(v) => set("lieuImmoIdem", !!v)} />
                              <FieldLabel htmlFor="immo-idem" className="font-normal">
                                Le lieu d&apos;immobilisation est le même que le lieu d&apos;expertise
                              </FieldLabel>
                            </Field>
                            {!f.lieuImmoIdem && (
                              <Field>
                                <FieldLabel htmlFor="immo-lieu">Lieu d&apos;immobilisation</FieldLabel>
                                <Input id="immo-lieu" placeholder="Au domicile du propriétaire, garage…" value={f.lieuImmo} onChange={(e) => set("lieuImmo", e.target.value)} />
                              </Field>
                            )}
                            <OuiNonNspField label="Y a-t-il des frais de gardiennage ?" value={f.frais} onChange={(v) => set("frais", v)} />
                            {f.frais === "oui" && (
                              <Field>
                                <FieldLabel>Type de frais</FieldLabel>
                                <RadioGroup value={f.typeFrais} onValueChange={(v) => set("typeFrais", v as string)} className="flex flex-col gap-2">
                                  {TYPES_FRAIS.map((t) => (
                                    <label key={t} className="flex items-center gap-2 text-sm">
                                      <RadioGroupItem value={t} />
                                      {t}
                                    </label>
                                  ))}
                                </RadioGroup>
                              </Field>
                            )}
                            {f.frais === "oui" && (
                              <div className="grid gap-4 sm:grid-cols-3">
                                <Field>
                                  <FieldLabel htmlFor="frais-depuis">Depuis le</FieldLabel>
                                  <DateInput id="frais-depuis" value={f.fraisDepuis} onChange={(v) => set("fraisDepuis", v)} />
                                </Field>
                                <Field>
                                  <FieldLabel htmlFor="frais-jusqua">Jusqu&apos;au (optionnel)</FieldLabel>
                                  <DateInput id="frais-jusqua" value={f.fraisJusqua} onChange={(v) => set("fraisJusqua", v)} />
                                </Field>
                                <Field>
                                  <FieldLabel htmlFor="frais-montant">Montant TTC par jour (€)</FieldLabel>
                                  <Input id="frais-montant" inputMode="decimal" placeholder="Ex. 25" value={f.fraisMontant} onChange={(e) => set("fraisMontant", e.target.value)} />
                                </Field>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                  </FieldGroup>
                </CardContent>}
              </Card>

              {/* 4. Pièces */}
              <Card>
                <CardHeader>
                  <CardTitle>
                    <button
                      type="button"
                      className="flex w-full cursor-pointer items-center gap-2 text-left"
                      aria-expanded={piecesOpen}
                      onClick={() => setPiecesOpen((o) => !o)}
                    >
                      {sectionNum(nPieces)} Pièces du dossier
                      <ChevronDown className={cn("ml-auto size-4 text-muted-foreground transition-transform", !piecesOpen && "-rotate-90")} />
                    </button>
                  </CardTitle>
                  <CardDescription>Les pièces manquantes peuvent être ajoutées plus tard, par vous ou par le mandant.</CardDescription>
                </CardHeader>
                {piecesOpen && <CardContent className="flex flex-col gap-2">
                  {docsExpected.map((c) => {
                    const files = f.docs[c] ?? []
                    const ok = c === "photos" ? files.length >= minPhotos : files.length > 0
                    return (
                      <div key={c} className="rounded-lg border p-3">
                        <div className="flex items-center gap-3">
                          {ok ? <Check className="size-4 text-tone-done" /> : <CircleDashed className="size-4 text-muted-foreground" />}
                          <span className="flex-1 text-sm font-medium">
                            {DOC_CATEGORIES[c]}
                            {c === "photos" && minPhotos > 1 && (
                              <span className="ml-2 font-normal text-muted-foreground">
                                {files.length}/{minPhotos} minimum
                              </span>
                            )}
                          </span>
                          <Button size="sm" variant="outline" onClick={() => addFile(c)}>
                            <Upload /> Ajouter
                          </Button>
                        </div>
                        {files.length > 0 && (
                          <ul className="mt-2 flex flex-wrap gap-1.5 pl-7">
                            {files.map((name, i) => (
                              <li key={i} className="flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs">
                                <Paperclip className="size-3" /> {name}
                                <button className="ml-1 text-muted-foreground hover:text-foreground" onClick={() => removeFile(c, i)} aria-label="Retirer">
                                  ×
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )
                  })}
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => set("autres", [...f.autres, `Pièce complémentaire ${f.autres.length + 1}.pdf`])}>
                      <Plus /> Autre pièce utile
                    </Button>
                    {f.autres.map((name, i) => (
                      <span key={i} className="flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs">
                        <Paperclip className="size-3" /> {name}
                      </span>
                    ))}
                  </div>
                </CardContent>}
              </Card>

              {/* 5. Intervenants (Nereids ou gestionnaire Help You, point client 22/10) */}
              <Card>
                <CardHeader>
                  <CardTitle>
                    <button
                      type="button"
                      className="flex w-full cursor-pointer items-center gap-2 text-left"
                      aria-expanded={intervOpen}
                      onClick={() => setIntervOpen((o) => !o)}
                    >
                      {sectionNum(nInterv)} Intervenants
                      <ChevronDown className={cn("ml-auto size-4 text-muted-foreground transition-transform", !intervOpen && "-rotate-90")} />
                    </button>
                  </CardTitle>
                  <CardDescription>Optionnel : vous pourrez assigner les intervenants depuis la fiche dossier.</CardDescription>
                </CardHeader>
                {intervOpen && (
                  <CardContent>
                    <AssignFields
                      value={{ gestionnaire: f.gestionnaire, expert: f.expert, reparateur: f.reparateur }}
                      onChange={(k, v) => set(k, v)}
                      added={added}
                      onCreate={setCreating}
                    />
                  </CardContent>
                )}
              </Card>

              {/* Demande : notes libres qui alimentent l'onglet Général du dossier */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">{sectionNum(nDemande)} Demande</CardTitle>
                </CardHeader>
                <CardContent>
                  <FieldGroup>
                    <DictableTextarea
                      id="n-decl"
                      label="Déclaration de la demande du mandant et commentaire de l'expert"
                      description="Alimente l'onglet Général du dossier."
                      rows={4}
                      value={f.declaration}
                      onValueChange={(v) => set("declaration", v)}
                    />
                    <DictableTextarea
                      id="n-souhait"
                      label="Souhait prioritaire du mandant"
                      description="Alimente l'onglet Général du dossier."
                      placeholder="Faire réparer le véhicule, céder le véhicule, obtenir un remboursement, etc."
                      value={f.souhait}
                      onValueChange={(v) => set("souhait", v)}
                    />
                  </FieldGroup>
                </CardContent>
              </Card>

              {/* Honoraires et envoi */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">{sectionNum(nTarif)} Honoraires et envoi</CardTitle>
                </CardHeader>
                <CardContent>
                  <FieldGroup>
                    <Field className="sm:max-w-md">
                      <FieldLabel htmlFor="prix">Prix de la 1ʳᵉ expertise</FieldLabel>
                      <div className="grid grid-cols-[1fr_auto] gap-2">
                        <div className="relative">
                          <Input id="prix" inputMode="decimal" className="pr-8" placeholder="Ex. 1020" value={f.prix} onChange={(e) => set("prix", e.target.value)} />
                          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">€</span>
                        </div>
                        <SimpleSelect
                          className="w-40"
                          options={[
                            { value: "ttc", label: "Prix fixe (TTC)" },
                            { value: "ht", label: "Prix fixe (HT)" },
                          ]}
                          value={f.prixMode}
                          onChange={(v) => set("prixMode", v === "ht" ? "ht" : "ttc")}
                        />
                      </div>
                    </Field>

                    <Field orientation="horizontal">
                      <Switch id="afficher-prix" checked={f.afficherPrix} onCheckedChange={(v) => set("afficherPrix", v)} />
                      <FieldLabel htmlFor="afficher-prix" className="font-medium">
                        Afficher le prix de l&apos;expertise au client
                      </FieldLabel>
                    </Field>

                    <DictableTextarea
                      id="obs-tarif"
                      label="Observations concernant le tarif"
                      description="Cette information sera visible par le mandant et apparaîtra sur le récapitulatif de mission."
                      value={f.obsTarif}
                      onValueChange={(v) => set("obsTarif", v)}
                    />

                    <Field orientation="horizontal" className="rounded-lg border p-3">
                      <Switch id="c-account" checked={f.clientAccount} onCheckedChange={(v) => set("clientAccount", v)} />
                      <div className="flex flex-col gap-0.5">
                        <FieldLabel htmlFor="c-account">Envoyer le dossier au mandant</FieldLabel>
                        <FieldDescription>
                          {f.clientAccount
                            ? "Le mandant reçoit une invitation par e-mail pour suivre son dossier, compléter les informations manquantes et envoyer ses pièces."
                            : "Aucune invitation envoyée : Nereids gère le dossier seul. Vous pourrez inviter le mandant plus tard depuis la fiche."}
                        </FieldDescription>
                        {f.clientAccount && (
                          <div className="mt-1 text-sm">
                            <span className="text-muted-foreground">Nom du mandant : </span>
                            {personneName(f.client) || "—"}
                            {errors.clientEmail && <p className="text-destructive">Aucune adresse e-mail définie, le dossier ne sera pas envoyé.</p>}
                          </div>
                        )}
                      </div>
                    </Field>

                    <Field orientation="horizontal" className="rounded-lg border p-3">
                      <Switch id="signature-mandat" checked={f.signatureMandat} onCheckedChange={(v) => set("signatureMandat", v)} />
                      <div className="flex flex-col gap-0.5">
                        <FieldLabel htmlFor="signature-mandat">La signature du mandat est nécessaire</FieldLabel>
                        <FieldDescription>Si vous activez cette option, le mandant devra accepter les conditions générales de l&apos;expert.</FieldDescription>
                      </div>
                    </Field>
                  </FieldGroup>
                </CardContent>
              </Card>
            </>
          )}
        </div>

        {/* Étapes */}
        <aside className="lg:sticky lg:top-0 lg:self-start">
          <Card size="sm">
            <CardContent className="text-sm">
              <ul className="flex flex-col gap-1">
                <RecapItem
                  ok={typeComplete}
                  label="Type de dossier"
                  detail={[f.type && DOSSIER_TYPES[f.type].label, f.departement].filter(Boolean).join(" · ") || undefined}
                />
                <RecapItem
                  ok={!errors.clientNom && !errors.clientContact && !errors.clientEmail}
                  label="Mandant"
                  detail={
                    [(f.client.lastName || f.client.societe) && personneName(f.client), typeComplete && (f.clientAccount ? "Dossier envoyé" : "Sans compte")]
                      .filter(Boolean)
                      .join(" · ") || undefined
                  }
                />
                <RecapItem
                  ok={!errors.immat && !errors.marque}
                  label="Véhicule"
                  detail={
                    [f.vehicule.immat && `${f.vehicule.immat.toUpperCase()} ${f.vehicule.marque}`, !f.clientProprietaire && "Autre propriétaire", !f.mandantLese && "Autre lésé"].filter(Boolean).join(" · ") ||
                    undefined
                  }
                />
                {typeComplete && (
                  <>
                    {hasParties && f.type !== "litige_auto" && <RecapItem optional ok={!!f.compagnie.nom} label={compagnieLabel(f.type!)} detail={f.compagnie.nom || undefined} />}
                    <RecapItem
                      optional
                      ok={!!f.dateExpertise || !!f.lieu.nom.trim() || f.lieu.estReparateur}
                      label="Expertise"
                      detail={f.dateExpertise ? formatDateTime(fromDateInput(f.dateExpertise)) : f.lieu.nom.trim() || undefined}
                    />
                    <RecapItem optional ok={missingDocs.length === 0} label="Pièces" detail={missingDocs.length ? `${missingDocs.length} manquante(s)` : "Complètes"} />
                    <RecapItem optional ok={!!f.gestionnaire && !!f.expert} label="Intervenants" detail={f.gestionnaire && f.expert ? "Gestionnaire et expert" : "À assigner"} />
                  </>
                )}
              </ul>
            </CardContent>
          </Card>
        </aside>
      </div>
      </div>
      </div>

      <footer className="shrink-0 border-t bg-card">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <Button variant="ghost" render={<Link href={href("dossiers")} />} nativeButton={false}>
            Annuler
          </Button>
          <Button onClick={submit}>Créer le dossier</Button>
        </div>
      </footer>

      {/* Saisie d'un expert / réparateur absent de la liste */}
      <Dialog open={!!creating} onOpenChange={(o) => !o && setCreating(null)}>
        <DialogContent size="sm">
          {creating && (
            <>
              <DialogHeader>
                <DialogTitle>{NEW_LABELS[creating].title}</DialogTitle>
                <DialogDescription>Pour un intervenant qui n&apos;est pas encore dans la liste.</DialogDescription>
              </DialogHeader>
              <NewIntervenantForm
                role={creating}
                onAdd={(u) => {
                  setAdded((a) => [...a, u])
                  set(creating, u.id)
                  setCreating(null)
                }}
              />
              <DialogFooter>
                <Button variant="outline" onClick={() => setCreating(null)}>
                  Annuler
                </Button>
                <Button type="submit" form={NEW_INTERVENANT_FORM}>
                  {NEW_LABELS[creating].submit}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

/** Question fermée « Oui / Non / Je ne sais pas » */
function OuiNonNspField({ label, value, onChange }: { label: string; value: OuiNonNsp | null; onChange: (v: OuiNonNsp) => void }) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <RadioGroup value={value ?? ""} onValueChange={(v) => onChange(v as OuiNonNsp)} className="flex flex-wrap gap-x-5 gap-y-2">
        {(
          [
            ["oui", "Oui"],
            ["non", "Non"],
            ["nsp", "Je ne sais pas"],
          ] as const
        ).map(([v, l]) => (
          <label key={v} className="flex items-center gap-2 text-sm">
            <RadioGroupItem value={v} />
            {l}
          </label>
        ))}
      </RadioGroup>
    </Field>
  )
}

/** Client ou propriétaire : personne physique (prénom, nom) ou morale (société, SIRET), puis coordonnées */
export function PersonneFields({ id, value: p, onChange }: { id: string; value: PersonneForm; onChange: (p: PersonneForm) => void }) {
  const { people, orgs } = useAnnuaire()
  // Changer le nom détache la fiche de l'annuaire (ce n'est peut-être plus la même personne)
  const set = (k: keyof PersonneForm, v: string) =>
    onChange({ ...p, [k]: v, contactId: ["firstName", "lastName", "societe", "kind"].includes(k) ? undefined : p.contactId })
  const morale = p.kind === "morale"
  const query = morale ? p.societe : `${p.firstName} ${p.lastName}`.trim()
  const personSuggestions = p.contactId ? [] : searchPeople(people, query).map(personSuggestion)
  const orgSuggestions = p.contactId ? [] : searchOrgs(orgs, query).map(orgSuggestion)

  function pickPerson(cid: string) {
    const c = people.find((x) => x.id === cid)
    if (!c) return
    onChange({ ...EMPTY_PERSONNE, civilite: c.civilite ?? "", firstName: c.firstName, lastName: c.lastName, phone: c.phone ?? "", phone2: c.phone2 ?? "", email: c.email ?? "", address: c.address ?? "", contactId: c.id })
  }
  function pickOrg(oid: string) {
    const o = orgs.find((x) => x.id === oid)
    if (!o) return
    onChange({ ...EMPTY_PERSONNE, kind: "morale", societe: o.nom, siret: o.siret ?? "", phone: o.phone ?? "", email: o.email ?? "", address: o.address ?? "", contactId: o.id })
  }

  // Anti-doublon : saisie à la main qui ressemble à une fiche existante
  const similar = p.contactId
    ? []
    : morale
      ? similarOrgs(orgs, { nom: p.societe, siret: p.siret, email: p.email }).map((s) => ({ ...s, entry: orgSuggestion(s.entry) }))
      : similarPeople(people, p).map((s) => ({ ...s, entry: personSuggestion(s.entry) }))
  const picked = p.contactId && (morale ? orgs.find((o) => o.id === p.contactId)?.nom : people.find((x) => x.id === p.contactId) && personneName(p))

  const nameInput = (k: "firstName" | "lastName" | "societe") => (
    <SuggestInput
      id={`${id}-${k === "firstName" ? "first" : k === "lastName" ? "last" : "societe"}`}
      value={p[k]}
      onChange={(e) => set(k, e.target.value)}
      suggestions={morale ? orgSuggestions : personSuggestions}
      onPick={morale ? pickOrg : pickPerson}
    />
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-2 sm:grid-cols-2">
        <ChoiceCard compact selected={p.kind === "physique"} onClick={() => set("kind", "physique")} title="Personne physique" />
        <ChoiceCard compact selected={p.kind === "morale"} onClick={() => set("kind", "morale")} title="Personne morale" description="Société" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {p.kind === "morale" ? (
          <>
            <Field>
              <FieldLabel htmlFor={`${id}-societe`}>Nom de la société</FieldLabel>
              {nameInput("societe")}
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-siret`}>N° de SIRET</FieldLabel>
              <Input id={`${id}-siret`} inputMode="numeric" placeholder="14 chiffres" value={p.siret} onChange={(e) => set("siret", e.target.value)} />
            </Field>
          </>
        ) : (
          <>
            <Field className="sm:col-span-2 sm:max-w-xs">
              <FieldLabel htmlFor={`${id}-civilite`}>Civilité</FieldLabel>
              <SimpleSelect
                id={`${id}-civilite`}
                placeholder="Choisir"
                value={p.civilite || null}
                onChange={(c) => onChange({ ...p, civilite: c ?? "" })}
                options={CIVILITES.map((c) => ({ value: c, label: c }))}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-first`}>Prénom</FieldLabel>
              {nameInput("firstName")}
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-last`}>Nom</FieldLabel>
              {nameInput("lastName")}
            </Field>
          </>
        )}
        <Field>
          <FieldLabel htmlFor={`${id}-phone`}>Téléphone</FieldLabel>
          <Input id={`${id}-phone`} type="tel" value={p.phone} onChange={(e) => set("phone", e.target.value)} />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-mail`}>E-mail</FieldLabel>
          <Input id={`${id}-mail`} type="email" value={p.email} onChange={(e) => set("email", e.target.value)} />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-phone2`}>Deuxième téléphone (optionnel)</FieldLabel>
          <Input id={`${id}-phone2`} type="tel" value={p.phone2} onChange={(e) => set("phone2", e.target.value)} />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-mail2`}>Deuxième e-mail (optionnel)</FieldLabel>
          <Input id={`${id}-mail2`} type="email" value={p.email2} onChange={(e) => set("email2", e.target.value)} />
        </Field>
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor={`${id}-address`}>Adresse postale</FieldLabel>
          <Input id={`${id}-address`} placeholder="N°, rue, code postal, ville" value={p.address} onChange={(e) => set("address", e.target.value)} />
        </Field>
      </div>
      {picked ? (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-brand/[0.06] px-3 py-2 text-sm">
          <BookUser className="size-4 shrink-0 text-brand-ink" />
          <span>
            Infos reprises de la fiche <span className="font-medium">{picked}</span>. Elles sont copiées dans le dossier : modifier la fiche plus tard ne
            changera pas ce dossier.
          </span>
          <Button type="button" variant="ghost" size="xs" className="ml-auto" onClick={() => onChange({ ...p, contactId: undefined })}>
            Ne pas lier
          </Button>
        </p>
      ) : (
        <SimilarAlert items={similar} onUse={morale ? pickOrg : pickPerson} />
      )}
    </div>
  )
}

/** Nom d'une organisation avec les suggestions de l'annuaire (compagnie, tiers) */
function OrgSuggest({
  id,
  value,
  onChange,
  onPick,
  types,
  placeholder,
}: {
  id?: string
  value: string
  onChange: (nom: string) => void
  onPick: (o: { nom: string; email?: string; phone?: string; address?: string }) => void
  types?: OrgType[]
  placeholder?: string
}) {
  const { orgs } = useAnnuaire()
  const exact = orgs.some((o) => norm(o.nom) === norm(value))
  return (
    <SuggestInput
      id={id}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      suggestions={exact ? [] : searchOrgs(orgs, value, types).map(orgSuggestion)}
      onPick={(oid) => {
        const o = orgs.find((x) => x.id === oid)
        if (o) onPick(o)
      }}
    />
  )
}

export function ChoiceCard({
  selected,
  onClick,
  icon,
  title,
  description,
  compact,
}: {
  selected: boolean
  onClick: () => void
  icon?: React.ReactNode
  title: string
  description?: string
  compact?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "flex flex-col items-start gap-1 rounded-lg border bg-background text-left transition-colors hover:border-foreground/30",
        compact ? "p-3" : "p-4",
        selected && "border-brand bg-brand/[0.04] ring-1 ring-brand hover:border-brand",
      )}
    >
      {icon && <span className={cn("mb-1 text-muted-foreground", selected && "text-brand-ink")}>{icon}</span>}
      <span className="text-sm font-medium">{title}</span>
      {description && <span className="text-xs text-muted-foreground">{description}</span>}
    </button>
  )
}

/** Étape façon Deel : « Terminé » en vert au-dessus du libellé quand c'est rempli */
export function RecapItem({ ok, label, detail, optional }: { ok: boolean; label: string; detail?: string; optional?: boolean }) {
  return (
    <li className={cn("flex items-start gap-2.5 rounded-md px-2 py-2", !ok && !optional && "bg-muted/70")}>
      {ok ? (
        <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-tone-done text-white">
          <Check className="size-3" strokeWidth={3} />
        </span>
      ) : (
        <CircleDashed className={cn("mt-0.5 size-5 shrink-0", optional ? "text-muted-foreground/60" : "text-muted-foreground")} />
      )}
      <div className="min-w-0">
        {ok && <span className="block text-[0.7rem] leading-tight font-semibold tracking-wide text-tone-done uppercase">Terminé</span>}
        {!ok && optional && <span className="block text-[0.7rem] leading-tight font-semibold tracking-wide text-muted-foreground uppercase">Optionnel</span>}
        <span className={cn("block font-medium", optional && !ok && "text-muted-foreground")}>{label}</span>
        {detail && <span className="block truncate text-xs text-muted-foreground">{detail}</span>}
      </div>
    </li>
  )
}

export type AssignValue = { gestionnaire: string | null; expert: string | null; reparateur: string | null }
export type NewRole = "expert" | "reparateur"

/**
 * Champs d'assignation — réutilisés dans la création et dans la fiche dossier.
 * L'intervenant suiveur ne s'assigne pas ici : son compte est ouvert à la demande du client.
 * « Ajouter un expert / réparateur » (en bas de chaque liste) ouvre l'écran de saisie géré par le parent.
 */
export function AssignFields({
  value,
  onChange,
  added,
  onCreate,
}: {
  value: AssignValue
  onChange: (k: keyof AssignValue, v: string | null) => void
  /** Intervenants saisis à la main, pas encore enregistrés sur le dossier */
  added: User[]
  onCreate: (role: NewRole) => void
}) {
  const { accounts } = useStore()
  // Comptes inactifs : plus proposés dans un nouveau dossier (sauf celui déjà choisi)
  const opts = (role: string) =>
    [...allUsers(), ...added].filter((u) => u.role === role && (!isDisabled(u.id, accounts) || Object.values(value).includes(u.id))).map((u) => ({
      value: u.id,
      label: role === "reparateur" ? u.structure : fullName(u),
      hint:
        [role === "gestionnaire" && u.structure, u.load !== undefined ? `${u.load} dossiers` : added.includes(u) ? "Ajouté à la main" : undefined]
          .filter(Boolean)
          .join(" · ") || undefined,
    }))
  return (
    <div className="flex flex-col gap-4">
      <Field>
        <FieldLabel>Gestionnaire</FieldLabel>
        <SimpleSelect placeholder="Choisir un gestionnaire" options={opts("gestionnaire")} value={value.gestionnaire} onChange={(v) => onChange("gestionnaire", v)} />
      </Field>
      <Field>
        <FieldLabel>Expert</FieldLabel>
        <SimpleSelect
          placeholder="Choisir un expert"
          options={opts("expert")}
          value={value.expert}
          onChange={(v) => onChange("expert", v)}
          action={{ label: "Ajouter un expert", onSelect: () => onCreate("expert") }}
        />
      </Field>
      <Field>
        <FieldLabel>Réparateur</FieldLabel>
        <SimpleSelect
          placeholder="Optionnel"
          options={opts("reparateur")}
          value={value.reparateur}
          onChange={(v) => onChange("reparateur", v)}
          action={{ label: "Ajouter un réparateur", onSelect: () => onCreate("reparateur") }}
        />
      </Field>
    </div>
  )
}

export const NEW_INTERVENANT_FORM = "new-intervenant"
export const NEW_LABELS: Record<NewRole, { title: string; submit: string }> = {
  expert: { title: "Ajouter un expert", submit: "Ajouter l'expert" },
  reparateur: { title: "Ajouter un réparateur", submit: "Ajouter le réparateur" },
}

/**
 * Saisie d'un expert ou d'un réparateur absent de la liste : même formulaire que l'ajout d'un compte dans l'Annuaire.
 * Le bouton d'envoi est dans le pied de la modale du parent (attribut form={NEW_INTERVENANT_FORM}).
 */
export function NewIntervenantForm({ role, onAdd }: { role: NewRole; onAdd: (u: User) => void }) {
  return (
    <NewUserForm
      role={role}
      formId={NEW_INTERVENANT_FORM}
      onAdd={onAdd}
      note="Il recevra une invitation par e-mail une fois l'assignation enregistrée et apparaîtra dans l'Annuaire."
    />
  )
}
