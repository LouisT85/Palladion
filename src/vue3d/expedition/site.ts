import { alea } from '../../components/map/alea'
import { GEO_EXPEDITION } from '../../game/combat'
import type { VillageCible } from '../../game/expeditions'
import { foret, lointain } from '../horizon'
import { MAT, Maillage } from '../maillage'
import { borne, bruit, fbm, lisse, mix, norm } from '../maths'
import type { Saison3D, Semis } from '../plantes'
import { SEUIL_PORTE } from '../rues'
import { DOUVE, PONT, R_MUR, SOL_PX, SOL_U, surPont, Y_EAU } from '../terrain'
import type { Plan } from './voie'

/*
 * ═══════════════════════════ LE PAYS DES AUTRES ═══════════════════════════
 *
 * Quatre sites : la plaine, la colline, la grève et l'île. Comme pour la cité,
 * l'ellipse de la carte redevient un cercle : même rayon de mur, même porte à
 * l'est, si bien que remparts, mêlée et marche à pied servent ici tels quels.
 */
export type Terrain = VillageCible['terrain']
const G = GEO_EXPEDITION
export function versMonde(x: number, y: number): [number, number] {
  return [((x - G.cx) * R_MUR) / G.rx, ((y - G.cy) * R_MUR) / G.ry]
}

/** par où vient la colonne : du camp à la porte, puis à la place */
export const CHEMIN: [number, number][] = [[112, 26], [92, 18], [74, 12], [61, 8], [50, 2.5], [40, 0], [30, 0], [16, 0.4], [6, 2]]
export function versChemin(x: number, z: number): number {
  let d = 1e9
  for (let i = 0; i < CHEMIN.length - 1; i++) {
    const [ax, az] = CHEMIN[i]
    const bx = CHEMIN[i + 1][0] - ax
    const bz = CHEMIN[i + 1][1] - az
    const t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz)))
    d = Math.min(d, Math.hypot(x - ax - bx * t, z - az - bz * t))
  }
  return d
}

/** cote où le sable remplace la terre : la mer, ou bien plus bas si l'on est en montagne */
export const plageDe = (t: Terrain): number => (t === 'colline' ? -60 : 0)

/** distance signée au rivage : négative sur terre */
export function auLarge(t: Terrain, x: number, z: number): number {
  if (t === 'cote') {
    // une anse au sud, fermée à l'ouest par un cap
    const cap = 34 * Math.exp(-((x + 74) ** 2) / 700)
    return z - 53 - cap + Math.sin(x * 0.06 + 0.8) * 3.5 - (bruit(x * 0.09 + 11, 3) - 0.5) * 6 + Math.max(0, Math.abs(x) - 90) * 0.12
  }
  if (t === 'ile') {
    const a = Math.atan2(z, x)
    // la grève où l'on débarque s'avance à l'est ; ailleurs, la côte est découpée
    const est = Math.exp(-(((a - 0.22) / 0.42) ** 2))
    const bord = 58 + est * 25 + (bruit(Math.cos(a) * 2.3 + 9, Math.sin(a) * 2.3 + 4) - 0.5) * 17 * (1 - est * 0.8) + (bruit(Math.cos(a) * 7 + 3, Math.sin(a) * 7) - 0.5) * 6
    const large = Math.hypot(x, z) - bord
    // au loin, la terre ferme à l'est et une île sœur au nord-ouest
    const ferme = 330 - x + Math.sin(z * 0.013) * 34 + (bruit(z * 0.03, 8) - 0.5) * 40
    const soeur = Math.hypot(x + 250, (z + 290) * 0.7) - 74 - (bruit(x * 0.03, z * 0.03) - 0.5) * 40
    return Math.min(large, ferme, soeur)
  }
  return -200
}

function crete(x: number, z: number): number {
  let cr = 0
  let a = 0.55
  let px = x * 0.0088 + 3.3
  let pz = z * 0.0088
  for (let i = 0; i < 5; i++) {
    const n = 1 - Math.abs(bruit(px, pz) * 2 - 1)
    cr += n * n * a
    a *= 0.47
    px = px * 2.05 + 7
    pz = pz * 2.05 + 3
  }
  return cr
}

