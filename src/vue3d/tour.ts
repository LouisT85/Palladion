/*
 * ═══════════════════════════ LE TOUR DES OMBRES ═══════════════════════════
 *
 * Trois cartes d'ombre se refont chacune à son rythme : la proche toutes les cinq
 * images, la lointaine toutes les quatorze. Chacune se refaisait d'un trait, et deux
 * tombaient parfois ensemble : une image portait alors quatre cent mille triangles, sa
 * voisine vingt mille. Une moyenne basse n'y change rien, c'est l'image chargée qui
 * manque son tour.
 *
 * On peint donc une carte à la fois, dans une couche de rechange, un peu à chaque
 * image ; quand elle est finie, elle prend la place de l'ancienne. Et on s'y met avant
 * que l'ancienne ne couvre plus ce que l'on regarde.
 */

/** ce que l'on sait d'une carte au moment de choisir la suivante */
export interface Etat {
  /** depuis combien d'images elle fut commencée */
  age: number
  /** à quel âge on la refait */
  repos: number
  /** combien d'images elle prendra */
  duree: number
  /** dans combien d'images elle ne couvrira plus ce que l'on regarde */
  reste: number
}

/** la part des images que le tour peut occuper : le reste rattrape un imprévu */
const PLEIN = 0.95
/** une carte ne traîne pas davantage : ses arbres auraient bougé d'une tranche à l'autre de la peinture */
const TRANCHES_MAX = 5

/**
 * En combien d'images peindre chaque carte, pour que toutes tiennent leur rythme et que la plus
 * lourde des tranches soit la plus légère possible. `poids` : ce que coûte chacune, d'un trait.
 * `plein` : un peu plus d'un, et le rythme de toutes s'allonge d'autant ; du ciel, où rien ne presse, deux
 * tranches égales valent mieux qu'une carte entière toutes les trois images.
 */
export function doser(poids: readonly number[], repos: readonly number[], plein = PLEIN): number[] {
  const n = poids.length
  let mieux = poids.map(() => 1)
  let pire = Infinity
  const l = new Array<number>(n).fill(1)
  const essayer = (i: number, pris: number) => {
    if (pris > plein && l.some((v, k) => k < i && v > 1)) return
    if (i === n) {
      const lourd = Math.max(...poids.map((p, k) => p / l[k]))
      if (lourd < pire - 1e-9) {
        pire = lourd
        mieux = l.slice()
      }
      return
    }
    for (let v = 1; v <= Math.min(TRANCHES_MAX, repos[i]); v++) {
      l[i] = v
      essayer(i + 1, pris + v / repos[i])
    }
    l[i] = 1
  }
  essayer(0, 0)
  return mieux
}

/**
 * La carte à commencer maintenant, ou -1 s'il n'y a rien à faire. D'abord celle qui va manquer, si l'on
 * attend encore ; sinon la plus en retard sur son rythme. `toujours` : il y en a toujours une en cours.
 */
export function choisir(l: readonly (Etat | null)[], toujours = false): number {
  let mieux = -1
  let presse = 0
  l.forEach((e, i) => {
    if (!e) return
    const bouge = e.reste < e.duree + 2
    if (!bouge && !toujours && e.age < e.repos) return
    // ce qui va manquer passe devant tout le reste, et le plus tôt d'abord
    const p = bouge ? 1e3 / (1 + Math.max(0, e.reste)) + 1e3 : (e.age + 1) / e.repos
    if (p > presse) {
      presse = p
      mieux = i
    }
  })
  return mieux
}

/** coupe une liste de poids en `n` parts à peu près égales, sans changer l'ordre : la fin de chacune */
export function couper(poids: readonly number[], n: number): number[] {
  const total = poids.reduce((s, p) => s + p, 0)
  const fins: number[] = []
  let s = 0
  for (let i = 0; i < poids.length && fins.length < n - 1; i++) {
    s += poids[i]
    // la coupe tombe du côté du plus proche
    while (fins.length < n - 1 && s + (poids[i + 1] ?? 0) / 2 >= (total * (fins.length + 1)) / n) fins.push(i + 1)
  }
  while (fins.length < n) fins.push(poids.length)
  return fins
}
