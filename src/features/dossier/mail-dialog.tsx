"use client"

import * as React from "react"
import { Bold, FileText, Italic, List, ListOrdered, Paperclip, Plus, Underline, X } from "lucide-react"
import { toast } from "sonner"

import { useRole } from "@/components/app-shell/role-context"
import { DictationButton } from "@/components/dictation-button"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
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

const escapeHtml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

const TOOLS = [
  { cmd: "bold", label: "Gras", icon: Bold },
  { cmd: "italic", label: "Italique", icon: Italic },
  { cmd: "underline", label: "Souligné", icon: Underline },
  { cmd: "insertUnorderedList", label: "Liste à puces", icon: List },
  { cmd: "insertOrderedList", label: "Liste numérotée", icon: ListOrdered },
] as const

/** Message mis en forme : barre d'outils (gras, italique, souligné, listes) au-dessus de la zone de saisie */
function RichMessage({ initial, onTextChange }: { initial: string; onTextChange: (text: string) => void }) {
  const ref = React.useRef<HTMLDivElement>(null)
  const [active, setActive] = React.useState<string[]>([])

  React.useEffect(() => {
    if (ref.current) ref.current.innerHTML = initial
    onTextChange(ref.current?.innerText ?? "")
  }, [initial, onTextChange])

  React.useEffect(() => {
    const update = () => {
      if (!ref.current?.contains(document.getSelection()?.anchorNode ?? null)) return
      setActive(TOOLS.filter((t) => document.queryCommandState(t.cmd)).map((t) => t.cmd))
    }
    document.addEventListener("selectionchange", update)
    return () => document.removeEventListener("selectionchange", update)
  }, [])

  function run(cmd: string) {
    ref.current?.focus()
    document.execCommand(cmd)
    setActive(TOOLS.filter((t) => document.queryCommandState(t.cmd)).map((t) => t.cmd))
    onTextChange(ref.current?.innerText ?? "")
  }

  function dictate(text: string) {
    const el = ref.current
    if (!el || !text.trim()) return
    el.insertAdjacentHTML("beforeend", ` ${escapeHtml(text.trim())}`)
    onTextChange(el.innerText)
  }

  return (
    <Field>
      <div className="flex items-start justify-between gap-3">
        <FieldLabel id="mail-message-label">Message *</FieldLabel>
        <DictationButton onText={dictate} />
      </div>
      <div className="overflow-hidden rounded-lg border border-input focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
        <div className="flex items-center gap-0.5 border-b bg-muted/40 px-1.5 py-1">
          {TOOLS.map((t, i) => (
            <React.Fragment key={t.cmd}>
              {i === 3 && <span className="mx-1 h-4 w-px bg-border" aria-hidden />}
              <button
                type="button"
                title={t.label}
                aria-label={t.label}
                aria-pressed={active.includes(t.cmd)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => run(t.cmd)}
                className={cn(
                  "flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground",
                  active.includes(t.cmd) && "bg-background text-foreground shadow-xs",
                )}
              >
                <t.icon className="size-4" />
              </button>
            </React.Fragment>
          ))}
        </div>
        <div
          ref={ref}
          role="textbox"
          aria-multiline
          aria-labelledby="mail-message-label"
          contentEditable
          suppressContentEditableWarning
          onInput={(e) => onTextChange(e.currentTarget.innerText)}
          className="max-h-64 min-h-40 overflow-y-auto px-3 py-2 text-sm outline-none [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5"
        />
      </div>
    </Field>
  )
}

export function MailDialog({ dossier: d, open, onOpenChange }: { dossier: Dossier; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { user, role } = useRole()
  const { addEvent } = useStore()
  const contacts = dossierContacts(d)
  const docs = d.documents.filter((doc) => docVisibleTo(doc, role.id, d, user.id))
  const [to, setTo] = React.useState<string[]>([])
  const [other, setOther] = React.useState("")
  const [subject, setSubject] = React.useState("")
  const [body, setBody] = React.useState("")
  const [initialBody, setInitialBody] = React.useState("")
  const [attached, setAttached] = React.useState<string[]>([])

  React.useEffect(() => {
    if (!open) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- formulaire vierge à chaque ouverture
    setTo([])
    setOther("")
    setAttached([])
    setSubject(`Dossier ${d.ref} — ${d.vehicule.immat}`)
    setInitialBody(`Bonjour,<br><br><br><br>Bien cordialement,<br>${escapeHtml(`${user.firstName} ${user.lastName} — ${user.structure ?? "Nereids"}`)}`)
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
            <FieldLabel htmlFor="mail-to">Destinataires *</FieldLabel>
            <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg border border-input px-2 py-1.5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
              {to.map((e) => {
                const known = contacts.some((c) => c.email === e)
                return (
                  <span key={e} className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-muted py-0.5 pr-1 pl-2.5 text-xs">
                    {known && <span className="font-medium">{labelOf(e)}</span>}
                    <span className={cn("truncate", known && "text-muted-foreground")}>{e}</span>
                    <button type="button" aria-label={`Retirer ${e}`} onClick={() => setTo((xs) => xs.filter((x) => x !== e))} className="rounded-full p-0.5 text-muted-foreground hover:bg-background hover:text-foreground">
                      <X className="size-3" />
                    </button>
                  </span>
                )
              })}
              <input
                id="mail-to"
                type="email"
                placeholder={to.length ? "" : "Saisir une adresse (compagnie, avocat…)"}
                value={other}
                onChange={(e) => setOther(e.target.value)}
                onBlur={addOther}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === "," || e.key === " ") {
                    e.preventDefault()
                    addOther()
                  } else if (e.key === "Backspace" && !other && to.length) {
                    setTo((xs) => xs.slice(0, -1))
                  }
                }}
                className="h-6 min-w-40 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground"
              />
            </div>
            <div className="mt-1 flex flex-wrap gap-1.5">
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
            </div>
          </Field>
          <Field>
            <FieldLabel htmlFor="mail-objet">Objet *</FieldLabel>
            <Input id="mail-objet" value={subject} onChange={(e) => setSubject(e.target.value)} />
          </Field>
          <RichMessage initial={initialBody} onTextChange={setBody} />
          {docs.length > 0 && (
            <Field>
              <FieldLabel className="flex items-center gap-1.5">
                <Paperclip className="size-3.5" /> Pièces jointes
              </FieldLabel>
              <div className="flex flex-wrap items-center gap-1.5">
                {attached.map((id) => {
                  const doc = docs.find((x) => x.id === id)
                  if (!doc) return null
                  return (
                    <span key={id} title={docLabel(doc)} className="inline-flex max-w-64 items-center gap-1.5 rounded-md border bg-card py-1 pr-1 pl-2 text-xs">
                      <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate">{doc.name}</span>
                      <button type="button" aria-label={`Retirer ${doc.name}`} onClick={() => setAttached((xs) => xs.filter((x) => x !== id))} className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground">
                        <X className="size-3" />
                      </button>
                    </span>
                  )
                })}
                <Popover>
                  <PopoverTrigger render={<Button variant="outline" size="sm" />}>
                    <Plus /> Ajouter
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-80 gap-0 p-1">
                    <div className="flex max-h-64 flex-col overflow-y-auto">
                      {docs.map((doc) => (
                        <label key={doc.id} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
                          <Checkbox checked={attached.includes(doc.id)} onCheckedChange={() => setAttached((xs) => toggle(xs, doc.id))} />
                          <span className="min-w-0 flex-1 truncate">{doc.name}</span>
                          <span className="shrink-0 text-xs text-muted-foreground">{docLabel(doc)}</span>
                        </label>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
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