/**
 * L'horizon de chez nous, vu d'ailleurs : la même Ida, les mêmes contreforts, tournés
 * pour qu'on les ait devant soi en montant à la porte. L'angle dit de quel côté se
 * lève la chaîne ; il est choisi pour que la mer de lointains.ts tombe sur la nôtre.
 */
const IDA: Record<Terrain, number> = { plaine: -2.7, colline: -2.15, cote: -2.3, ile: 0.1 }
/** la chaîne vue de plus ou moins près : du comptoir, au bord de l'eau, elle n'est qu'une ligne */
const HAUT: Record<Terrain, number> = { plaine: 1, colline: 1.12, cote: 0.62, ile: 0.9 }
const tourner = (t: Terrain): ((x: number, z: number) => [number, number]) => {
  const d = -Math.PI / 2 - IDA[t]
  const [c, s] = [Math.cos(d), Math.sin(d)]
  return (x, z) => [x * c - z * s, x * s + z * c]
}
const TOURS = Object.fromEntries((Object.keys(IDA) as Terrain[]).map((t) => [t, tourner(t)])) as Record<Terrain, ReturnType<typeof tourner>>
const auFond = (t: Terrain, x: number, z: number, r: number): number => lointain(...TOURS[t](x, z), r) * HAUT[t]

/** le sol tel qu'il est creusé, fond de fossé compris ; plat sous la place */
export function lit(t: Terrain, x: number, z: number, douve = false): number {
  const r = Math.hypot(x, z)
  let h = 0
  if (r > 40) {
    const route = lisse(3, 15, versChemin(x, z))
    const bosse = Math.log(1 + Math.exp((fbm(x * 0.028 + 21, z * 0.028 + 8, 4) - 0.44) * 12))
    const grain = (fbm(x * 0.11 + 4, z * 0.11 + 7, 2) - 0.35) * 0.9
    const hors = lisse(40, 74, r)
    if (t === 'colline') {
      // la place tient l'éperon : la pente est douce du côté du chemin, raide ailleurs
      const a = Math.atan2(z, x)
      const doux = Math.exp(-(((a - 0.16) / 0.5) ** 2))
      const pied = mix(82, 128, doux) + (bruit(Math.cos(a) * 3 + 5, Math.sin(a) * 3) - 0.5) * 22 * (1 - doux)
      h = -mix(24, 13, doux) * lisse(mix(41, 68, doux), pied, r) + hors * (bosse * 0.7 + grain * 1.6) * (0.25 + 0.75 * route)
      // des bancs de roche affleurent dans la pente
      const banc = bruit(x * 0.06 + 2, z * 0.06) * (1 - doux)
      h += lisse(0.55, 0.8, banc) * 3.4 * lisse(44, 56, r) * route
      if (r > 100) h += auFond(t, x, z, r)
    } else {
      h = Math.max(-0.05, hors * (bosse * 1.4 - 0.35 + grain) * (0.12 + 0.88 * route))
      if (r > 90 && t !== 'ile') h += auFond(t, x, z, r)
      if (t === 'ile') {
        const m = auLarge(t, x, z)
        // des falaises à l'ouest et au nord, coiffées de garrigue
        const a = Math.atan2(z, x)
        const abrupt = lisse(0.75, 1.5, Math.abs(Math.atan2(Math.sin(a - 0.25), Math.cos(a - 0.25))))
        h += r < 130 ? abrupt * lisse(42, 56, r) * (2.6 + 4.6 * bruit(x * 0.05 + 1, z * 0.05 + 6)) * lisse(1, -5, m) : (x > 230 ? auFond(t, x, z, r) + 3 : crete(x, z) * 52) * lisse(6, -60, m)
        const fond = -5.5 - Math.min(9, Math.max(0, m) * 0.05)
        h = mix(mix(h * lisse(2, -26, m), h, abrupt), fond, mix(lisse(-6, 15, m), lisse(-1.2, 5, m), abrupt * (r < 130 ? 1 : 0)))
      }
      if (t === 'cote') {
        const m = auLarge(t, x, z)
        const cap = lisse(-52, -66, x) * lisse(20, 42, z)
        h += cap * (3 + 5 * bruit(x * 0.05, z * 0.05 + 3)) * lisse(1, -7, m)
        h = mix(mix(h * lisse(2, -26, m), h, cap), -5.5 - Math.min(9, Math.max(0, m) * 0.05), mix(lisse(-6, 15, m), lisse(-1.2, 5, m), cap))
      }
    }
  }
  if (douve && r > DOUVE[0] - 0.8 && r < DOUVE[1] + 0.8) h -= lisse(DOUVE[0] - 0.4, DOUVE[0] + 0.5, r) * lisse(DOUVE[1] + 0.4, DOUVE[1] - 0.5, r) * 1.9
  return h
}
/** là où l'on pose le pied */
export const hauteur = (t: Terrain, x: number, z: number, douve = false): number => (douve && surPont(x, z) ? PONT.y : lit(t, x, z, douve))

