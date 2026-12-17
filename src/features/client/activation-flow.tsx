"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  Car,
  Check,
  CircleAlert,
  CircleDashed,
  Eye,
  EyeOff,
  Paperclip,
  Pencil,
  Plus,
  Upload,
  UserRound,
} from "lucide-react"

import { Immat } from "@/components/immat"
import { Logo } from "@/components/logo"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  DOC_CATEGORIES,
  expectedDocs,
  receiveDocs,
  type DocCategory,
  type Dossier,
  type TimelineEvent,
} from "@/lib/data"
import { useStore } from "@/lib/store"
import { cn } from "@/lib/utils"
import { CLIENT_DOC_COPY, clientTypeLabel } from "./client-docs"

export type ActivationStep = "password" | "infos" | "pieces" | "lieu" | "recap"

/** Étapes du parcours qui défile, après la création du compte */
type FlowStep = Exclude<ActivationStep, "password">
const STEPS: { id: FlowStep; label: string; hint: string }[] = [
  { id: "infos", label: "Vos informations", hint: "Coordonnées et véhicule" },
  { id: "pieces", label: "Vos documents", hint: "Constat, carte grise, photos" },
  { id: "lieu", label: "Lieu de l'expertise", hint: "Où se trouve votre véhicule" },
  { id: "recap", label: "Récapitulatif", hint: "Vérifiez et envoyez" },
]
const stepIndex = (s: FlowStep) => STEPS.findIndex((x) => x.id === s)

type Infos = {
  client: { firstName: string; lastName: string; phone: string; email: string }
  vehicule: { marque: string; modele: string; immat: string; vin: string }
}
type Upload = { name: string }
/** Lieu de l'expertise (le garage) — vide : le client le donnera plus tard */
type Lieu = { nom: string; adresse: string; phone: string; email: string }

export function ActivationFlow({ id, initialStep }: { id: string; initialStep?: ActivationStep }) {
  const { getDossier } = useStore()
  const d = getDossier(id)
  if (!d) return <p className="p-8 text-muted-foreground">Dossier introuvable.</p>
  return <Flow key={d.id} d={d} initialStep={initialStep} />
}

