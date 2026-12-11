"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { fullName, isDisabled, type User } from "@/lib/data"
import { formatDate } from "@/lib/format"
import { useStore } from "@/lib/store"

/**
 * Passer un compte « Inactif » ou le réactiver (admin Nereids, admin cabinet pour ses experts).
 * Un compte n'est jamais supprimé : ses dossiers et documents restent à son nom (point client 11/12).
 */
export function AccountActiveDialog({ user, onClose }: { user: User | null; onClose: () => void }) {
  const { accounts, updateAccount } = useStore()
  const disabled = !!user && isDisabled(user.id, accounts)

  function confirm() {
    if (!user) return
    const now = new Date().toISOString()
    updateAccount(user.id, (a) => ({ ...(a ?? { invitedAt: now, activatedAt: now }), disabledAt: disabled ? undefined : now }))
    toast.success(disabled ? "Compte réactivé" : "Compte passé en inactif", {
      description: disabled ? `${fullName(user)} peut de nouveau être assigné à des dossiers.` : "Ses dossiers restent à son nom.",
    })
    onClose()
  }

  return (
    <Dialog open={!!user} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm" overlayClassName="bg-black/60">
        <DialogHeader>
          <DialogTitle>{disabled ? `Réactiver ${fullName(user ?? undefined)} ?` : `Passer ${fullName(user ?? undefined)} en inactif ?`}</DialogTitle>
          <DialogDescription>
            {disabled
              ? "Il pourra de nouveau se connecter et être choisi dans un nouveau dossier."
              : "Il ne pourra plus se connecter ni être choisi dans un nouveau dossier. Ses dossiers, rapports et documents restent à son nom."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="sm:justify-center">
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button onClick={confirm}>{disabled ? "Réactiver" : "Passer en inactif"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Interrupteur Actif / Inactif d'un compte : chaque bascule passe par la confirmation (retour user 11/12) */
export function AccountActiveSwitch({ user }: { user: User }) {
  const { accounts } = useStore()
  const [confirming, setConfirming] = React.useState(false)
  const active = !isDisabled(user.id, accounts)
  const since = accounts[user.id]?.disabledAt
  return (
    <>
      <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium">
        <Switch checked={active} onCheckedChange={() => setConfirming(true)} aria-label={`Compte de ${fullName(user)} actif`} />
        {active ? "Actif" : "Inactif"}
        {!active && since && <span className="text-xs font-normal text-muted-foreground">depuis le {formatDate(since)}</span>}
      </label>
      <AccountActiveDialog user={confirming ? user : null} onClose={() => setConfirming(false)} />
    </>
  )
}