const ANG = 384
/** au-delà, le sol n'est plus qu'un paysage : il dit au shader ses crêtes, ses bois et ses neiges, comme lointains.ts */
const PAYS = 92
/** `plan` : la voirie, dont le lit se creuse d'un pouce ; le pied, lui, se pose sur le dessus des pierres */
export function maillerTerrain(t: Terrain, douve: boolean, plan?: Plan): Maillage {
  const m = new Maillage(1)
  const R: number[] = [0.01, 1.5, 3]
  for (let r = 3.5; r < 33.6; r += 0.5) R.push(r)
  for (let r = 34; r < 40.2; r += douve ? 0.28 : 0.6) R.push(r)
  for (let r = 41; r < 88; r += 0.9) R.push(r)
  // les coteaux et la face de la chaîne méritent un maillage serré, le fond s'en passe
  for (let r = 88; r < 900; r += r < 245 ? 2 + (r - 88) * 0.013 : r < 430 ? 4.4 : r < 600 ? 10 : 26) R.push(r)
  const N = ANG + 1
  const [C, S] = [Math.cos, Math.sin].map((f) => Array.from({ length: N }, (_, i) => f((i / ANG) * Math.PI * 2)))
  const de = R.findIndex((r) => r >= 41)
  // passé le fossé, chaque sommet lit ses voisins au lieu de redemander quatre fois le relief
  const H = new Float32Array(R.length * N)
  for (let j = de; j < R.length; j++) for (let i = 0; i < N; i++) H[j * N + i] = i === ANG ? H[j * N] : lit(t, C[i] * R[j], S[i] * R[j], douve)
  const h = (j: number, i: number) => H[borne(j, de, R.length - 1) * N + ((i % ANG) + ANG) % ANG]
  /** jusqu'où monte l'horizon dans cette direction : matin et soir, la montagne met ses ravines à l'ombre */
  const horizon = (x: number, y: number, z: number, dx: number, dz: number): number => {
    let q = 0
    for (let d = 11; d < 150; d *= 2.3) {
      const [px, pz] = [x + dx * d, z + dz * d]
      const r = Math.hypot(px, pz)
      if (r < PAYS || r > 640) continue
      let [a, b] = [de, R.length - 1]
      while (b - a > 1) R[(a + b) >> 1] <= r ? (a = (a + b) >> 1) : (b = (a + b) >> 1)
      q = Math.max(q, (h(a, Math.round((Math.atan2(pz, px) / (Math.PI * 2)) * ANG)) - y) / d)
    }
    return q
  }
  const haut = t === 'colline' ? 20 : 0
  for (const [j, r] of R.entries())
    for (let i = 0; i <= ANG; i++) {
      const [x, z] = [C[i] * r, S[i] * r]
      const creux = plan && r < 88 && !(douve && surPont(x, z, 0.4)) ? 0.07 * plan.lit(x, z) : 0
      if (j > de) {
        const y = h(j, i)
        const j1 = Math.min(R.length - 1, j + 1)
        const [pr, pt] = [(h(j1, i) - h(j - 1, i)) / (R[j1] - R[j - 1]), (h(j, i + 1) - h(j, i - 1)) / ((2 * r * Math.PI * 2) / ANG)]
        const n = norm([-(pr * C[i] - pt * S[i]), 1, -(pr * S[i] + pt * C[i])])
        if (r <= PAYS) {
          m.sommet([x, y - creux, z], n, [255, 255, 255], x, z, MAT.SOL)
          continue
        }
        const v = (a: number, b: number) => (h(j + a, i) + h(j - a, i) + h(j, i + b) + h(j, i - b)) / 4
        const cr = borne(0.5 + (y - v(2, 3)) * 0.11 + (y - v(5, 7)) * 0.03, 0, 1)
        const pente = Math.hypot(pr, pt)
        const f = r < 560 && y + haut > 1.5 ? foret(...TOURS[t](x, z), y + haut, pente) * lisse(PAYS, PAYS + 16, r) : 0
        const nv = y + haut < 26 ? 0 : lisse(54, 96, y + haut * 0.6 + (cr - 0.5) * -34 - Math.max(0, pente - 0.7) * 30 - n[2] * 9 + (bruit(x * 0.031, z * 0.031) - 0.5) * 22)
        const e = y > 9 && r > 160 && r < 560 ? [horizon(x, y, z, 0.94, 0.34), horizon(x, y, z, -0.99, 0.14)] : [0, 0]
        m.sommet([x, y, z], n, [cr * 255, f * 255, nv * 255], e[0], e[1], MAT.SOL, borne((r - PAYS) / 16, 0, 1) * 255)
        continue
      }
      const plat = r < 33.7
      const d = 0.35 + r * 0.004
      const n = plat ? ([0, 1, 0] as [number, number, number]) : norm([lit(t, x - d, z, douve) - lit(t, x + d, z, douve), 2 * d, lit(t, x, z - d, douve) - lit(t, x, z + d, douve)])
      m.sommet([x, (plat ? 0 : lit(t, x, z, douve)) - creux, z], n, [255, 255, 255], x, z, MAT.SOL)
    }
  for (let j = 0; j < R.length - 1; j++)
    for (let i = 0; i < ANG; i++) {
      const k = j * N + i
      // au loin, la diagonale suit la pente la plus douce : une arête reste une arête
      if (R[j] > PAYS && Math.abs(h(j, i) - h(j + 1, i + 1)) > Math.abs(h(j, i + 1) - h(j + 1, i))) m.idx.push(k, k + 1, k + N, k + 1, k + N + 1, k + N)
      else m.idx.push(k, k + 1, k + N + 1, k, k + N + 1, k + N)
    }
  return m
}

