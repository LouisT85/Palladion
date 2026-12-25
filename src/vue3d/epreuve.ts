import { COTE } from './carreaux'

/*
 * ═══════════════════════════ L'ÉPREUVE DES OMBRES ═══════════════════════════
 *
 * Décembre 2026, sur un Galaxy S25 Ultra : derrière le chef immobile, toute l'ombre des murs disparaissait un dixième de
 * seconde sur trois. Les cartes d'ombre sont les couches d'une même texture, et le pilote des puces Adreno se trompe quand
 * on lui demande de recopier un bout d'image VERS une couche : `blitFramebuffer` écrit toujours dans la première, quelle que
 * soit celle qu'on a branchée (bugs Mozilla 1505508 et 1528820). Chaque carreau rendu aux murs effaçait donc la couche 0,
 * et l'ombre manquait chaque fois que venait son tour.
 *
 * Plus rien ne se recopie ainsi : un carreau se peint, comme le reste. Mais on n'a pas ce téléphone sous la main. Derrière
 * le rideau, on rejoue donc en petit tout ce que l'on demande aux cartes, sur les vraies textures, un geste par image, et
 * l'on relit : si quoi que ce soit s'est perdu, les cartes se peindront d'un trait, sans rien garder d'une image à l'autre.
 */

export type Ombres = 'saines' | 'prudentes'
export interface Verdict {
  ombres: Ombres
  /** où tombe un carreau que l'on demande au pilote de recopier vers la couche 1 ; on ne s'en sert plus, c'est pour le savoir */
  recopie: 'juste' | 'couche 0' | 'perdue'
}

/** ce que l'on demande aux cartes d'ombre : le moteur le fait faire à la carte graphique, les essais à des tableaux */
export interface Banc {
  /** combien de cartes se relaient, sans la réserve */
  readonly cartes: number
  effacer(k: number): void
  /** peint ces carreaux d'une carte à cette profondeur ; le plus proche l'emporte */
  peindre(k: number, l: Uint8Array, z: number): void
  /** met de côté ces carreaux d'une carte, puis les remet */
  garder(k: number, l: Uint8Array): void
  remettre(k: number, l: Uint8Array): void
  /** un carreau de la réserve vers une carte, par la recopie du pilote */
  recopier(k: number, carreau: number): void
  /** demande ce qu'il y a au milieu de chaque carreau, une carte après l'autre ; la réponse vient plus tard, `null` d'ici là */
  relever(): void
  lire(): ArrayLike<number> | null
}

/** les cartes telles qu'elles devraient être */
export class Papier implements Banc {
  protected l: Float32Array[]
  protected reserve = new Float32Array(COTE * COTE).fill(1)
  constructor(readonly cartes: number) {
    this.l = Array.from({ length: cartes }, () => new Float32Array(COTE * COTE).fill(1))
  }
  effacer(k: number): void {
    this.l[k].fill(1)
  }
  peindre(k: number, l: Uint8Array, z: number): void {
    const c = this.l[k]
    l.forEach((v, i) => v && (c[i] = Math.min(c[i], z)))
  }
  garder(k: number, l: Uint8Array): void {
    l.forEach((v, i) => v && (this.reserve[i] = this.l[k][i]))
  }
  remettre(k: number, l: Uint8Array): void {
    l.forEach((v, i) => v && (this.l[k][i] = this.reserve[i]))
  }
  recopier(k: number, carreau: number): void {
    this.l[k][carreau] = this.reserve[carreau]
  }
  relever(): void {}
  lire(): ArrayLike<number> | null {
    return Float32Array.from(this.l.flatMap((c) => [...c]))
  }
}

/** on relit sur huit bits, et deux profondeurs voisines de l'épreuve sont à sept pas l'une de l'autre */
const ECART = 2.5 / 255
/** une carte d'un tour passé, plus proche que tout : si l'effacement manque, c'est elle qu'on lira */
const VIEUX = 0.05
const PASSANT = 0.12
const TRANCHES = 3

/** les carreaux dont le rang, dans une ronde de quatre, est celui-ci */
const semer = (r: number, pas = 4): Uint8Array => Uint8Array.from({ length: COTE * COTE }, (_, i) => +(((i % COTE) + Math.floor(i / COTE) * 3) % pas === r))

/**
 * Un geste par tour, et un tour par image. Chaque carte s'efface à son tour, se peint par tranches pendant que d'autres
 * s'effacent et se finissent, puis reçoit deux fois des passants que l'on efface en remettant ce qu'ils cachaient.
 */
export function* eprouver(banc: Banc): Generator<void, Verdict> {
  const n = banc.cartes
  const papier = new Papier(n)
  const tous = (f: (b: Banc) => void) => [banc, papier].forEach(f)
  const plein = new Uint8Array(COTE * COTE).fill(1)
  // deux foules qui se chevauchent : la seconde marche en partie là où était la première
  const foules = [plein.map((_, i) => +(i % COTE < 9 && i % 5 < 3)), plein.map((_, i) => +(i % COTE > 5 && i % 7 < 3))]
  const deux = foules[0].map((v, i) => v | foules[1][i])

  for (let k = 0; k < n; k++) tous((b) => (b.effacer(k), b.peindre(k, plein, VIEUX)))
  yield
  for (let tour = 0; tour < n + TRANCHES + 1; tour++) {
    // la plus avancée d'abord ; elles se disputent la réserve, comme la carte neuve à celle d'avant : seul compte que le papier dise pareil
    for (let k = 0; k < n; k++) {
      const pas = tour - k
      if (pas < 0 || pas > TRANCHES + 1) continue
      tous((b) => {
        if (!pas) b.effacer(k)
        if (pas < TRANCHES) b.peindre(k, semer(pas), 0.2 + 0.12 * pas + 0.03 * k)
        if (pas === TRANCHES - 1) {
          b.garder(k, deux)
          b.peindre(k, foules[0], PASSANT)
        } else if (pas === TRANCHES) {
          b.remettre(k, foules[0])
          b.peindre(k, foules[1], PASSANT)
        } else if (pas > TRANCHES) b.remettre(k, foules[1])
      })
    }
    yield
  }
  const relire = function* (): Generator<void, ArrayLike<number>> {
    banc.relever()
    for (;;) {
      yield
      const lu = banc.lire()
      if (lu) return lu
    }
  }
  const lu = yield* relire()
  const du = papier.lire()!
  let ombres: Ombres = 'saines'
  for (let i = 0; i < du.length; i++) if (!(Math.abs(du[i] - lu[i]) < ECART)) ombres = 'prudentes'

  // un carreau que la réserve garde à coup sûr, et deux cartes vierges où voir s'il tombe
  const c = foules[0].findIndex((v, i) => v > 0 && semer(0)[i] > 0)
  for (const k of [0, 1]) banc.effacer(k)
  banc.recopier(1, c)
  const ou = yield* relire()
  return { ombres, recopie: ou[COTE * COTE + c] < 0.9 ? 'juste' : ou[c] < 0.9 ? 'couche 0' : 'perdue' }
}
