import type { Abonnement } from "./annuaire"
import { DOC_CATEGORIES, docVisibleTo, expertisePhase, getUser, type DocCategory, type DocumentItem, type Dossier, type TimelineEvent } from "./data"
import { userProfile, type RoleId } from "./roles"

/** Règles de visibilité par rôle (CDC §12) */
export function visibleDossiers(all: Dossier[], role: RoleId, userId: string): Dossier[] {
  switch (role) {
    case "admin":
      return all
    case "admin_cabinet": {
      // Les dossiers dont l'expert appartient à son cabinet
      const cabinet = getUser(userId)?.structure
      return all.filter((d) => !!cabinet && getUser(d.intervenants.expert)?.structure === cabinet)
    }
    case "gestionnaire":
      return all.filter((d) => d.intervenants.gestionnaire === userId)
    case "expert":
      // Le dossier n'apparaît à l'expert qu'une fois la lettre de mission signée (il est alors notifié pour sa pré-étude)
      // Un dossier créé par l'expert lui-même lui est toujours visible (pas de lettre de mission à attendre)
      return all.filter((d) => d.createdBy === userId || (d.intervenants.expert === userId && !["mission", "signature"].includes(expertisePhase(d) ?? "")))
    case "reparateur":
      return all.filter((d) => d.intervenants.reparateur === userId)
    case "suiveur":
      return all.filter((d) => d.intervenants.suiveurs.includes(userId))
    case "client":
      return all.filter((d) => d.client.userId === userId)
  }
}

