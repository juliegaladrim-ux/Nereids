"use client"

import Link from "next/link"
import { LogOut, UserRound } from "lucide-react"

import {
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { useReplayActivation } from "@/features/client/use-replay-activation"
import { fullName } from "@/lib/data"
import { useRole } from "./role-context"

/** Menu du compte (nom, e-mail, Mon compte, déconnexion) : commun à la barre latérale et à la barre du haut */
export function AccountMenuContent(props: Pick<React.ComponentProps<typeof DropdownMenuContent>, "side" | "align">) {
  const { role, user, href } = useRole()
  const replayActivation = useReplayActivation()

  return (
    <DropdownMenuContent className="w-56" {...props}>
      <DropdownMenuGroup>
        <DropdownMenuLabel>
          <div className="font-medium text-foreground">{fullName(user)}</div>
          <div className="text-xs font-normal">{user.email}</div>
        </DropdownMenuLabel>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuItem render={<Link href={href("compte")} />}>
        <UserRound />
        Mon compte
      </DropdownMenuItem>
      {/* Client : la déconnexion simule sa première connexion, arrivé depuis le lien de l'e-mail */}
      {role.id === "client" ? (
        <DropdownMenuItem onClick={() => replayActivation("password")}>
          <LogOut />
          Se déconnecter
        </DropdownMenuItem>
      ) : (
        <DropdownMenuItem render={<Link href="/" />}>
          <LogOut />
          Se déconnecter
        </DropdownMenuItem>
      )}
    </DropdownMenuContent>
  )
}
