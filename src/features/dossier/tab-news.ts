"use client"

import * as React from "react"

import { allExpertises, type Dossier, type TimelineEvent } from "@/lib/data"

/** Onglets suivis : la pastille rouge s'allume quand leur contenu a changé depuis la dernière ouverture */
export type NewsTab = "suivi" | "general" | "vehicule" | "expertise"

/** Empreinte du contenu de chaque onglet : si elle change, il s'est passé quelque chose dans l'onglet */
function signatures(d: Dossier, userId: string, canSeeEvent: (e: TimelineEvent, d?: Dossier) => boolean): Record<NewsTab, string> {
  const lastOther = [...d.timeline]
    .filter((e) => canSeeEvent(e, d) && e.kind !== "consultation" && e.author !== userId)
    .sort((a, b) => b.at.localeCompare(a.at))[0]
  return {
    suivi: lastOther?.id ?? "",
    general: JSON.stringify([
      d.client, d.type, d.typeMission, d.objetMission, d.sinistreType, d.litigeType, d.litigeAutre, d.objetsPanne, d.panneAutre,
      d.declaration, d.description, d.souhait, d.immobilisation, d.lese, d.proprietaire, d.tarif, d.region,
    ]),
    vehicule: JSON.stringify(d.vehicule),
    expertise: expertiseContent(d),
  }
}

/**
 * Ce que l'onglet Expertise montre au client : rien tant qu'aucune expertise n'est programmée
 * (« Expertise non programmée »), puis les rendez-vous, convocations, PV et rapports.
 */
function expertiseContent(d: Dossier): string {
  const planned = allExpertises(d).filter((e) => e.date)
  if (!planned.length) return ""
  const docs = d.documents.filter((x) => x.category === "pv" || x.category === "pre_rapport" || x.category === "rapport").map((x) => x.id)
  return JSON.stringify([planned.map((e) => [e.date, e.lieu, e.realisee, e.convoques.length]), docs])
}

const key = (userId: string, dossierId: string) => `nereids-onglets-vus:${userId}:${dossierId}`

// Ce qui a été vu est gardé dans le navigateur ; les composants abonnés se mettent à jour à chaque écriture
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
function write(k: string, value: string) {
  localStorage.setItem(k, value)
  listeners.forEach((l) => l())
}

/**
 * Pastilles « nouveau » des onglets de la fiche dossier (même principe que l'onglet Documents).
 * Proto : ce qui a été vu est gardé dans le navigateur. À la première visite, tout est considéré comme vu.
 */
export function useTabNews(d: Dossier | undefined, userId: string, canSeeEvent: (e: TimelineEvent, d?: Dossier) => boolean, activeTab: string, enabled: boolean) {
  const current = d && enabled ? signatures(d, userId, canSeeEvent) : null
  const k = d ? key(userId, d.id) : ""
  const stored = React.useSyncExternalStore(
    subscribe,
    () => (k ? localStorage.getItem(k) : null),
    () => null,
  )
  const seen: Partial<Record<NewsTab, string>> | null = stored ? JSON.parse(stored) : null
  const currentKey = current ? JSON.stringify(current) : ""

  // Première visite : tout est vu ; ensuite, l'onglet ouvert est vu (y compris quand il change sous les yeux)
  React.useEffect(() => {
    if (!k || !currentKey) return
    const cur = JSON.parse(currentKey) as Record<NewsTab, string>
    const prev = localStorage.getItem(k)
    if (!prev) return write(k, currentKey)
    if (!(activeTab in cur)) return
    const seenNow = JSON.parse(prev) as Partial<Record<NewsTab, string>>
    const tab = activeTab as NewsTab
    if (seenNow[tab] !== cur[tab]) write(k, JSON.stringify({ ...seenNow, [tab]: cur[tab] }))
  }, [k, activeTab, currentKey])

  // Pastille seulement s'il y a du contenu nouveau : un onglet resté vide n'en a pas
  return (tab: NewsTab) => !!current && !!seen && tab !== activeTab && seen[tab] !== undefined && !!current[tab] && seen[tab] !== current[tab]
}