export function matchesSearch(d: Dossier, q: string, names: (id?: string) => string): boolean {
  const s = q.trim().toLowerCase()
  if (!s) return true
  const hay = [
    d.ref,
    d.refs.sinistre,
    d.vehicule.immat,
    d.vehicule.immat.replace(/-/g, ""),
    `${d.client.firstName} ${d.client.lastName}`,
    d.client.societe,
    d.compagnie?.nom,
    names(d.intervenants.expert),
    names(d.intervenants.gestionnaire),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
  return hay.includes(s)
}

/** Pièces qu'un client ou un suiveur peut déposer (pas de PV / rapport d'expert ni de facture proforma) */
const CLIENT_DOC_CATEGORIES: DocCategory[] = [
  "constat",
  "carte_grise",
  "photos",
  "devis",
  "facture",
  "facture_achat",
  "entretien",
  "controle_technique",
  "recherche_marche",
  "rapport_compagnie",
  "courrier",
  "mail",
  "autre",
]

/** Pièces que dépose le réparateur (CDC v1 §12.4) */
const REPARATEUR_DOC_CATEGORIES: DocCategory[] = ["devis", "facture_proforma", "facture", "photos"]

export type DossierRights = {
  /** Pilotage : relance, infos internes (M/D/R, échéances), modification des blocs, expertise, références… */
  pilot: boolean
  /** Statut et archivage : réservés à Nereids (CDC v1 §1-2) */
  changeStatus: boolean
  /** Clôturer le dossier (motif, date) : Nereids et gestionnaires Help You (point client 22/10) */
  close: boolean
  /** Assigner les intervenants, ouvrir les comptes intervenants : Nereids et gestionnaires Help You (point client 22/10) */
  assign: boolean
  /** Blocs d'infos modifiables (client : ses coordonnées uniquement) */
  canEdit: (section: string) => boolean
  docCategories: DocCategory[]
  /** Renommer / supprimer un document */
  canManageDoc: (doc: DocumentItem) => boolean
  /** Éléments du suivi visibles (le client ne voit pas les échanges entre intervenants) */
  /** `d` : le dossier de l'événement, pour filtrer les documents qu'il cite (réparateur) */
  canSeeEvent: (e: TimelineEvent, d?: Dossier) => boolean
  /** Choix libre des destinataires d'un message (sinon : message envoyé au gestionnaire du dossier) */
  pickRecipients: boolean
  /** Destinataires proposés quand le choix est limité (absent = tous) */
  recipients?: RoleId[]
  /** Peut renseigner sa propre référence sur le dossier (réf. PJ, réf. cabinet) */
  ownRef: boolean
  /** Gestionnaire Help You sur un cabinet « Téléphonie seule » : consultation + traçage des appels dans le suivi */
  telephonieSeule?: boolean
}

/**
 * Droits sur la fiche dossier, par rôle. `abonnement` : abonnement du cabinet du dossier, qui restreint
 * le gestionnaire Help You (point client 26/10).
 */
/**
 * Suivi du réparateur : un événement de document n'apparaît que s'il cite une pièce qu'il peut voir
 * (spec « Espace réparateur » : les noms des pièces interdites ne doivent pas fuiter), ou s'il en est l'auteur
 */
function reparateurSeesDocEvent(e: TimelineEvent, d: Dossier, userId: string): boolean {
  if (e.author === userId) return true
  const docs = e.docIds?.length ? d.documents.filter((doc) => e.docIds!.includes(doc.id)) : d.documents.filter((doc) => !!e.body && e.body.includes(doc.name))
  return docs.some((doc) => docVisibleTo(doc, "reparateur", d, userId))
}

export function dossierRights(role: RoleId, userId: string, abonnement?: Abonnement): DossierRights {
  if (role === "client") {
    return {
      pilot: false,
      // Ses coordonnées et son véhicule : dans l'outil actuel de Nereids, c'est le client qui remplit les données de la carte grise (retour user 17/12)
      canEdit: (s) => s === "client" || s === "vehicule",
      docCategories: CLIENT_DOC_CATEGORIES,
      canManageDoc: (doc) => doc.addedBy === userId,
      canSeeEvent: (e) =>
        e.kind !== "consultation" &&
        !e.internal &&
        ((e.kind !== "message" && e.kind !== "relance") ||
          e.author === userId ||
          !!e.recipients?.some((r) => r === "client" || r === "all")),
      // Gestionnaire, client, expert et réparateur se parlent tous (retour user 17/12) ;
      // le réparateur seulement si le client a accepté ses messages (`Dossier.accordReparateur`)
      pickRecipients: true,
      recipients: ["admin", "gestionnaire", "expert", "reparateur"],
      ownRef: false,
      changeStatus: false,
      close: false,
      assign: false,
    }
  }
  // Intervenant suiveur (avocat, protection juridique) : consultation, messages et pièces, aucun pilotage
  if (role === "suiveur") {
    return {
      pilot: false,
      canEdit: () => false,
      docCategories: CLIENT_DOC_CATEGORIES,
      canManageDoc: (doc) => doc.addedBy === userId,
      canSeeEvent: (e) =>
        e.kind !== "consultation" &&
        !e.internal &&
        ((e.kind !== "message" && e.kind !== "relance") ||
          e.author === userId ||
          !!e.recipients?.some((r) => r === "suiveur" || r === "all")),
      // Messages au gestionnaire du dossier uniquement (point client 11/12)
      pickRecipients: false,
      ownRef: true,
      changeStatus: false,
      close: false,
      assign: false,
    }
  }
  // Réparateur : ses dossiers uniquement, dépôt devis / facture proforma / facture / photos, échanges dans le suivi,
  // téléchargement des documents (CDC v1 §1, §12.4) — aucun pilotage, statut ni modification des infos
  if (role === "reparateur") {
    return {
      pilot: false,
      canEdit: () => false,
      docCategories: REPARATEUR_DOC_CATEGORIES,
      canManageDoc: (doc) => doc.addedBy === userId,
      canSeeEvent: (e, d) =>
        e.kind !== "consultation" &&
        !e.internal &&
        (e.kind !== "document" || !d || reparateurSeesDocEvent(e, d, userId)) &&
        ((e.kind !== "message" && e.kind !== "relance") ||
          e.author === userId ||
          !!e.recipients?.some((r) => r === "reparateur" || r === "all")),
      // Doc client « Espace réparateur » (point client 14/12) : Nereids, le gestionnaire, l'expert,
      // et le client seulement s'il a donné son accord (`Dossier.accordReparateur`)
      pickRecipients: true,
      recipients: ["admin", "gestionnaire", "expert", "client"],
      ownRef: false,
      changeStatus: false,
      close: false,
      assign: false,
    }
  }
  // Expert : ses dossiers (pré-étude, formulaire de mission, expertise, PV et rapports) — consulte tout,
  // dépose ses pièces, échange dans le suivi ; ni statut, ni assignation, ni clôture (fiche ouverte le 29/10)
  if (role === "expert") {
    return {
      pilot: true,
      canEdit: (s) => s === "expertise",
      docCategories: Object.keys(DOC_CATEGORIES) as DocCategory[],
      canManageDoc: (doc) => doc.addedBy === userId,
      canSeeEvent: (e) => e.kind !== "consultation",
      // L'expert écrit directement à tous les intervenants (point client 14/12 : sinon tout passe par le gestionnaire)
      pickRecipients: true,
      ownRef: false,
      changeStatus: false,
      close: false,
      assign: false,
    }
  }
  // Gestionnaire Help You : même base que l'admin sur ses dossiers (CDC v1 §1, §12.2) —
  // modifie, dépose, relance, échange, assigne les intervenants et clôture (point client 22/10) ;
  // le changement de statut et l'archivage restent à Nereids
  // Cabinet abonné à la téléphonie seule : le gestionnaire Help You consulte le dossier et trace ses appels
  // par un message dans le suivi, sans rien modifier (le gestionnaire Nereids n'est pas concerné)
  if (role === "gestionnaire" && abonnement === "telephonie" && userProfile(getUser(userId) ?? {}) !== "gestionnaire_nereids") {
    return {
      pilot: false,
      canEdit: () => false,
      docCategories: [],
      canManageDoc: () => false,
      canSeeEvent: (e) => e.kind !== "consultation",
      pickRecipients: true,
      ownRef: false,
      changeStatus: false,
      close: false,
      assign: false,
      telephonieSeule: true,
    }
  }
  if (role === "gestionnaire" || role === "admin_cabinet") {
    return {
      pilot: true,
      canEdit: () => true,
      docCategories: Object.keys(DOC_CATEGORIES) as DocCategory[],
      canManageDoc: () => true,
      canSeeEvent: (e) => e.kind !== "consultation",
      pickRecipients: true,
      ownRef: false,
      changeStatus: false,
      close: true,
      assign: true,
    }
  }
  return {
    pilot: true,
    canEdit: () => true,
    docCategories: Object.keys(DOC_CATEGORIES) as DocCategory[],
    canManageDoc: () => true,
    // Les consultations du dossier ne sont visibles que par Nereids
    canSeeEvent: (e) => e.kind !== "consultation" || role === "admin",
    pickRecipients: true,
    ownRef: false,
    changeStatus: true,
    close: true,
    assign: true,
  }
}
