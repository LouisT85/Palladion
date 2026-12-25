import type { BattleGeo, Fighter } from './types'

/*
 * ═══════════════════ LA CARTE N'EST PAS LE TERRAIN ═══════════════════
 *
 * Le moteur compte en unités de carte, et la carte est un dessin en perspective : le
 * nord y est écrasé. Les vues 3D, elles, rendent à l'ellipse de l'enceinte son cercle de
 * trente-trois mètres. Une même foulée de carte vaut donc deux fois plus de terrain vers
 * le nord que vers l'est, et bien plus dans une petite place que dans la cité :
 *
 *                   vers l'est        vers le nord
 *   la cité         0,100 m           0,169 m        par unité de carte
 *   une place       0,140 m           0,254 m
 *
 * MESURÉ avant correction (moteur et vue 3D menés ensemble, sans écran, cinq raids) :
 * un homme du moteur allait à 5,4 m/s de médiane et jusqu'à 21 m/s, quand la vue ne sait
 * pas courir à plus de 6,2. Le combattant que l'on voyait était à 3,8 m du combattant que
 * l'on calculait, 8,7 m une fois sur dix, et LA MOITIÉ des coups portés à un bâtiment
 * l'étaient par quelqu'un que l'œil voyait encore à plus d'un mètre et demi du mur.
 *
 * Tout ce qui se marche, se touche ou s'entoure se mesure donc ici en MÈTRES de terrain.
 * Les portées de tir, elles, restent en unités de carte : elles ont été réglées ainsi.
 */

/** rayon de l'enceinte sur le terrain ; le même que `R_MUR` de vue3d/terrain.ts, un test y veille */
export const RAYON_METRES = 33

/** mètres par unité de carte, vers l'est et vers le nord */
export const echelle = (geo: BattleGeo): [number, number] => [RAYON_METRES / geo.rx, RAYON_METRES / geo.ry]

export interface Point {
  x: number
  y: number
}

/** la distance qui sépare vraiment deux points de la carte */
export function metres(geo: BattleGeo, a: Point, b: Point): number {
  const dx = ((a.x - b.x) * RAYON_METRES) / geo.rx
  const dy = ((a.y - b.y) * RAYON_METRES) / geo.ry
  return Math.sqrt(dx * dx + dy * dy)
}

/** à combien de mètres du centre de l'enceinte */
export const auCentre = (geo: BattleGeo, p: Point): number => metres(geo, p, { x: geo.cx, y: geo.cy })

/*
 * ── CE QUE DES JAMBES SAVENT FAIRE ──
 *
 * Un cran sous ce que la vue sait montrer (`COURSE` 6,2 et `GALOP` 12 dans
 * vue3d/bataille.ts) : elle doit pouvoir rattraper un détour, et non courir après le
 * moteur. Les vitesses des fiches ne bougent pas, elles sont seulement bornées.
 */
export const COURSE_MAX = 5.6
export const GALOP_MAX = 11
/** qui fuit jette son bouclier : la vue lui accorde six dixièmes de plus */
export const FUITE_MAX = 6.2
/** entre les maisons, on ne court pas droit : le moteur ne les connaît pas, il compte le détour en allure */
export const RUELLES = 0.88
/** passé ce point, un blessé traîne la jambe */
export const ESTROPIE = 0.35
const BOITE = 0.8
/** à moins de cela de son but, on y est (m) */
const ARRIVE = 0.45

/** l'allure d'un homme, en mètres par seconde ; `mult` : posture, météo */
export function allureDe(geo: BattleGeo, f: Fighter, mult = 1): number {
  const max = f.type === 'char' ? GALOP_MAX : f.etat === 'fuite' ? FUITE_MAX : COURSE_MAX
  const v = Math.min((f.speed * RAYON_METRES * mult) / geo.rx, max)
  const dedans = auCentre(geo, f) < RAYON_METRES - 1
  return v * (dedans ? RUELLES : 1) * (f.etat !== 'fuite' && f.hp < f.maxHp * ESTROPIE ? BOITE : 1)
}

/** un pas vers (x, y) ; vrai quand on y est */
export function marcher(geo: BattleGeo, f: Fighter, x: number, y: number, dt: number, mult = 1): boolean {
  const d = metres(geo, f, { x, y })
  if (d < ARRIVE) return true
  const pas = Math.min(d, allureDe(geo, f, mult) * dt)
  f.x += ((x - f.x) * pas) / d
  f.y += ((y - f.y) * pas) / d
  return d - pas < ARRIVE
}

/*
 * ── PAR OÙ L'ON PASSE ──
 *
 * Le moteur menait ses hommes tout droit, au besoin à travers le rempart, pendant que la
 * vue leur faisait faire le tour par la brèche : ils arrivaient au grenier du nord dix
 * secondes avant leur image. Une enceinte debout ne se franchit que par ses ouvertures.
 */

