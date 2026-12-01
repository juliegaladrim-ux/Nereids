"use client"

import * as React from "react"
import { toast } from "sonner"

import { useRole } from "@/components/app-shell/role-context"
import { DictableTextarea } from "@/components/dictable-textarea"
import { SimpleSelect } from "@/components/simple-select"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { DOC_CATEGORIES, docLabel, type AttenteDoc, type DocCategory, type Dossier } from "@/lib/data"
import { useStore } from "@/lib/store"

/** Même liste que « Ajouter un document » : alphabétique, « Autre » en dernier, sans le rapport de la compagnie */
const CATEGORY_OPTIONS = (Object.keys(DOC_CATEGORIES) as DocCategory[])
  .filter((c) => c !== "rapport_compagnie")
  .sort((a, b) => (a === "autre" ? 1 : b === "autre" ? -1 : DOC_CATEGORIES[a].localeCompare(DOC_CATEGORIES[b], "fr")))
  .map((value) => ({ value, label: DOC_CATEGORIES[value] }))

/**
 * Case « En attente de document » (bandeau des étapes) : elle affiche un tag à côté du statut, sans changer d'étape.
 * Cocher demande quel document est attendu ; le tag se retire à son arrivée (`receiveDocs`) ou en décochant la case.
 */
export function AttenteDocToggle({ dossier: d }: { dossier: Dossier }) {
  const { user } = useRole()
  const { updateDossier, addEvent } = useStore()
  const [open, setOpen] = React.useState(false)

  function remove() {
    const a = d.attenteDoc
    if (!a) return
    updateDossier(d.id, (x) => ({ ...x, attenteDoc: undefined }))
    addEvent(d.id, { kind: "system", author: user.id, title: `Plus en attente — ${docLabel(a)}`, body: "Retiré à la main.", internal: true })
    toast.success("Le dossier n'est plus en attente de document")
  }

  function save(a: AttenteDoc) {
    updateDossier(d.id, (x) => ({ ...x, attenteDoc: a }))
    addEvent(d.id, { kind: "system", author: user.id, title: `En attente de document — ${docLabel(a)}`, body: a.commentaire, internal: true })
    toast.success("Dossier en attente de document", { description: `${docLabel(a)} : le tag se retirera à l'arrivée du document.` })
    setOpen(false)
  }

  return (
    <>
      <label className="flex cursor-pointer items-center gap-2 font-medium">
        <Checkbox className="bg-card" checked={!!d.attenteDoc} onCheckedChange={(c) => (c ? setOpen(true) : remove())} />
        En attente de document
      </label>
      {open && <AttenteDocDialog userId={user.id} onClose={() => setOpen(false)} onSave={save} />}
    </>
  )
}

function AttenteDocDialog({ userId, onClose, onSave }: { userId: string; onClose: () => void; onSave: (a: AttenteDoc) => void }) {
  const [category, setCategory] = React.useState<string | null>(null)
  const [libelle, setLibelle] = React.useState("")
  const [commentaire, setCommentaire] = React.useState("")
  const autre = category === "autre"
  const valid = !!category && (!autre || !!libelle.trim())

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>En attente de document</DialogTitle>
          <DialogDescription>Le tag se retire dès que ce document est ajouté au dossier, ou en décochant la case.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <Field>
            <FieldLabel htmlFor="att-doc">Document attendu *</FieldLabel>
            <SimpleSelect id="att-doc" placeholder="Choisir un document" value={category} onChange={setCategory} options={CATEGORY_OPTIONS} />
          </Field>
          {autre && (
            <Field>
              <FieldLabel htmlFor="att-libelle">Intitulé du document *</FieldLabel>
              <Input id="att-libelle" placeholder="Ex. Attestation de l'employeur" value={libelle} onChange={(e) => setLibelle(e.target.value)} />
              <p className="text-xs text-muted-foreground">Le tag se retire tout seul si le document est ajouté avec le même intitulé.</p>
            </Field>
          )}
          <DictableTextarea id="att-com" label="Commentaire (facultatif)" rows={3} placeholder="Visible dans le suivi, en interne" value={commentaire} onValueChange={setCommentaire} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button
            disabled={!valid}
            onClick={() =>
              onSave({
                category: category as DocCategory,
                libelle: autre ? libelle.trim() : undefined,
                commentaire: commentaire.trim() || undefined,
                at: new Date().toISOString(),
                by: userId,
              })
            }
          >
            Valider
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
