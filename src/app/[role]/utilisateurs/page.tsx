"use client"

import { redirect } from "next/navigation"

import { useRole } from "@/components/app-shell/role-context"

/** Utilisateurs et Annuaire fusionnés (point client 11/12) : les comptes se gèrent dans l'Annuaire */
export default function UsersPage() {
  const { role } = useRole()
  redirect(`/${role.id}/annuaire`)
}