/** la nappe de mer, quatrième composante : la profondeur ; rien si l'on est dans les terres */
export function maillerMer(t: Terrain): [Float32Array, Uint32Array] | null {
  if (t !== 'cote' && t !== 'ile') return null
  const v: number[] = []
  const id: number[] = []
  const N = 300
  const R: number[] = []
  // jusqu'à toucher le ciel, un peu plus loin que la terre
  for (let r = 42, p = 0.8; r < 1150; r += p, p *= 1.03) R.push(r)
  for (const r of R)
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      v.push(x, Y_EAU, z, auLarge(t, x, z) < -9 ? -1 : Y_EAU - lit(t, x, z))
    }
  for (let j = 0; j < R.length - 1; j++)
    for (let i = 0; i < N; i++) {
      const k = j * (N + 1) + i
      const q = [k, k + 1, k + N + 2, k + N + 1]
      if (q.every((s) => v[s * 4 + 3] < -0.6)) continue
      id.push(q[0], q[1], q[2], q[0], q[2], q[3])
    }
  return [new Float32Array(v), new Uint32Array(id)]
}

/** ce que le sol doit savoir des bâtisses : où l'on piétine, où l'on dalle */
export interface Emprise {
  x: number
  z: number
  r: number
}
export interface Champ {
  x: number
  z: number
  w: number
  d: number
  a: number
}
/** un champ de blé au bord du chemin, là où la terre est bonne */
export const CHAMPS: Record<Terrain, Champ[]> = {
  plaine: [{ x: 56, z: -21, w: 17, d: 11, a: 0.18 }, { x: 50, z: 33, w: 13, d: 12, a: -0.3 }],
  colline: [],
  cote: [{ x: 57, z: -24, w: 14, d: 10, a: 0.1 }],
  ile: [],
}

