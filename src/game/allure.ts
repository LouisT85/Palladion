/*
 * L'APPARENCE DU CHEF. Purement un visage et des étoffes : aucun choix ne donne
 * d'avantage, pour que personne n'ait à renoncer à sa tête pour gagner.
 */
export const SILHOUETTES = { tunique: 'Tunique courte', drape: 'Longue robe drapée', armure: 'Cuirasse' } as const
export const COIFFURES = { court: 'Courts', boucles: 'Boucles', long: 'Longs', chignon: 'Chignon', rase: 'Rasés' } as const
export const BARBES = { aucune: 'Aucune', courte: 'Courte', longue: 'Longue' } as const
export const PARURES = { aucune: 'Aucune', bandeau: 'Bandeau', laurier: 'Laurier d’or', casque: 'Casque à cimier' } as const
export const CARRURES = { fine: 'Fine', moyenne: 'Moyenne', forte: 'Forte' } as const
export const PEAUX = ['#f0cfae', '#e0b088', '#c99568', '#a8744a', '#7d5233', '#573722']
export const POILS = ['#1e1712', '#4a2f1f', '#7d5030', '#b07a3c', '#d8b36a', '#9c3f22', '#d6d0c4']
export const ETOFFES = ['#f0e6d0', '#8e2f28', '#2f5f8f', '#5b3a6e', '#4f6b3a', '#c08a32', '#2c3540', '#b86a4a']

export interface Allure {
  silhouette: keyof typeof SILHOUETTES
  carrure: keyof typeof CARRURES
  coiffure: keyof typeof COIFFURES
  barbe: keyof typeof BARBES
  parure: keyof typeof PARURES
  peau: string
  poil: string
  tunique: string
  /** null : sans cape */
  cape: string | null
}
export const ALLURE_DEFAUT: Allure = { silhouette: 'tunique', carrure: 'moyenne', coiffure: 'court', barbe: 'courte', parure: 'bandeau', peau: PEAUX[2], poil: POILS[1], tunique: ETOFFES[0], cape: ETOFFES[1] }

/** une sauvegarde reprise à la main ne doit pas pouvoir casser le dessin */
export function assainirAllure(a: Partial<Allure> | undefined | null): Allure {
  const d = ALLURE_DEFAUT
  const cle = <K extends string>(t: Record<K, string>, v: unknown, sinon: K): K => (typeof v === 'string' && Object.hasOwn(t, v) ? (v as K) : sinon)
  const teinte = (v: unknown, sinon: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : sinon)
  return {
    silhouette: cle(SILHOUETTES, a?.silhouette, d.silhouette),
    carrure: cle(CARRURES, a?.carrure, d.carrure),
    coiffure: cle(COIFFURES, a?.coiffure, d.coiffure),
    barbe: cle(BARBES, a?.barbe, d.barbe),
    parure: cle(PARURES, a?.parure, d.parure),
    peau: teinte(a?.peau, d.peau),
    poil: teinte(a?.poil, d.poil),
    tunique: teinte(a?.tunique, d.tunique),
    cape: a?.cape === null ? null : teinte(a?.cape, d.cape!),
  }
}
export function allureAuHasard(R: () => number = Math.random): Allure {
  const un = <T>(l: readonly T[]) => l[Math.floor(R() * l.length)]
  const c = <K extends string>(t: Record<K, string>) => un(Object.keys(t) as K[])
  return { silhouette: c(SILHOUETTES), carrure: c(CARRURES), coiffure: c(COIFFURES), barbe: c(BARBES), parure: c(PARURES), peau: un(PEAUX), poil: un(POILS), tunique: un(ETOFFES), cape: R() < 0.2 ? null : un(ETOFFES) }
}