function Flow({ d, initialStep }: { d: Dossier; initialStep?: ActivationStep }) {
  const { updateDossier } = useStore()
  const router = useRouter()

  const [created, setCreated] = React.useState(
    initialStep ? initialStep !== "password" : !!d.clientAccess?.activatedAt,
  )
  /** Dernière étape atteinte : les étapes 0..reached sont affichées les unes sous les autres */
  const [reached, setReached] = React.useState(
    initialStep && initialStep !== "password" ? stepIndex(initialStep) : 0,
  )
  /** Étape visible à l'écran (mise en avant dans la liste à gauche) */
  const [active, setActive] = React.useState(reached)
  const sectionRefs = React.useRef<(HTMLElement | null)[]>([])
  const pendingScroll = React.useRef<number | null>(initialStep && initialStep !== "password" ? stepIndex(initialStep) : null)
  const [infos, setInfos] = React.useState<Infos>({
    client: { firstName: d.client.firstName, lastName: d.client.lastName, phone: d.client.phone, email: d.client.email },
    vehicule: { marque: d.vehicule.marque, modele: d.vehicule.modele, immat: d.vehicule.immat, vin: d.vehicule.vin ?? "" },
  })
  const [uploads, setUploads] = React.useState<Partial<Record<DocCategory, Upload[]>>>({})
  const [lieu, setLieu] = React.useState<Lieu>({ nom: d.lieuClient?.nom ?? "", adresse: d.lieuClient?.adresse ?? "", phone: d.lieuClient?.phone ?? "", email: d.lieuClient?.email ?? "" })
  const lieuDonne = !!(lieu.nom.trim() && lieu.adresse.trim())
  // Accord pour recevoir les messages du réparateur (retour user 17/12) ; sans réponse ici, une modale le demande à l'ouverture du dossier
  const [accord, setAccord] = React.useState(d.accordReparateur === true)

  /** Fait défiler jusqu'à une étape déjà affichée */
  const scrollTo = (i: number) => sectionRefs.current[i]?.scrollIntoView({ behavior: "smooth", block: "start" })
  /** Passe à l'étape suivante : elle s'ajoute sous la précédente, puis on défile jusqu'à elle */
  const next = (i: number) => {
    if (i + 1 > reached) {
      pendingScroll.current = i + 1
      setReached(i + 1)
    } else scrollTo(i + 1)
  }

  // Défilement vers l'étape qui vient d'apparaître
  React.useEffect(() => {
    if (!created || pendingScroll.current === null) return
    const i = pendingScroll.current
    pendingScroll.current = null
    requestAnimationFrame(() => scrollTo(i))
  }, [reached, created])

  // Étape visible : la dernière dont le haut a passé le premier tiers de l'écran
  React.useEffect(() => {
    if (!created) return
    const onScroll = () => {
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
      let cur = 0
      sectionRefs.current.slice(0, reached + 1).forEach((el, i) => {
        if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.35) cur = i
      })
      setActive(atBottom ? reached : cur)
    }
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [reached, created])

  const expected = expectedDocs(d.type, d.litigeType)
  const has = (c: DocCategory) => (uploads[c]?.length ?? 0) > 0 || d.documents.some((doc) => doc.category === c)
  const missing = expected.filter((c) => !has(c))

  function activate() {
    const now = new Date().toISOString()
    updateDossier(d.id, (x) => ({
      ...x,
      clientAccess: { invitedAt: x.clientAccess?.invitedAt ?? now, ...x.clientAccess, activatedAt: now },
      timeline: [...x.timeline, ev("system", "system", "Compte client activé", `${fullNameOf(x.client)} a créé son mot de passe.`)],
    }))
    setCreated(true)
    window.scrollTo({ top: 0 })
  }

  function submit() {
    const now = new Date().toISOString()
    const added = Object.entries(uploads).flatMap(([cat, files]) =>
      (files ?? []).map((f, i) => ({
        id: `d-${d.id}-${cat}-${Date.now()}-${i}`,
        name: f.name,
        category: cat as DocCategory,
        addedBy: "u-client",
        addedAt: now,
        size: cat === "photos" ? "2,4 Mo" : "1,1 Mo",
      })),
    )
    const changed = diffInfos(d, infos)

    updateDossier(d.id, (x) => {
      const timeline: TimelineEvent[] = [...x.timeline]
      if (changed.length) timeline.push(ev("system", "u-client", "Informations modifiées par le client", changed.join(" · ")))
      if (lieuDonne && !x.lieuClient)
        timeline.push(ev("expertise", "u-client", "Lieu de l'expertise indiqué par le client", [lieu.nom, lieu.adresse, lieu.phone, lieu.email].map((v) => v.trim()).filter(Boolean).join(", ")))
      if (added.length)
        timeline.push(
          ev("document", "u-client", `${added.length} document${added.length > 1 ? "s" : ""} ajouté${added.length > 1 ? "s" : ""} par le client`, [...new Set(added.map((a) => DOC_CATEGORIES[a.category]))].join(", ")),
        )
      timeline.push(
        ev("system", "u-client", x.clientAccess?.submittedAt ? "Dossier complété par le client" : "Dossier envoyé par le client", missing.length ? `Pièces manquantes : ${missing.map((c) => DOC_CATEGORIES[c]).join(", ")}` : "Toutes les pièces demandées sont fournies."),
      )
      const who = [!x.intervenants.gestionnaire && "d'un gestionnaire", !x.intervenants.expert && "d'un expert"].filter(Boolean).join(" et ")
      const attente = x.status === "nouveau" && who ? `Assignation ${who}` : x.pilotage.attente.split(" · pièces manquantes")[0]
      return receiveDocs(x, {
        ...x,
        client: { ...x.client, ...infos.client },
        vehicule: { ...infos.vehicule, immat: infos.vehicule.immat.toUpperCase(), vin: infos.vehicule.vin || undefined },
        documents: [...x.documents, ...added],
        timeline,
        accordReparateur: accord ? true : x.accordReparateur,
        lieuClient: lieuDonne
          ? { nom: lieu.nom.trim(), adresse: lieu.adresse.trim(), phone: lieu.phone.trim() || undefined, email: lieu.email.trim() || undefined, at: x.lieuClient?.at ?? now }
          : x.lieuClient,
        clientAccess: { invitedAt: x.clientAccess?.invitedAt ?? now, activatedAt: x.clientAccess?.activatedAt ?? now, submittedAt: now },
        pilotage: {
          ...x.pilotage,
          ouEnEst: missing.length ? "Dossier envoyé par le client, pièces incomplètes." : "Dossier complet envoyé par le client.",
          attente: missing.length ? `${attente} · pièces manquantes : ${missing.map((c) => DOC_CATEGORIES[c]).join(", ")}` : attente,
        },
      })
    })
    toast.success(`Bienvenue dans votre espace, ${infos.client.firstName}`, {
      description: missing.length ? "Vous pourrez ajouter les documents manquants ici." : "Votre dossier est transmis à Nereids.",
    })
    router.push("/client/dossiers")
  }

  // 1er écran : création du compte, pleine page
  if (!created) return <PasswordStep account={d.client} onDone={activate} />

  const sections: React.ReactNode[] = [
    <InfosStep key="infos" infos={infos} setInfos={setInfos} onNext={() => next(0)} />,
    <PiecesStep key="pieces" d={d} expected={expected} uploads={uploads} setUploads={setUploads} missing={missing} onNext={() => next(1)} />,
    <LieuStep key="lieu" lieu={lieu} setLieu={setLieu} accord={accord} setAccord={setAccord} onNext={() => next(2)} />,
    <RecapStep
      key="recap"
      d={d}
      infos={infos}
      lieu={lieuDonne ? lieu : null}
      expected={expected}
      uploads={uploads}
      missing={missing}
      onEdit={(s) => scrollTo(stepIndex(s as FlowStep))}
      onSubmit={submit}
    />,
  ]

  return (
    <div className="min-h-svh bg-background">
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur lg:border-0">
        <div className="flex h-16 items-center gap-3 px-5 sm:h-20 sm:px-8">
          <Logo />
          {/* Mobile : pas de colonne d'étapes, on rappelle l'étape visible */}
          <p className="ml-auto truncate text-sm text-muted-foreground lg:hidden">
            <span className="tabular-nums">{active + 1}/{STEPS.length}</span> ·{" "}
            <span className="font-medium text-foreground">{STEPS[active].label}</span>
          </p>
        </div>
      </header>

      <div className="mx-auto w-full max-w-5xl px-5 sm:px-8 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-16">
        {/* ─── Étapes (grand écran) ─── */}
        <aside className="hidden lg:block">
          <nav aria-label="Étapes" className="sticky top-28">
            <p className="mb-4 text-sm font-medium text-muted-foreground">Votre dossier en {STEPS.length} étapes</p>
            <ol className="flex flex-col">
              {STEPS.map((st, i) => {
                const done = i < reached
                const open = i <= reached
                const isActive = i === active
                return (
                  <li key={st.id} className="relative pb-6 last:pb-0">
                    {i < STEPS.length - 1 && (
                      <span aria-hidden className={cn("absolute top-8 bottom-1 left-[0.9375rem] w-px", done ? "bg-brand" : "bg-border")} />
                    )}
                    <button
                      type="button"
                      disabled={!open}
                      onClick={() => scrollTo(i)}
                      aria-current={isActive ? "step" : undefined}
                      className="group flex w-full items-start gap-3 text-left disabled:cursor-default"
                    >
                      <span
                        className={cn(
                          "grid size-8 shrink-0 place-items-center rounded-full border text-sm font-semibold tabular-nums transition-colors",
                          done && !isActive && "border-brand bg-brand text-white",
                          isActive && "border-foreground bg-foreground text-background",
                          !open && "bg-background text-muted-foreground",
                        )}
                      >
                        {done && !isActive ? <Check className="size-4" /> : i + 1}
                      </span>
                      <span className="pt-1">
                        <span
                          className={cn(
                            "block text-[15px] font-medium",
                            !open && "text-muted-foreground",
                            open && !isActive && "group-hover:underline",
                            isActive && "font-semibold",
                          )}
                        >
                          {st.label}
                        </span>
                        <span className="block text-sm text-muted-foreground">{st.hint}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>
          </nav>
        </aside>

        {/* ─── Étapes affichées les unes sous les autres ─── */}
        <main className="mx-auto w-full max-w-xl pt-4 pb-32 lg:mx-0 lg:pt-8">
          {sections.slice(0, reached + 1).map((node, i) => (
            <section
              key={STEPS[i].id}
              ref={(el) => {
                sectionRefs.current[i] = el
              }}
              aria-labelledby={`step-${STEPS[i].id}`}
              className={cn(
                "scroll-mt-24 sm:scroll-mt-28",
                i > 0 && "mt-12 border-t pt-12",
                // La dernière étape occupe l'écran : elle peut remonter en haut quand on y arrive
                i === reached && "min-h-[calc(100svh-9rem)]",
              )}
            >
              <StepContext.Provider value={{ id: STEPS[i].id, current: i === reached }}>
                {node}
              </StepContext.Provider>
            </section>
          ))}
        </main>
      </div>
    </div>
  )
}

// ─── 1. Création du compte (commun à tous les comptes créés depuis la plateforme) ──

/**
 * Écran d'arrivée depuis l'e-mail d'invitation : pleine page, sans étapes.
 * Le compte existe déjà (créé par Nereids) : on rappelle l'e-mail de connexion et on demande un mot de passe.
 */
export function PasswordStep({
  account,
  onDone,
}: {
  account: { firstName: string; email: string }
  onDone: () => void
}) {
  const [pwd, setPwd] = React.useState("")
  const [show, setShow] = React.useState(false)

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="flex h-16 items-center px-5 sm:h-20 sm:px-8">
        <Logo />
      </header>

      <main className="flex flex-1 items-center justify-center px-5 pt-6 pb-28">
        <form
          className="w-full max-w-md"
          onSubmit={(e) => {
            e.preventDefault()
            onDone()
          }}
        >
          <h1 className="text-center text-3xl font-bold tracking-tight">Bienvenue {account.firstName}</h1>
          <p className="mt-3 text-center text-[15px] text-muted-foreground">
            Un compte Nereids a été créé pour vous avec l&apos;adresse{" "}
            <span className="font-semibold text-foreground">{account.email}</span>. C&apos;est avec elle que vous vous
            connecterez.
          </p>

          <Field className="mt-8">
            <FieldLabel htmlFor="a-pwd">Créez votre mot de passe</FieldLabel>
            {/* Identifiant pour les gestionnaires de mots de passe */}
            <input type="email" autoComplete="username" value={account.email} readOnly hidden />
            <div className="relative">
              <Input
                id="a-pwd"
                type={show ? "text" : "password"}
                autoFocus
                autoComplete="new-password"
                value={pwd}
                onChange={(e) => setPwd(e.target.value)}
                className="h-12 bg-card pr-12 text-base"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute top-1 right-1"
                aria-label={show ? "Masquer" : "Afficher"}
                onClick={() => setShow((s) => !s)}
              >
                {show ? <EyeOff /> : <Eye />}
              </Button>
            </div>
            {/* Proto : aucun contrôle, n'importe quel mot de passe est accepté */}
          </Field>

          <Button type="submit" size="lg" className="mt-6 h-12 w-full text-base">
            Créer mon compte
          </Button>
          <p className="mt-4 text-center text-xs text-muted-foreground">
            En créant votre compte, vous acceptez les conditions d&apos;utilisation et la politique de confidentialité de
            Nereids.
          </p>
        </form>
      </main>
    </div>
  )
}

// ─── 3. Vérification des informations ───────────────────────────────────────

function InfosStep({ infos, setInfos, onNext }: { infos: Infos; setInfos: React.Dispatch<React.SetStateAction<Infos>>; onNext: () => void }) {
  const [editing, setEditing] = React.useState<"client" | "vehicule" | null>(null)
  const setIn = <K extends keyof Infos>(k: K, field: keyof Infos[K], v: string) =>
    setInfos((p) => ({ ...p, [k]: { ...p[k], [field]: v } }))

  return (
    <StepLayout
      title="Vérifiez vos informations"
      subtitle="Elles ont été remplies par Nereids. Corrigez-les si besoin."
      action={
        <Button size="lg" className="flex-1" onClick={onNext}>
          {editing ? "Enregistrer et continuer" : "C'est correct, continuer"}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <InfoBlock
          icon={<UserRound />}
          title="Mes coordonnées"
          editing={editing === "client"}
          onEdit={() => setEditing(editing === "client" ? null : "client")}
          rows={[
            ["Nom", `${infos.client.firstName} ${infos.client.lastName}`],
            ["Téléphone", infos.client.phone],
            ["E-mail", infos.client.email],
          ]}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="i-first" label="Prénom" value={infos.client.firstName} onChange={(v) => setIn("client", "firstName", v)} />
            <TextField id="i-last" label="Nom" value={infos.client.lastName} onChange={(v) => setIn("client", "lastName", v)} />
            <TextField id="i-phone" label="Téléphone" type="tel" value={infos.client.phone} onChange={(v) => setIn("client", "phone", v)} />
            <TextField id="i-mail" label="E-mail" type="email" value={infos.client.email} onChange={(v) => setIn("client", "email", v)} />
          </div>
        </InfoBlock>

        <InfoBlock
          icon={<Car />}
          title="Mon véhicule"
          editing={editing === "vehicule"}
          onEdit={() => setEditing(editing === "vehicule" ? null : "vehicule")}
          rows={[
            ["Véhicule", `${infos.vehicule.marque} ${infos.vehicule.modele}`.trim()],
            ["Immatriculation", <Immat key="i" value={infos.vehicule.immat} />],
            ["VIN", infos.vehicule.vin || <span key="v" className="text-muted-foreground">Non renseigné</span>],
          ]}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="i-marque" label="Marque" value={infos.vehicule.marque} onChange={(v) => setIn("vehicule", "marque", v)} />
            <TextField id="i-modele" label="Modèle" value={infos.vehicule.modele} onChange={(v) => setIn("vehicule", "modele", v)} />
            <TextField id="i-immat" label="Immatriculation" className="uppercase" value={infos.vehicule.immat} onChange={(v) => setIn("vehicule", "immat", v)} />
            <TextField id="i-vin" label="VIN (si disponible)" hint="Case E de la carte grise" className="uppercase" value={infos.vehicule.vin} onChange={(v) => setIn("vehicule", "vin", v)} />
          </div>
        </InfoBlock>
      </div>
    </StepLayout>
  )
}

export function InfoBlock({
  icon,
  title,
  rows,
  editing,
  onEdit,
  children,
}: {
  icon: React.ReactNode
  title: string
  rows: [string, React.ReactNode][]
  editing: boolean
  onEdit: () => void
  children: React.ReactNode
}) {
  return (
    <section className="rounded-xl border bg-card">
      <div className="flex items-center gap-3 border-b px-4 py-3">
        <span className="text-brand-ink [&_svg]:size-5">{icon}</span>
        <h2 className="font-semibold">{title}</h2>
        <Button variant={editing ? "secondary" : "ghost"} size="sm" className="ml-auto" onClick={onEdit}>
          {editing ? <Check /> : <Pencil />}
          {editing ? "OK" : "Modifier"}
        </Button>
      </div>
      <div className="p-4">
        {editing ? (
          children
        ) : (
          <dl className="flex flex-col gap-3">
            {rows.map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-4 text-[15px]">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="min-w-0 truncate text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  )
}

export function TextField({
  id,
  label,
  value,
  onChange,
  type = "text",
  hint,
  className,
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  type?: string
  hint?: string
  className?: string
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} className={cn("h-11 text-base", className)} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </Field>
  )
}

// ─── 4. Dépôt des pièces ─────────────────────────────────────────────────────

function PiecesStep({
  d,
  expected,
  uploads,
  setUploads,
  missing,
  onNext,
}: {
  d: Dossier
  expected: DocCategory[]
  uploads: Partial<Record<DocCategory, Upload[]>>
  setUploads: React.Dispatch<React.SetStateAction<Partial<Record<DocCategory, Upload[]>>>>
  missing: DocCategory[]
  onNext: () => void
}) {
  function add(c: DocCategory, files: Upload[]) {
    setUploads((p) => ({ ...p, [c]: [...(p[c] ?? []), ...files] }))
  }
  function remove(c: DocCategory, i: number) {
    setUploads((p) => ({ ...p, [c]: (p[c] ?? []).filter((_, j) => j !== i) }))
  }

  return (
    <StepLayout
      title="Envoyez vos documents"
      subtitle="Prenez-les en photo avec votre téléphone ou importez un fichier."
      action={
        <Button size="lg" className="flex-1" onClick={onNext}>
          Continuer
        </Button>
      }
      extra={
        missing.length > 0 && (
          <p className="text-center text-sm text-muted-foreground">Il vous manque un document ? Vous pourrez l&apos;ajouter plus tard.</p>
        )
      }
    >
      <div className="flex flex-col gap-3">
        {expected.map((c) => (
          <DocSlot
            key={c}
            category={c}
            files={uploads[c] ?? []}
            existing={d.documents.filter((doc) => doc.category === c).map((doc) => doc.name)}
            multiple={c === "photos"}
            onAdd={(f) => add(c, f)}
            onRemove={(i) => remove(c, i)}
          />
        ))}
        {/* Au-delà des pièces demandées, le client peut en déposer d'autres (point client 14/12) */}
        <DocSlot
          category="autre"
          files={uploads.autre ?? []}
          existing={[]}
          multiple
          onAdd={(f) => add("autre", f)}
          onRemove={(i) => remove("autre", i)}
        />
      </div>
    </StepLayout>
  )
}

// ─── 5. Lieu de l'expertise ──────────────────────────────────────────────────

function LieuStep({
  lieu,
  setLieu,
  accord,
  setAccord,
  onNext,
}: {
  lieu: Lieu
  setLieu: React.Dispatch<React.SetStateAction<Lieu>>
  accord: boolean
  setAccord: (v: boolean) => void
  onNext: () => void
}) {
  const filled = !!(lieu.nom.trim() && lieu.adresse.trim())
  return (
    <StepLayout
      title="Où se trouve votre véhicule ?"
      subtitle="Indiquez le garage où aura lieu l'expertise. L'expert confirmera ce lieu ou vous en proposera un autre."
      action={
        <Button size="lg" className="flex-1" onClick={onNext} disabled={!filled}>
          Continuer
        </Button>
      }
      extra={
        <Button
          size="lg"
          variant="ghost"
          className="w-full"
          onClick={() => {
            setLieu({ nom: "", adresse: "", phone: "", email: "" })
            onNext()
          }}
        >
          Je ne sais pas encore
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <TextField id="l-nom" label="Nom du garage" value={lieu.nom} onChange={(v) => setLieu((p) => ({ ...p, nom: v }))} />
        <TextField id="l-adresse" label="Adresse" value={lieu.adresse} onChange={(v) => setLieu((p) => ({ ...p, adresse: v }))} />
        {/* Facultatifs : le client les donne s'il les a (point client 14/12) */}
        <TextField id="l-phone" label="Téléphone du garage (facultatif)" type="tel" value={lieu.phone} onChange={(v) => setLieu((p) => ({ ...p, phone: v }))} />
        <TextField id="l-email" label="E-mail du garage (facultatif)" type="email" value={lieu.email} onChange={(v) => setLieu((p) => ({ ...p, email: v }))} />
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border bg-card p-3 text-[15px]">
          <Checkbox className="mt-0.5" checked={accord} onCheckedChange={(c) => setAccord(!!c)} />
          <span>
            J&apos;accepte de recevoir les messages du réparateur sur la plateforme
            <span className="mt-0.5 block text-sm text-muted-foreground">Vous pourrez changer d&apos;avis à tout moment depuis votre dossier.</span>
          </span>
        </label>
      </div>
    </StepLayout>
  )
}

const FAKE_NAMES: Partial<Record<DocCategory, string>> = {
  constat: "Constat amiable.jpg",
  carte_grise: "Carte grise.jpg",
}

function DocSlot({
  category,
  files,
  existing,
  multiple,
  onAdd,
  onRemove,
}: {
  category: DocCategory
  files: Upload[]
  existing: string[]
  multiple: boolean
  onAdd: (f: Upload[]) => void
  onRemove: (i: number) => void
}) {
  const fileRef = React.useRef<HTMLInputElement>(null)
  const copy = CLIENT_DOC_COPY[category] ?? { label: DOC_CATEGORIES[category], hint: "" }
  const done = files.length + existing.length > 0

  // Sur mobile : sélecteur natif (appareil photo, galerie, fichiers). Sur ordinateur (démo) : fichier fictif ajouté directement.
  function pick() {
    if (window.matchMedia("(pointer: coarse)").matches) return fileRef.current?.click()
    const n = files.length + existing.length + 1
    onAdd([{ name: category === "photos" ? `Photo ${n}.jpg` : category === "autre" ? `Document ${n}.pdf` : (FAKE_NAMES[category] ?? `${DOC_CATEGORIES[category]}.pdf`) }])
  }
  function onFiles(e: React.ChangeEvent<HTMLInputElement>) {
    onAdd(Array.from(e.target.files ?? []).map((f) => ({ name: f.name })))
    e.target.value = ""
  }

  const input = <input ref={fileRef} type="file" accept="image/*,application/pdf" multiple={multiple} hidden onChange={onFiles} />

  // « Autres documents » : un simple bouton tant que rien n'est ajouté, pour ne pas se confondre avec les pièces demandées (retour user 17/12)
  if (category === "autre" && !done)
    return (
      <div>
        <Button variant="ghost" className="-ml-2 text-brand-ink" onClick={pick}>
          <Plus /> Ajouter un autre document
        </Button>
        {input}
      </div>
    )

  return (
    <section className="rounded-lg border bg-card p-3">
      <div className="flex items-center gap-3">
        {done ? <Check className="size-4 shrink-0 text-tone-done" /> : <CircleDashed className="size-4 shrink-0 text-muted-foreground" />}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{copy.label}</p>
          {copy.hint && <p className="text-xs text-muted-foreground">{copy.hint}</p>}
        </div>
        <Button size="sm" variant="outline" onClick={pick}>
          <Upload /> Ajouter
        </Button>
      </div>

      {(existing.length > 0 || files.length > 0) && (
        <ul className="mt-2 flex flex-wrap gap-1.5 pl-7">
          {existing.map((name) => (
            <li key={name} className="flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs">
              <Paperclip className="size-3" /> {name}
            </li>
          ))}
          {files.map((f, i) => (
            <li key={i} className="flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs">
              <Paperclip className="size-3" /> <span className="max-w-40 truncate">{f.name}</span>
              <button className="ml-1 text-muted-foreground hover:text-foreground" onClick={() => onRemove(i)} aria-label={`Retirer ${f.name}`}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {input}
    </section>
  )
}

// ─── 5. Récapitulatif ────────────────────────────────────────────────────────

function RecapStep({
  d,
  infos,
  lieu,
  expected,
  uploads,
  missing,
  onEdit,
  onSubmit,
}: {
  d: Dossier
  infos: Infos
  lieu: Lieu | null
  expected: DocCategory[]
  uploads: Partial<Record<DocCategory, Upload[]>>
  missing: DocCategory[]
  onEdit: (s: ActivationStep) => void
  onSubmit: () => void
}) {
  return (
    <StepLayout
      title="Récapitulatif"
      subtitle="Vérifiez une dernière fois avant d'accéder à votre espace."
      action={
        <Button size="lg" className="flex-1" onClick={onSubmit}>
          Confirmer et accéder à mon espace
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <RecapCard title="Mon dossier">
          <Row k="Type" v={clientTypeLabel(d)} />
          <Row k="Référence" v={d.ref} />
        </RecapCard>

        <RecapCard title="Mes informations" onEdit={() => onEdit("infos")}>
          <Row k="Nom" v={`${infos.client.firstName} ${infos.client.lastName}`} />
          <Row k="Téléphone" v={infos.client.phone} />
          <Row k="E-mail" v={infos.client.email} />
          <Row k="Véhicule" v={`${infos.vehicule.marque} ${infos.vehicule.modele}`.trim()} />
          <Row k="Immatriculation" v={<Immat value={infos.vehicule.immat} />} />
        </RecapCard>

        <RecapCard title="Lieu de l'expertise" onEdit={() => onEdit("lieu")}>
          {lieu ? (
            <>
              <Row k="Garage" v={lieu.nom} />
              <Row k="Adresse" v={lieu.adresse} />
              {lieu.phone.trim() && <Row k="Téléphone" v={lieu.phone} />}
              {lieu.email.trim() && <Row k="E-mail" v={lieu.email} />}
            </>
          ) : (
            <p className="text-[15px] text-muted-foreground">Pas encore indiqué : vous pourrez le faire depuis votre espace.</p>
          )}
        </RecapCard>

        <RecapCard title="Mes documents" onEdit={() => onEdit("pieces")}>
          <ul className="flex flex-col gap-2.5">
            {expected.map((c) => {
              const n = (uploads[c]?.length ?? 0) + d.documents.filter((doc) => doc.category === c).length
              const ok = !missing.includes(c)
              return (
                <li key={c} className="flex items-center gap-3 text-[15px]">
                  {ok ? <Check className="size-5 text-tone-done" /> : <CircleAlert className="size-5 text-tone-waiting" />}
                  <span className="flex-1">{CLIENT_DOC_COPY[c]?.label ?? DOC_CATEGORIES[c]}</span>
                  <span className={cn("text-sm font-medium", ok ? "text-muted-foreground" : "text-tone-waiting")}>
                    {ok ? (c === "photos" ? `${n} photo${n > 1 ? "s" : ""}` : "Déposé") : "Manquant"}
                  </span>
                </li>
              )
            })}
            {(uploads.autre?.length ?? 0) > 0 && (
              <li className="flex items-center gap-3 text-[15px]">
                <Check className="size-5 text-tone-done" />
                <span className="flex-1">Autres documents</span>
                <span className="text-sm font-medium text-muted-foreground">{uploads.autre!.length}</span>
              </li>
            )}
          </ul>
          {missing.length > 0 && (
            <p className="mt-3 rounded-md bg-tone-waiting-bg/40 px-3 py-2 text-sm text-tone-waiting">
              Pas de souci : vous pourrez ajouter les documents manquants depuis votre espace.
            </p>
          )}
        </RecapCard>
      </div>
    </StepLayout>
  )
}

function RecapCard({ title, onEdit, children }: { title: string; onEdit?: () => void; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">{title}</h2>
        {onEdit && (
          <Button variant="link" size="sm" className="h-auto p-0" onClick={onEdit}>
            Modifier
          </Button>
        )}
      </div>
      <div className="flex flex-col gap-2.5">{children}</div>
    </section>
  )
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 text-[15px]">
      <span className="text-muted-foreground">{k}</span>
      <span className="min-w-0 truncate text-right font-medium">{v}</span>
    </div>
  )
}

// ─── Mise en page commune ────────────────────────────────────────────────────

/** Étape dans laquelle est rendu un StepLayout (parcours qui défile) */
const StepContext = React.createContext<{ id: string; current: boolean }>({ id: "", current: true })

export function StepLayout({
  icon,
  title,
  subtitle,
  action,
  extra,
  children,
}: {
  icon?: React.ReactNode
  title: string
  subtitle?: string
  /** Bouton principal */
  action: React.ReactNode
  /** Sous le bouton principal (lien secondaire, mention) */
  extra?: React.ReactNode
  children: React.ReactNode
}) {
  const { id, current } = React.useContext(StepContext)
  return (
    <>
      {icon && <span className="mb-4 grid size-11 place-items-center rounded-xl bg-brand-soft text-brand-ink [&_svg]:size-5">{icon}</span>}
      <h2 id={`step-${id}`} className="text-2xl font-bold tracking-tight">
        {title}
      </h2>
      {subtitle && <p className="mt-1 text-[15px] text-muted-foreground">{subtitle}</p>}
      <div className="mt-6">{children}</div>
      {/* Boutons seulement sur l'étape en cours : les étapes passées restent modifiables en remontant */}
      {current && (
        <div className="mt-8 flex flex-col gap-2">
          <div className="flex">{action}</div>
          {extra}
        </div>
      )}
    </>
  )
}

// ─── Utilitaires ─────────────────────────────────────────────────────────────

function ev(kind: TimelineEvent["kind"], author: string, title: string, body?: string): TimelineEvent {
  return { id: `e${Date.now()}${Math.random().toString(36).slice(2, 6)}`, at: new Date().toISOString(), kind, author, title, body }
}

function fullNameOf(c: { firstName: string; lastName: string }) {
  return `${c.firstName} ${c.lastName}`
}

function diffInfos(d: Dossier, i: Infos): string[] {
  const out: string[] = []
  const pairs: [string, string | undefined, string][] = [
    ["Prénom", d.client.firstName, i.client.firstName],
    ["Nom", d.client.lastName, i.client.lastName],
    ["Téléphone", d.client.phone, i.client.phone],
    ["E-mail", d.client.email, i.client.email],
    ["Marque", d.vehicule.marque, i.vehicule.marque],
    ["Modèle", d.vehicule.modele, i.vehicule.modele],
    ["Immatriculation", d.vehicule.immat, i.vehicule.immat.toUpperCase()],
    ["VIN", d.vehicule.vin ?? "", i.vehicule.vin],
  ]
  for (const [label, before, after] of pairs) if ((before ?? "") !== after) out.push(`${label} : ${after || "—"}`)
  return out
}