export interface PlanSol {
  px: Uint8Array
  herbe: (x: number, z: number) => boolean
}
/** le lit de pose des vraies pierres, que FS_SOL reconnaît à sa valeur : voir terrain.ts */
const LIT = '#333333'
/** même code que la cité : r terre battue, g dallage, b ornières, a labours ; un calque par image */
export function* dessinerSol(t: Terrain, mur: number, plan: Plan, lieux: readonly Emprise[]): Generator<void, PlanSol> {
  const V = plan.voie
  const calque = (f: (g: CanvasRenderingContext2D) => void): Uint8ClampedArray => {
    const c = document.createElement('canvas')
    c.width = c.height = SOL_PX
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.fillStyle = '#000'
    g.fillRect(0, 0, SOL_PX, SOL_PX)
    const k = SOL_PX / SOL_U
    g.setTransform(k, 0, 0, k, SOL_PX / 2, SOL_PX / 2)
    g.lineCap = g.lineJoin = 'round'
    g.fillStyle = g.strokeStyle = '#fff'
    f(g)
    return g.getImageData(0, 0, SOL_PX, SOL_PX).data
  }
  // un flou repasse sur toute la toile à chaque trait de pinceau : on réunit donc ce qui a la même force, et l'on ne peint qu'une fois
  const ronds = (g: CanvasRenderingContext2D, l: readonly Emprise[], k: (e: Emprise) => number = () => 1) => {
    g.beginPath()
    for (const e of l) {
      g.moveTo(e.x + e.r * k(e), e.z)
      g.arc(e.x, e.z, e.r * k(e), 0, 7)
    }
    g.fill()
  }
  const traits = (g: CanvasRenderingContext2D, l: readonly [number, number][][], large: number) => {
    g.lineWidth = large
    g.beginPath()
    for (const p of l) p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q)))
    g.stroke()
  }
  /** la même courbe que `courbe` dans voirie.ts : la terre suit les pierres */
  const suivre = (g: CanvasRenderingContext2D, r: readonly [number, number][], l: number, de = -90, a = 90) => {
    g.save()
    g.beginPath()
    g.rect(de, -90, a - de, 180)
    g.clip()
    g.lineWidth = l
    g.beginPath()
    g.moveTo(...r[0])
    for (let i = 1; i < r.length - 1; i++) g.quadraticCurveTo(...r[i], (r[i][0] + r[i + 1][0]) / 2, (r[i][1] + r[i + 1][1]) / 2)
    g.lineTo(...r[r.length - 1])
    g.stroke()
    g.restore()
  }
  const rect = (g: CanvasRenderingContext2D, p: { x: number; z: number; w: number; d: number; a: number }, m: number) => {
    g.save()
    g.translate(p.x, p.z)
    g.rotate(-p.a)
    g.fillRect(-p.w / 2 - m, -p.d / 2 - m, p.w + 2 * m, p.d + 2 * m)
    g.restore()
  }
  /** des îlots d'herbe, plus ou moins francs, en trois traits : tache par tache, il y en avait cinq cents, et l'expédition s'ouvrait sur quatre secondes d'image arrêtée */
  const ilots = () => {
    const l = [new Path2D(), new Path2D(), new Path2D()]
    return {
      /** `u` : de 0, à peine, à 1, franc */
      mettre: (u: number, x: number, z: number, rx: number, rz: number, a: number) => {
        const p = l[Math.min(2, Math.floor(u * 3))]
        p.moveTo(x + rx * Math.cos(a), z + rx * Math.sin(a))
        p.ellipse(x, z, rx, rz, a, 0, 7)
      },
      peindre: (g: CanvasRenderingContext2D, de: number, a: number) =>
        l.forEach((p, i) => {
          g.fillStyle = `rgba(0,0,0,${de + ((i + 0.5) / 3) * (a - de)})`
          g.fill(p)
        }),
    }
  }
  const [route, rue] = [V.dehors > 0.75, V.dedans > 0.75]
  const terre = calque((g) => {
    g.filter = 'blur(4px)'
    suivre(g, CHEMIN, route ? V.demi * 2 + 0.7 : 4, 30)
    suivre(g, CHEMIN, rue ? V.rue * 2 + 1 : 3.8, -90, 30.5)
    for (const r of plan.allees) suivre(g, r, V.belle ? 1.9 : 1.2)
    traits(g, lieux.filter((l) => l.r < 2.2 && Math.hypot(l.x, l.z) < 30).map((l) => [[Math.max(8, Math.min(28, l.x)), 0.5], [l.x, l.z]]), 1.1)
    ronds(g, lieux, (l) => (l.r < 2.2 ? 1.1 : 1))
    g.filter = 'blur(10px)'
    // la troupe a couché l'herbe devant la porte et sur la place
    g.fillStyle = '#8e8e8e'
    ronds(g, [{ x: 9, z: 2, r: 11 }])
    g.fillStyle = '#7a7a7a'
    g.beginPath()
    g.ellipse(43, 3, 9, 12, 0, 0, 7)
    g.fill()
    // l'herbe tient encore par îlots, à l'écart des pas
    const R = alea(77)
    g.filter = 'blur(2px)'
    const ville = ilots()
    for (let i = 0; i < 230; i++) {
      const a = R() * 6.28
      const q = 7 + R() * 22
      const [x, z] = [Math.cos(a) * q, Math.sin(a) * q]
      if (x > 4 && Math.abs(z) < 3.2) continue
      ville.mettre(R(), x, z, 0.6 + R() * 2.1, 0.4 + R() * 1.2, R() * 3)
    }
    ville.peindre(g, 0.55, 1)
    // devant la porte aussi, l'herbe revient entre deux sièges
    const Q = alea(1978)
    const dehors = ilots()
    for (let i = 0; i < 260; i++) {
      const [x, z] = [36.5 + Q() * 22, (Q() - 0.5) * 32 + 2]
      if (versChemin(x, z) < 2.6) continue
      dehors.mettre(Q(), x, z, 0.5 + Q() * 1.9, 0.4 + Q() * 1.1, Q() * 3)
    }
    dehors.peindre(g, 0.4, 0.9)
    // et entre les roues, là où nul sabot ne passe
    if (!route) {
      g.strokeStyle = 'rgba(0,0,0,.75)'
      g.setLineDash([2.6, 1.1, 4.2, 1.9])
      suivre(g, CHEMIN, 0.5)
      g.setLineDash([])
    }
    // sous les pierres, rien ne pousse
    g.filter = 'blur(1px)'
    g.fillStyle = g.strokeStyle = '#fff'
    if (route) suivre(g, CHEMIN, V.demi * 2 - 0.3, SEUIL_PORTE[1], 82)
    if (rue) suivre(g, CHEMIN, V.rue * 2 - 0.2, -90, SEUIL_PORTE[0])
    for (const p of plan.places) rect(g, p, V.belle ? 0.25 : -0.4)
    g.filter = 'blur(10px)'
    if (mur > 0) {
      g.strokeStyle = '#888'
      g.lineWidth = 2.4
      g.beginPath()
      g.arc(0, 0, 30.5, 0, 7)
      g.stroke()
    }
  })
  yield
  const dalles = calque((g) => {
    g.filter = 'blur(0.6px)'
    g.fillStyle = g.strokeStyle = LIT
    if (V.belle) {
      for (const p of plan.places) rect(g, p, 0.1)
      for (const r of plan.allees) suivre(g, r, 1.6)
    }
    if (route) suivre(g, CHEMIN, (V.demi - 0.28) * 2, plan.voute ? SEUIL_PORTE[1] : SEUIL_PORTE[0], 79)
    if (rue) suivre(g, CHEMIN, (V.rue - (V.belle ? 0 : 0.28)) * 2, -90, SEUIL_PORTE[0])
  })
  // les roues ont creusé deux sillons jusqu'à la place, puis vers chaque bâtisse : là où il y a des pierres, elles n'ont rien creusé
  yield
  const ornieres = calque((g) => {
    g.filter = 'blur(1px)'
    for (const s of [-0.75, 0.75]) {
      if (!route) suivre(g, CHEMIN.map(([x, z]) => [x, z + s]), 0.46, 30)
      if (!rue) suivre(g, CHEMIN.map(([x, z]) => [x, z + s]), 0.46, -90, 30)
      if (V.dedans < 0.3) traits(g, lieux.filter((l, i) => l.r >= 1.9 && i % 2 === 0).map((l) => [[13, 1 + s], [l.x * 0.6 + 6, l.z * 0.45 + s], [l.x, l.z + s]]), 0.36)
    }
  })
  yield
  const labours = calque((g) => {
    g.filter = 'blur(1px)'
    for (const p of CHAMPS[t]) {
      g.save()
      g.translate(p.x, p.z)
      g.rotate(-p.a)
      g.fillRect(-p.w / 2, -p.d / 2, p.w, p.d)
      g.restore()
    }
  })
  yield
  const px = new Uint8Array(SOL_PX * SOL_PX * 4)
  for (let i = 0; i < px.length; i += 4) {
    px[i] = terre[i]
    px[i + 1] = dalles[i]
    px[i + 2] = ornieres[i]
    px[i + 3] = labours[i]
  }
  return {
    px,
    herbe: (x, z) => {
      const u = Math.floor((x / SOL_U + 0.5) * SOL_PX)
      const v = Math.floor((z / SOL_U + 0.5) * SOL_PX)
      if (u < 0 || v < 0 || u >= SOL_PX || v >= SOL_PX) return true
      const i = (v * SOL_PX + u) * 4
      return px[i] < 90 && px[i + 1] < 60 && px[i + 3] < 60
    },
  }
}

