"use client"

import { use } from "react"

import { ProtoBar } from "@/components/app-shell/proto-bar"
import { RoleProvider } from "@/components/app-shell/role-context"
import { SuiveurActivation } from "@/features/suiveur/suiveur-activation"

/** Parcours d'activation de l'intervenant suiveur, ouvert depuis le lien de l'e-mail d'invitation (hors espace connecté) */
export default function SuiveurActivationPage({ params }: PageProps<"/activation/suiveur/[id]">) {
  const { id } = use(params)

  return (
    <RoleProvider roleId="suiveur">
      <SuiveurActivation userId={decodeURIComponent(id)} />
      <ProtoBar />
    </RoleProvider>
  )
}
