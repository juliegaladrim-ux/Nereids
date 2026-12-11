"use client"

import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { PasswordStep } from "@/features/client/activation-flow"
import { visibleDossiers } from "@/lib/access"
import { getUser, isClosedStatus, type User } from "@/lib/data"
import { useStore } from "@/lib/store"

/**
 * Activation du compte intervenant suiveur (avocat, protection juridique), ouverte depuis le lien de l'e-mail d'invitation.
 * Un seul écran : création du mot de passe, puis accès direct aux dossiers suivis.
 */
export function SuiveurActivation({ userId }: { userId: string }) {
  const user = getUser(userId)
  if (!user || user.role !== "suiveur") return <p className="p-8 text-muted-foreground">Invitation introuvable.</p>
  return <Flow key={user.id} user={user} />
}

function Flow({ user }: { user: User }) {
  const { dossiers, updateAccount, addEvent } = useStore()
  const router = useRouter()
  const followed = visibleDossiers(dossiers, "suiveur", user.id).filter((d) => !isClosedStatus(d.status))

  function activate() {
    const now = new Date().toISOString()
    updateAccount(user.id, (a) => ({ invitedAt: a?.invitedAt ?? now, ...a, activatedAt: now }))
    // Nereids voit dans le suivi de chaque dossier que l'intervenant a rejoint la plateforme
    for (const d of followed) {
      addEvent(d.id, {
        kind: "system",
        author: user.id,
        title: "Compte intervenant activé",
        body: `${user.firstName} ${user.lastName} (${user.structure}) peut suivre le dossier.`,
      })
    }
    toast.success(`Bienvenue, ${user.firstName}`, { description: `${followed.length} dossier${followed.length > 1 ? "s" : ""} à suivre.` })
    router.push("/suiveur/dossiers")
  }

  return <PasswordStep account={user} onDone={activate} />
}
