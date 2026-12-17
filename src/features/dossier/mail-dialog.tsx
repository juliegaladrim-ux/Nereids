"use client"

import * as React from "react"
import { Paperclip, X } from "lucide-react"
import { toast } from "sonner"

import { useRole } from "@/components/app-shell/role-context"
import { DictableTextarea } from "@/components/dictable-textarea"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { docLabel, docVisibleTo, fullName, getUser, personneName, type Dossier } from "@/lib/data"
import { useStore } from "@/lib/store"
import { cn } from "@/lib/utils"

/**
 * « Envoyer un e-mail » (point client 14/12) : admin et gestionnaire écrivent à un intervenant du dossier
 * ou à une adresse libre (compagnie d'assurance, avocat sans compte…), avec des documents du dossier en pièces jointes.
 * Proto : envoi simulé, tracé dans le suivi. L'adresse d'expédition (celle du cabinet) est un sujet de développement.
 */

type Contact = { email: string; label: string }

function dossierContacts(d: Dossier): Contact[] {
  const out: Contact[] = []
  if (d.client.email) out.push({ email: d.client.email, label: `${personneName(d.client)} · mandant` })
  const add = (id: string | undefined, role: string) => {
    const u = getUser(id)
    if (u?.email) out.push({ email: u.email, label: `${fullName(u)} · ${role}` })
  }
  add(d.intervenants.expert, "expert")
  add(d.intervenants.reparateur, "réparateur")
  d.intervenants.suiveurs.forEach((id) => add(id, "intervenant suiveur"))
  add(d.intervenants.gestionnaire, "gestionnaire")
  if (d.compagnie?.email) out.push({ email: d.compagnie.email, label: `${d.compagnie.nom} · compagnie` })
  if (d.cabinetVise?.email) out.push({ email: d.cabinetVise.email, label: `${d.cabinetVise.nom} · cabinet visé` })
  return out.filter((c, i) => out.findIndex((x) => x.email === c.email) === i)
}

const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim())

export function MailDialog({ dossier: d, open, onOpenChange }: { dossier: Dossier; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { user, role } = useRole()
  const { addEvent } = useStore()
  const contacts = dossierContacts(d)
  const docs = d.documents.filter((doc) => docVisibleTo(doc, role.id, d, user.id))
  const [to, setTo] = React.useState<string[]>([])
  const [other, setOther] = React.useState("")
  const [subject, setSubject] = React.useState("")
  const [body, setBody] = React.useState("")
  const [attached, setAttached] = React.useState<string[]>([])

  React.useEffect(() => {
    if (!open) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- formulaire vierge à chaque ouverture
    setTo([])
    setOther("")
    setAttached([])
    setSubject(`Dossier ${d.ref} — ${d.vehicule.immat}`)
    setBody(`Bonjour,\n\n\n\nBien cordialement,\n${user.firstName} ${user.lastName} — ${user.structure ?? "Nereids"}`)
  }, [open, d.ref, d.vehicule.immat, user])

  const toggle = (xs: string[], x: string) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x])
  function addOther() {
    const e = other.trim()
    if (!isEmail(e)) return
    setTo((xs) => (xs.includes(e) ? xs : [...xs, e]))
    setOther("")
  }
  const valid = to.length > 0 && !!subject.trim() && !!body.trim()
  const labelOf = (email: string) => contacts.find((c) => c.email === email)?.label.split(" · ")[0] ?? email

  function send() {
    if (!valid) return
    addEvent(d.id, {
      kind: "message",
      author: user.id,
      title: `E-mail envoyé — ${to.map(labelOf).join(", ")}`,
      body: `E-mail à ${to.map(labelOf).join(", ")} · Objet : ${subject.trim()}`,
      docIds: attached.length ? attached : undefined,
      internal: true,
    })
    toast.success("E-mail envoyé", { description: `${to.length} destinataire${to.length > 1 ? "s" : ""}${attached.length ? ` · ${attached.length} pièce${attached.length > 1 ? "s" : ""} jointe${attached.length > 1 ? "s" : ""}` : ""} · tracé dans le suivi.` })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Envoyer un e-mail</DialogTitle>
          <DialogDescription>Envoyé depuis l&apos;adresse de votre structure et tracé dans le suivi du dossier.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <Field>
            <FieldLabel>Destinataires *</FieldLabel>
            <div className="flex flex-wrap gap-1.5">
              {contacts.map((c) => (
                <button
                  key={c.email}
                  type="button"
                  aria-pressed={to.includes(c.email)}
                  onClick={() => setTo((xs) => toggle(xs, c.email))}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-xs transition-colors",
                    to.includes(c.email) ? "border-foreground bg-foreground text-background" : "bg-card hover:bg-muted",
                  )}
                >
                  {c.label}
                </button>
              ))}
              {to
                .filter((e) => !contacts.some((c) => c.email === e))
                .map((e) => (
                  <span key={e} className="inline-flex items-center gap-1 rounded-full border border-foreground bg-foreground py-1 pr-1 pl-2.5 text-xs text-background">
                    {e}
                    <button type="button" aria-label={`Retirer ${e}`} onClick={() => setTo((xs) => xs.filter((x) => x !== e))} className="rounded-full p-0.5 hover:bg-background/20">
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
            </div>
            <div className="mt-1 flex gap-2">
              <Input
                type="email"
                aria-label="Autre adresse e-mail"
                placeholder="Autre adresse (compagnie, avocat…)"
                value={other}
                onChange={(e) => setOther(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    addOther()
                  }
                }}
              />
              <Button variant="outline" onClick={addOther} disabled={!isEmail(other)}>
                Ajouter
              </Button>
            </div>
          </Field>
          <Field>
            <FieldLabel htmlFor="mail-objet">Objet *</FieldLabel>
            <Input id="mail-objet" value={subject} onChange={(e) => setSubject(e.target.value)} />
          </Field>
          <DictableTextarea id="mail-message" label="Message *" rows={7} value={body} onValueChange={setBody} />
          {docs.length > 0 && (
            <Field>
              <FieldLabel className="flex items-center gap-1.5">
                <Paperclip className="size-3.5" /> Pièces jointes
              </FieldLabel>
              <div className="flex max-h-44 flex-col overflow-y-auto rounded-lg border">
                {docs.map((doc) => (
                  <label key={doc.id} className="flex cursor-pointer items-center gap-2.5 border-b px-3 py-2 text-sm last:border-b-0 hover:bg-muted/50">
                    <Checkbox checked={attached.includes(doc.id)} onCheckedChange={() => setAttached((xs) => toggle(xs, doc.id))} />
                    <span className="min-w-0 flex-1 truncate">{doc.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{docLabel(doc)}</span>
                  </label>
                ))}
              </div>
            </Field>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button onClick={send} disabled={!valid}>
            Envoyer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