/** de combien on se tient en deçà ou au-delà du mur pour s'engager dans une ouverture (m) */
const SEUIL = 2.6
/** la demi-épaisseur du rempart (m) */
const EPAIS = 0.8
/** un sixième de quart de tour : cosinus et sinus écrits, la norme ne garantit pas les calculés */
const [COS, SIN] = [0.9396926207859084, 0.3420201433256687]

/** le point à viser d'abord pour aller de `f` à `but` ; `ouvertures` vide : aucun mur ne gêne */
export function etape(geo: BattleGeo, f: Point, but: Point, ouvertures: readonly Point[]): Point {
  if (ouvertures.length === 0) return but
  const [kx, ky] = echelle(geo)
  const [ax, ay] = [(f.x - geo.cx) * kx, (f.y - geo.cy) * ky]
  const [bx, by] = [(but.x - geo.cx) * kx, (but.y - geo.cy) * ky]
  const ra = Math.sqrt(ax * ax + ay * ay)
  const rb = Math.sqrt(bx * bx + by * by)
  const R = RAYON_METRES
  // qui se tient SUR le mur est de la maison : il redescend par son escalier, sans chercher la porte
  const [da, db] = [ra < R + EPAIS, rb < R + EPAIS]
  if (da && db) return but
  const carte = (x: number, y: number): Point => ({ x: geo.cx + x / kx, y: geo.cy + y / ky })
  if (da !== db) {
    // l'ouverture qui rallonge le moins
    let [px, py] = [0, 0]
    let court = Infinity
    for (const o of ouvertures) {
      const [ox, oy] = [(o.x - geo.cx) * kx, (o.y - geo.cy) * ky]
      const d = Math.sqrt((ax - ox) ** 2 + (ay - oy) ** 2) + Math.sqrt((bx - ox) ** 2 + (by - oy) ** 2)
      if (d < court) [court, px, py] = [d, ox, oy]
    }
    // d'abord en face du trou, puis au travers
    const ici = (da ? R - SEUIL : R + SEUIL) / R
    const la = (da ? R + SEUIL : R - SEUIL) / R
    const devant = Math.sqrt((ax - px) ** 2 + (ay - py) ** 2) < SEUIL + 1.6
    return devant ? carte(px * la, py * la) : dehors(px * ici, py * ici)
  }
  return dehors(bx, by)

  /** dehors, on ne coupe pas par la ville : on en fait le tour */
  function dehors(x: number, y: number): Point {
    if (da) return carte(x, y)
    const [dx, dy] = [x - ax, y - ay]
    const l = dx * dx + dy * dy
    const t = l > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l)) : 0
    const pres = Math.sqrt((ax + dx * t) ** 2 + (ay + dy * t) ** 2)
    // au ras du mur on passerait pour quelqu'un du dedans, et l'on rebrousserait chemin sans fin
    const ras = R + EPAIS * 1.5
    if (pres > ras) return carte(x, y)
    if (ra < ras) return carte((ax * (R + 3)) / ra, (ay * (R + 3)) / ra)
    const s = ax * y - ay * x < 0 ? -SIN : SIN
    const r = (R + 3) / Math.max(1, ra)
    return carte((ax * COS - ay * s) * r, (ax * s + ay * COS) * r)
  }
}

/** ce qu'il reste à marcher, détour par l'ouverture compris : assez juste pour comparer deux buts */
export function trajet(geo: BattleGeo, f: Point, but: Point, ouvertures: readonly Point[]): number {
  const p = etape(geo, f, but, ouvertures)
  return p === but ? metres(geo, f, but) : metres(geo, f, p) + metres(geo, p, but)
}

/** le long du rempart, trois mètres font cela d'angle : cosinus et sinus écrits */
const [COSL, SINL] = [0.9950041652780258, 0.09983341664682815]

/** il allait en `p` : si le rempart l'en sépare, il longe le mur en s'éloignant de `v` */
export function duMemeCote(geo: BattleGeo, f: Point, p: Point, v: Point): Point {
  const R = RAYON_METRES
  const dedans = auCentre(geo, f) < R + EPAIS
  const r = auCentre(geo, p)
  if (dedans ? r < R - 2 : r > R + 2) return p
  const [kx, ky] = echelle(geo)
  const [ax, ay] = [(f.x - geo.cx) * kx, (f.y - geo.cy) * ky]
  const s = ax * (v.y - geo.cy) * ky - ay * (v.x - geo.cx) * kx > 0 ? -SINL : SINL
  const k = (dedans ? R - 2 : R + 2) / Math.max(1, auCentre(geo, f))
  return { x: geo.cx + ((ax * COSL - ay * s) * k) / kx, y: geo.cy + ((ax * s + ay * COSL) * k) / ky }
}