const ESSENCES: Record<Terrain, [string, number][]> = {
  plaine: [['olivier', 0.34], ['figuier', 0.42], ['chene', 0.72], ['cypres', 0.88], ['buisson', 1]],
  colline: [['pin', 0.46], ['chene', 0.62], ['buisson', 0.86], ['cypres', 1]],
  cote: [['pin', 0.2], ['parasol', 0.38], ['laurier', 0.46], ['olivier', 0.64], ['buisson', 0.92], ['cypres', 1]],
  ile: [['olivier', 0.34], ['parasol', 0.5], ['laurier', 0.6], ['lavande', 0.7], ['buisson', 0.92], ['cypres', 1]],
}

/** arbres, rochers, herbe et blés ; tout sort d'une graine fixe, jamais sur le passage des hommes */
export function semer(t: Terrain, graine: number, douve: boolean, saison: Saison3D, sol: PlanSol, dedans: [string, number, number, number][], bati: Emprise[]): Semis {
  const R = alea(graine)
  const l: Record<string, number[]> = { cypres: [], olivier: [], chene: [], pin: [], buisson: [], touffe: [], ble: [], rocher: [], parasol: [], figuier: [], laurier: [], lavande: [] }
  const planter = (e: string, x: number, z: number, k: number, y = lit(t, x, z, douve)) => {
    const u = 0.86 + R() * 0.28
    l[e].push(x, y, z, R() * 6.28, u, u, u * (0.9 + R() * 0.2), k, R() * 6.28, 0, 0, 0)
  }
  const champ = (x: number, z: number) => CHAMPS[t].some((p) => Math.hypot(x - p.x, z - p.z) < Math.hypot(p.w, p.d) / 2 + 1)
  const pente = (x: number, z: number) => Math.hypot(lit(t, x + 1, z) - lit(t, x - 1, z), lit(t, x, z + 1) - lit(t, x, z - 1)) / 2
  // la colonne se déploie entre le camp et le mur
  const passage = (x: number, z: number) => (x > 30 && x < 86 && Math.abs(z - (x - 40) * 0.22) < 15) || versChemin(x, z) < 5
  const libre = (x: number, z: number) => auLarge(t, x, z) < -4.5 && !champ(x, z) && !passage(x, z) && bati.every((b) => Math.hypot(x - b.x, z - b.z) > b.r + 1.5)
  for (let i = 0; i < 1100; i++) {
    const a = R() * 6.28
    const r = 45 + Math.pow(R(), 0.8) * 110
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    if ((bruit(x * 0.045 + 13, z * 0.045 + 5) < 0.5 && R() > 0.14) || !libre(x, z) || pente(x, z) > 0.75) continue
    const q = R()
    planter(ESSENCES[t].find(([, s]) => q < s)![0], x, z, 0.8 + R() * 0.55)
  }
  // la pierre sort où le sol est raide, les buissons partout
  const roc = t === 'colline' || t === 'ile' ? 900 : 260
  for (let i = 0; i < roc; i++) {
    const a = R() * 6.28
    const r = 42 + R() * 62
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    const raide = pente(x, z)
    if (auLarge(t, x, z) > 1.5 || champ(x, z) || passage(x, z)) continue
    if (raide > 0.4) planter('rocher', x, z, 0.8 + R() * R() * 3, lit(t, x, z) - 0.15)
    else if (R() < 0.45 && libre(x, z)) planter(R() < 0.72 ? 'buisson' : 'rocher', x, z, 0.5 + R() * 0.8)
  }
  for (const [e, x, z, k] of dedans) planter(e, x, z, k, 0)
  // là où nul ne marche, au pied des murs et des bâtisses, l'herbe monte
  for (const b of bati)
    for (let i = 0; i < 40; i++) {
      const a = R() * 6.28
      const r = b.r * (0.95 + R() * 0.3)
      const [x, z] = [b.x + Math.cos(a) * r, b.z + Math.sin(a) * r]
      if ((x > 8 && Math.abs(z) < 3) || versChemin(x, z) < 2.4 || bati.some((q) => q !== b && Math.hypot(x - q.x, z - q.z) < q.r * 0.9)) continue
      l.touffe.push(x, lit(t, x, z, douve), z, R() * 6.28, 1, 1, 1, R() < 0.3 ? 1.3 + R() * 0.9 : 0.6 + R() * 0.5, R() * 6.28, 0, 0, 0)
    }
  for (let i = 0; i < 40000; i++) {
    const a = R() * 6.28
    const r = Math.sqrt(R()) * 84
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    if (Math.abs(r - 33) < 2.3 || auLarge(t, x, z) > -5.5 || !sol.herbe(x, z) || bati.some((b) => Math.hypot(x - b.x, z - b.z) < b.r)) continue
    const f = fbm(x * 0.13 + 3, z * 0.13 + 4, 3)
    if (f < 0.34 + R() * 0.16 || (douve && (surPont(x, z, 0.5) || (r > 35 && r < 39.2)))) continue
    l.touffe.push(x, lit(t, x, z, douve), z, R() * 6.28, 1, 1, 1, (0.65 + f * 1.15) * (saison === 'hiver' ? 0.65 : 1), R() * 6.28, 0, 0, 0)
  }
  if (saison !== 'hiver')
    for (const p of CHAMPS[t]) {
      const c = Math.cos(p.a)
      const s = Math.sin(p.a)
      for (let u = -p.w / 2 + 0.3; u < p.w / 2; u += 0.3)
        for (let v = -p.d / 2 + 0.3; v < p.d / 2; v += 0.36) {
          if (saison === 'automne' && u > 0) continue
          const du = u + (R() - 0.5) * 0.16
          const x = p.x + du * c + v * s
          const z = p.z - du * s + v * c
          l.ble.push(x, lit(t, x, z), z, R() * 6.28, saison === 'printemps' ? 1 : 2, 1, 1, (saison === 'printemps' ? 0.55 : 0.95) * (0.9 + R() * 0.25), R() * 6.28, 0, 0, 0)
        }
    }
  return Object.fromEntries(Object.entries(l).map(([k, v]) => [k, new Float32Array(v)]))
}
