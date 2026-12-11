"use client"

import * as React from "react"
import { Building2, FileText, Info, Landmark, MoreHorizontal, Pencil, Plus, Power, Upload, Users } from "lucide-react"
import { toast } from "sonner"

import { useRole } from "@/components/app-shell/role-context"
import { PageHeader } from "@/components/page-header"
import { SimpleSelect } from "@/components/simple-select"
import { AbonnementBadge } from "@/components/status-badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { UserAvatar } from "@/components/user-avatar"
import { AccountBadge, intervenantStatus, lastLogin } from "@/features/admin/users-page"
import { ABONNEMENTS, userOrg, useAnnuaire, type Organisation } from "@/lib/annuaire"
import { allUsers, fullName, isDisabled, type User } from "@/lib/data"
import { AccountActiveDialog, AccountActiveSwitch } from "@/features/admin/account-active"
import { useStore } from "@/lib/store"

const ROLE_LABEL: Record<string, string> = { expert: "Expert", gestionnaire: "Gestionnaire", admin_cabinet: "Administrateur" }

/** Espace de l'administrateur du cabinet : fiche du cabinet (infos, logo, RIB) et équipe (gestionnaires, experts) */
export function CabinetPage() {
  const { user } = useRole()
  const { orgs } = useAnnuaire()
  const org = userOrg(user, orgs)
  if (!org) return <PageHeader title="Mon cabinet" description="Aucun cabinet rattaché à votre compte." />
  return <CabinetContent key={org.id} org={org} me={user} />
}

