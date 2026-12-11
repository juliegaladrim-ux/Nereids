"use client"

import * as React from "react"
import { toast } from "sonner"

import { useRole } from "@/components/app-shell/role-context"
import { DictableTextarea } from "@/components/dictable-textarea"
import { MultiSelect } from "@/components/multi-select"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { DOC_CATEGORIES, attenteList, docLabel, type AttenteDoc, type DocCategory, type Dossier } from "@/lib/data"
import { useStore } from "@/lib/store"

/** Même liste que « Ajouter un document » : alphabétique, « Autre » en dernier, sans le rapport de la compagnie */
const CATEGORY_OPTIONS = (Object.keys(DOC_CATEGORIES) as DocCategory[])
  .filter((c) => c !== "rapport_compagnie")
  .sort((a, b) => (a === "autre" ? 1 : b === "autre" ? -1 : DOC_CATEGORIES[a].localeCompare(DOC_CATEGORIES[b], "fr")))
  .map((value) => ({ value, label: DOC_CATEGORIES[value] }))

/**
 * Case « En attente de document » (bandeau des étapes) : elle affiche un tag à côté du statut, sans changer d'étape.
 * Cocher demande quels documents sont attendus (plusieurs possibles, point client 11/12) ; chacun se retire à son arrivée
 * (`receiveDocs`), et décocher la case les retire tous. « Modifier » change la liste.
 */
export function AttenteDocToggle({ dossier: d }: { dossier: Dossier }) {
  const { user } = useRole()
  const { updateDossier, addEvent } = useStore()
  const [open, setOpen] = React.useState(false)
  const list = attenteList(d)

  function remove() {
    if (!list.length) return
    updateDossier(d.id, (x) => ({ ...x, attenteDoc: undefined, attenteDocs: undefined }))
    addEvent(d.id, { kind: "system", author: user.id, title: `Plus en attente — ${list.map(docLabel).join(", ")}`, body: "Retiré à la main.", internal: true })
    toast.success("Le dossier n'est plus en attente de document")
  }

  function save(next: AttenteDoc[], commentaire?: string) {
    const added = next.filter((a) => !list.some((b) => sameDoc(a, b)))
    updateDossier(d.id, (x) => ({ ...x, attenteDoc: undefined, attenteDocs: next }))
    addEvent(d.id, {
      kind: "system",
      author: user.id,
      title: `En attente de document — ${(added.length ? added : next).map(docLabel).join(", ")}`,
      body: commentaire,
      internal: true,
    })
    toast.success(next.length > 1 ? `Dossier en attente de ${next.length} documents` : "Dossier en attente de document", {
      description: "Chaque document se retire du tag à son arrivée.",
    })
    setOpen(false)
  }

  return (
    <>
      <span className="flex items-center gap-2">
        <label className="flex cursor-pointer items-center gap-2 font-medium">
          <Checkbox className="bg-card" checked={list.length > 0} onCheckedChange={(c) => (c ? setOpen(true) : remove())} />
          En attente de document
        </label>
        {list.length > 0 && (
          <button type="button" className="text-sm text-brand-ink underline-offset-2 hover:underline" onClick={() => setOpen(true)}>
            Modifier
          </button>
        )}
      </span>
      {open && <AttenteDocDialog userId={user.id} initial={list} onClose={() => setOpen(false)} onSave={save} />}
    </>
  )
}

const sameDoc = (a: { category: DocCategory; libelle?: string }, b: { category: DocCategory; libelle?: string }) =>
  a.category === b.category && (a.category !== "autre" || (a.libelle ?? "").trim().toLowerCase() === (b.libelle ?? "").trim().toLowerCase())

const LABEL_TO_CATEGORY = new Map<string, DocCategory>(CATEGORY_OPTIONS.map((o) => [o.label, o.value]))

function AttenteDocDialog({
  userId,
  initial,
  onClose,
  onSave,
}: {
  userId: string
  initial: AttenteDoc[]
  onClose: () => void
  onSave: (list: AttenteDoc[], commentaire?: string) => void
}) {
  // Les choix sont les libellés de la liste (MultiSelect travaille sur des textes)
  const [labels, setLabels] = React.useState<string[]>(() => [...new Set(initial.map((a) => DOC_CATEGORIES[a.category]))])
  const [libelle, setLibelle] = React.useState(initial.find((a) => a.category === "autre")?.libelle ?? "")
  const [commentaire, setCommentaire] = React.useState("")
  const categories = labels.map((l) => LABEL_TO_CATEGORY.get(l)).filter((c): c is DocCategory => !!c)
  const autre = categories.includes("autre")
  const valid = categories.length > 0 && (!autre || !!libelle.trim())

  function submit() {
    const now = new Date().toISOString()
    const com = commentaire.trim() || undefined
    const list = categories.map((category): AttenteDoc => {
      const item = { category, libelle: category === "autre" ? libelle.trim() : undefined }
      // Un document déjà attendu garde sa date de début d'attente
      const prev = initial.find((a) => sameDoc(a, item))
      return prev ? { ...prev, libelle: item.libelle } : { ...item, commentaire: com, at: now, by: userId }
    })
    onSave(list, com)
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>En attente de document</DialogTitle>
          <DialogDescription>Chaque document se retire du tag dès qu&apos;il est ajouté au dossier. Décocher la case les retire tous.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <Field>
            <FieldLabel htmlFor="att-doc">Documents attendus *</FieldLabel>
            <MultiSelect
              id="att-doc"
              options={CATEGORY_OPTIONS.map((o) => o.label)}
              value={labels}
              onChange={setLabels}
              emptyLabel="Choisir un ou plusieurs documents"
              filterPlaceholder="Rechercher un document…"
              countLabel={(n) => `${n} document${n > 1 ? "s" : ""} attendu${n > 1 ? "s" : ""}`}
            />
          </Field>
          {autre && (
            <Field>
              <FieldLabel htmlFor="att-libelle">Intitulé du document « Autre » *</FieldLabel>
              <Input id="att-libelle" placeholder="Ex. Attestation de l'employeur" value={libelle} onChange={(e) => setLibelle(e.target.value)} />
              <p className="text-xs text-muted-foreground">Il se retire tout seul si le document est ajouté avec le même intitulé.</p>
            </Field>
          )}
          <DictableTextarea id="att-com" label="Commentaire (facultatif)" rows={3} placeholder="Visible dans le suivi, en interne" value={commentaire} onValueChange={setCommentaire} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button disabled={!valid} onClick={submit}>
            Valider
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