function CabinetContent({ org, me }: { org: Organisation; me: User }) {
  const { saveOrg, inviteUser, updateAccount, accounts } = useStore()
  const { orgs } = useAnnuaire()
  const [f, setF] = React.useState({
    nom: org.nom,
    siret: org.siret ?? "",
    phone: org.phone ?? "",
    email: org.email ?? "",
    address: org.address ?? "",
    titulaire: org.rib?.titulaire ?? org.nom,
    iban: org.rib?.iban ?? "",
    bic: org.rib?.bic ?? "",
    logo: org.logo ?? "",
  })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value }))
  /** Modale ouverte : ajout ou modification d'un membre */
  const [dialog, setDialog] = React.useState<{ kind: "add" } | { kind: "edit"; user: User } | null>(null)
  /** Expert à passer en inactif ou à réactiver */
  const [toggling, setToggling] = React.useState<User | null>(null)

  const dirty =
    f.nom !== org.nom ||
    f.siret !== (org.siret ?? "") ||
    f.phone !== (org.phone ?? "") ||
    f.email !== (org.email ?? "") ||
    f.address !== (org.address ?? "") ||
    f.iban !== (org.rib?.iban ?? "") ||
    f.bic !== (org.rib?.bic ?? "") ||
    f.titulaire !== (org.rib?.titulaire ?? org.nom) ||
    f.logo !== (org.logo ?? "")

  const save = () => {
    saveOrg({
      ...org,
      nom: f.nom.trim() || org.nom,
      siret: f.siret.trim() || undefined,
      phone: f.phone.trim() || undefined,
      email: f.email.trim() || undefined,
      address: f.address.trim() || undefined,
      logo: f.logo || undefined,
      rib: f.iban.trim() ? { titulaire: f.titulaire.trim() || undefined, iban: f.iban.trim(), bic: f.bic.trim() || undefined } : undefined,
    })
    toast.success("Fiche du cabinet enregistrée")
  }

  const pickLogo = (file?: File) => {
    if (!file) return
    const r = new FileReader()
    r.onload = () => setF((s) => ({ ...s, logo: String(r.result) }))
    r.readAsDataURL(file)
  }

  // Équipe : tous les comptes rattachés au cabinet
  const team = React.useMemo(
    () => allUsers().filter((u) => ["expert", "gestionnaire", "admin_cabinet"].includes(u.role) && userOrg(u, orgs)?.id === org.id),
    // accounts : les invitations ajoutent des utilisateurs
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [orgs, accounts, org.id],
  )

  // Un expert inactif libère sa place au contrat (il reste listé, ses dossiers gardent son nom)
  const experts = team.filter((u) => u.role === "expert" && !isDisabled(u.id, accounts))
  /** Places d'expert encore disponibles au contrat (undefined = pas de limite) */
  const places = org.maxExperts === undefined ? undefined : Math.max(0, org.maxExperts - experts.length)
  const limitReached = places === 0

  function saveMember(v: MemberValues) {
    if (dialog?.kind === "edit") {
      const now = new Date().toISOString()
      const profile = { firstName: v.firstName, lastName: v.lastName, email: v.email, phone: v.phone }
      updateAccount(dialog.user.id, (a) => ({
        // Compte de démo déjà actif : la modification ne le repasse pas en invitation en attente
        ...(a ?? { invitedAt: now, activatedAt: now }),
        profile: { ...a?.profile, ...profile },
      }))
      toast.success("Membre modifié")
    } else {
      const u: User = {
        id: `u-n-${Date.now().toString(36)}`,
        ...v,
        structure: org.nom,
        fonction: v.role === "expert" ? "Expert automobile" : "Gestionnaire de dossiers",
      }
      inviteUser(u)
      updateAccount(u.id, (a) => ({ ...a!, addedBy: me.id }))
      toast.success(`Invitation envoyée à ${u.email}`, { description: "Nereids est informé de cet ajout." })
    }
    setDialog(null)
  }

  return (
    <>
      <PageHeader title="Mon cabinet" description="Ces informations apparaissent sur les devis et les factures, et le RIB est accessible à vos clients dans leur dossier." />

      <div className="flex flex-col gap-6">
        {/* Contrat fixé par Nereids (fiche du cabinet dans l'annuaire) : lecture seule pour le cabinet */}
        <section className="rounded-xl border bg-card p-5">
          <h2 className="mb-4 flex items-center gap-2 text-base font-semibold">
            <FileText className="size-4 text-muted-foreground" /> Mon contrat
          </h2>
          <dl className="grid gap-4 text-sm md:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <dt className="text-muted-foreground">Abonnement</dt>
              <dd>
                <span className="flex items-center gap-2 font-medium">
                  <AbonnementBadge abonnement={org.abonnement} />
                  {org.abonnement && ABONNEMENTS[org.abonnement].detail}
                </span>
              </dd>
            </div>
            <div className="flex flex-col gap-1.5">
              <dt className="text-muted-foreground">Experts</dt>
              <dd>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  {/* Une pastille par place : l'expert qui l'occupe, ou un cercle vide */}
                  <span className="flex flex-wrap gap-1" aria-hidden>
                    {experts.map((u) => (
                      <UserAvatar key={u.id} user={u} className="size-7" />
                    ))}
                    {Array.from({ length: places ?? 0 }, (_, i) => (
                      <span key={i} className="size-7 rounded-full border-2 border-dashed border-muted-foreground/40" />
                    ))}
                  </span>
                  <span className="font-medium">
                    <span className="tabular-nums">{org.maxExperts === undefined ? experts.length : `${experts.length}/${org.maxExperts}`}</span> expert{(org.maxExperts ?? experts.length) > 1 ? "s" : ""}
                  </span>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">Pour modifier votre contrat, contactez Nereids.</p>
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-xl border bg-card p-5">
          <h2 className="mb-4 flex items-center gap-2 text-base font-semibold">
            <Building2 className="size-4 text-muted-foreground" /> Informations du cabinet
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="c-nom">Nom du cabinet</FieldLabel>
              <Input id="c-nom" value={f.nom} onChange={set("nom")} />
            </Field>
            <Field>
              <FieldLabel htmlFor="c-siret">SIRET</FieldLabel>
              <Input id="c-siret" value={f.siret} onChange={set("siret")} />
            </Field>
            <Field>
              <FieldLabel htmlFor="c-email">E-mail</FieldLabel>
              <Input id="c-email" type="email" value={f.email} onChange={set("email")} />
            </Field>
            <Field>
              <FieldLabel htmlFor="c-phone">Téléphone</FieldLabel>
              <Input id="c-phone" value={f.phone} onChange={set("phone")} />
            </Field>
            <Field className="md:col-span-2">
              <FieldLabel htmlFor="c-addr">Adresse postale</FieldLabel>
              <Input id="c-addr" value={f.address} onChange={set("address")} />
            </Field>
            <Field className="md:col-span-2">
              <FieldLabel>Logo</FieldLabel>
              <div className="flex items-center gap-4">
                <div className="flex size-16 items-center justify-center overflow-hidden rounded-lg border bg-muted/40">
                  {f.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={f.logo} alt="Logo du cabinet" className="size-full object-contain" />
                  ) : (
                    <Building2 className="size-6 text-muted-foreground" />
                  )}
                </div>
                <Button variant="outline" size="sm" nativeButton={false} render={<label className="cursor-pointer" />}>
                  <Upload /> {f.logo ? "Changer le logo" : "Ajouter un logo"}
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => pickLogo(e.target.files?.[0])} />
                </Button>
                {f.logo && (
                  <Button variant="ghost" size="sm" onClick={() => setF((s) => ({ ...s, logo: "" }))}>
                    Retirer
                  </Button>
                )}
              </div>
            </Field>
          </div>
        </section>

        <section className="rounded-xl border bg-card p-5">
          <h2 className="mb-1 flex items-center gap-2 text-base font-semibold">
            <Landmark className="size-4 text-muted-foreground" /> RIB du cabinet
          </h2>
          <p className="mb-4 text-sm text-muted-foreground">Affiché au client dans le dossier et sur vos factures pour faciliter le règlement.</p>
          <div className="grid gap-4 md:grid-cols-2">
            <Field className="md:col-span-2">
              <FieldLabel htmlFor="c-tit">Titulaire du compte</FieldLabel>
              <Input id="c-tit" value={f.titulaire} onChange={set("titulaire")} />
            </Field>
            <Field>
              <FieldLabel htmlFor="c-iban">IBAN</FieldLabel>
              <Input id="c-iban" value={f.iban} onChange={set("iban")} placeholder="FR76 …" className="tabular-nums" />
            </Field>
            <Field>
              <FieldLabel htmlFor="c-bic">BIC</FieldLabel>
              <Input id="c-bic" value={f.bic} onChange={set("bic")} className="tabular-nums" />
            </Field>
          </div>
        </section>

        <div className="flex justify-end">
          <Button onClick={save} disabled={!dirty}>
            Enregistrer la fiche du cabinet
          </Button>
        </div>

        <section className="rounded-xl border bg-card p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Users className="size-4 text-muted-foreground" /> Équipe du cabinet
            </h2>
            <Button size="sm" onClick={() => setDialog({ kind: "add" })}>
              <Plus /> Ajouter un membre
            </Button>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nom</TableHead>
                <TableHead>Rôle</TableHead>
                <TableHead>E-mail</TableHead>
                <TableHead>Téléphone</TableHead>
                <TableHead>Compte</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {team.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <span className="flex items-center gap-2">
                      <UserAvatar user={u} className="size-7" />
                      <span className="font-medium">{fullName(u)}</span>
                      {u.id === me.id && <span className="text-xs text-muted-foreground">(vous)</span>}
                    </span>
                  </TableCell>
                  <TableCell>{ROLE_LABEL[u.role] ?? u.role}</TableCell>
                  <TableCell className="text-muted-foreground">{u.email}</TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{u.phone || "—"}</TableCell>
                  <TableCell>
                    <AccountBadge status={intervenantStatus(u.id, accounts[u.id])} lastLoginAt={lastLogin(u.id, accounts[u.id])} />
                  </TableCell>
                  <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions pour ${fullName(u)}`} />}>
                          <MoreHorizontal />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuItem onClick={() => setDialog({ kind: "edit", user: u })}>
                            <Pencil /> Modifier
                          </DropdownMenuItem>
                          {u.id !== me.id && (
                            // Pas de suppression : le membre passe inactif, ses dossiers restent à son nom (point client 11/12)
                            <DropdownMenuItem onClick={() => setToggling(u)}>
                              <Power /> {isDisabled(u.id, accounts) ? "Réactiver" : "Passer en inactif"}
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      </div>

      <AccountActiveDialog user={toggling} onClose={() => setToggling(null)} />

      {(dialog?.kind === "add" || dialog?.kind === "edit") && (
        <MemberDialog
          member={dialog.kind === "edit" ? dialog.user : undefined}
          canToggle={dialog.kind === "edit" && dialog.user.id !== me.id}
          maxExperts={limitReached ? org.maxExperts : undefined}
          onClose={() => setDialog(null)}
          onSave={saveMember}
        />
      )}
    </>
  )
}

type MemberValues = Pick<User, "firstName" | "lastName" | "email" | "phone"> & { role: "expert" | "gestionnaire" }

/** Ajout ou modification d'un membre (son rôle ne change pas). `maxExperts` : limite du contrat déjà atteinte, l'ajout d'un expert est bloqué */
function MemberDialog({
  member,
  canToggle,
  maxExperts,
  onClose,
  onSave,
}: {
  member?: User
  /** Interrupteur Actif / Inactif (pas sur son propre compte) */
  canToggle?: boolean
  maxExperts?: number
  onClose: () => void
  onSave: (v: MemberValues) => void
}) {
  const [role, setRole] = React.useState<"expert" | "gestionnaire">("gestionnaire")
  const [firstName, setFirstName] = React.useState(member?.firstName ?? "")
  const [lastName, setLastName] = React.useState(member?.lastName ?? "")
  const [email, setEmail] = React.useState(member?.email ?? "")
  const [phone, setPhone] = React.useState(member?.phone ?? "")
  const [tried, setTried] = React.useState(false)
  const valid = firstName.trim() && lastName.trim() && /^\S+@\S+\.\S+$/.test(email.trim())
  const blocked = !member && role === "expert" && maxExperts !== undefined

  const submit = () => {
    setTried(true)
    if (!valid || blocked) return
    onSave({ role, firstName: firstName.trim(), lastName: lastName.trim(), email: email.trim(), phone: phone.trim() })
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{member ? "Modifier le membre" : "Ajouter un membre au cabinet"}</DialogTitle>
          <DialogDescription>
            {member ? `${fullName(member)} · ${ROLE_LABEL[member.role] ?? member.role}` : "La personne reçoit une invitation par e-mail pour activer son compte. Nereids est informé de l'ajout."}
          </DialogDescription>
        </DialogHeader>
        {member && canToggle && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-muted/60 px-3 py-2.5">
            <span className="text-sm text-muted-foreground">Statut du compte</span>
            <AccountActiveSwitch user={member} />
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {!member && (
            <Field className="sm:col-span-2">
              <FieldLabel>Rôle</FieldLabel>
              <SimpleSelect
                value={role}
                onChange={(v) => v && setRole(v as "expert" | "gestionnaire")}
                options={[
                  { value: "gestionnaire", label: "Gestionnaire" },
                  { value: "expert", label: "Expert" },
                ]}
              />
            </Field>
          )}
          {blocked && (
            <Alert variant="warning" className="sm:col-span-2">
              <Info />
              <AlertTitle>Nombre d&apos;experts atteint</AlertTitle>
              <AlertDescription>
                Votre contrat prévoit {maxExperts} expert{maxExperts > 1 ? "s" : ""}. Pour en ajouter un, contactez Nereids.
              </AlertDescription>
            </Alert>
          )}
          <Field>
            <FieldLabel htmlFor="m-fn">Prénom</FieldLabel>
            <Input id="m-fn" value={firstName} onChange={(e) => setFirstName(e.target.value)} aria-invalid={tried && !firstName.trim()} />
          </Field>
          <Field>
            <FieldLabel htmlFor="m-ln">Nom</FieldLabel>
            <Input id="m-ln" value={lastName} onChange={(e) => setLastName(e.target.value)} aria-invalid={tried && !lastName.trim()} />
          </Field>
          <Field>
            <FieldLabel htmlFor="m-em">E-mail</FieldLabel>
            <Input id="m-em" type="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={tried && !/^\S+@\S+\.\S+$/.test(email.trim())} />
          </Field>
          <Field>
            <FieldLabel htmlFor="m-ph">Téléphone</FieldLabel>
            <Input id="m-ph" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button onClick={submit} disabled={blocked}>
            {member ? "Enregistrer" : "Envoyer l'invitation"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
