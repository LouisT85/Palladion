import { alea } from '../components/map/alea'
import { MAP } from '../game/data'
import { type BuildingId } from '../game/types'
import { MAT, Maillage } from './maillage'
import { borne, bruit, dUnTrait, fbm, lisse, mix, norm } from './maths'
import { creuser, DE, evaser, JONCTION, lointain } from './horizon'
import { DEMI_RUE, PORTE, SEUIL_PORTE, voirie as tracerVoirie, type Voirie } from './rues'
import { courbe, DEMI_VOIE, type Point } from './voirie'

/*
 * ═══════════════════════════ LA TROADE EN RELIEF ═══════════════════════════
 *
 * La carte SVG est une vue OBLIQUE : son ellipse de rempart est un cercle vu de
 * biais. On la redresse donc - l'écart nord-sud est rendu à sa vraie longueur -
 * et l'enceinte redevient ronde. La table de conversion est unique, pour que les
 * combattants du store marchent ici exactement où ils marchent sur la carte.
 */
export const R_MUR = 33
const KX = R_MUR / MAP.mur.rx
const KZ = R_MUR / MAP.mur.ry
export function versMonde(x: number, y: number): [number, number] {
  return [(x - MAP.mur.cx) * KX, (y - MAP.mur.cy) * KZ]
}

/** niveau de la mer */
export const Y_EAU = -0.55
/** celui de la douve, plus bas : on doit voir l'eau sous l'arche du pont */
export const Y_DOUVE = -0.85
export const DOUVE: [number, number] = [35.4, 38.8]
/** le tablier du pont, dans l'axe de la porte : emprise, demi-largeur, dessus */
export const PONT = { x0: 34.85, x1: 39.9, demi: 2, y: 0.04 }
export const surPont = (x: number, z: number, marge = 0) => x > PONT.x0 - marge && x < PONT.x1 + marge && Math.abs(z) < PONT.demi + marge

/** où s'élève chaque édifice : le plan de la carte, desserré là où le volume l'exige */
export const LIEUX: Record<BuildingId, { x: number; z: number; lacet: number; r: number; h: number }> = {
  agora: { x: -1, z: 0, lacet: 0, r: 8, h: 5 },
  remparts: { x: 33, z: 0, lacet: Math.PI / 2, r: 6, h: 8 },
  maisons: { x: -15, z: 12.5, lacet: 0.12, r: 7.2, h: 5 },
  ferme: { x: -17, z: 47, lacet: 0.1, r: 8, h: 6 },
  scierie: { x: 41, z: -35, lacet: -0.35, r: 7.5, h: 5 },
  carriere: { x: -45, z: -33, lacet: 0.5, r: 9, h: 8 },
  forge: { x: 12.5, z: -15, lacet: -0.35, r: 5.6, h: 5 },
  caserne: { x: 15, z: 12.5, lacet: -0.3, r: 6.4, h: 5 },
  temple: { x: -11, z: -16.5, lacet: 0.16, r: 9, h: 9 },
  port: { x: -35.5, z: 45, lacet: -0.753, r: 9, h: 6 },
  redoute: { x: 0, z: 23, lacet: 0, r: 5.8, h: 6 },
}

/** distance signée au rivage : négative sur terre, positive au large (sud-ouest) */
export function auLarge(x: number, z: number): number {
  const dx = x + 45
  const dz = z - 35
  const s = dx * 0.729 + dz * 0.684
  const d = dx * -0.684 + dz * 0.729
  return d + Math.sin(s * 0.055 + 1) * 3.2 + (bruit(s * 0.11 + 40, 2) - 0.5) * 5 - 2.2 + Math.max(0, Math.abs(s) - 70) * 0.05
}

/** là où l'on pose le pied : le sol, ou le tablier du pont quand une douve passe dessous */
export function hauteur(x: number, z: number, douve = false): number {
  return douve && surPont(x, z) ? PONT.y : lit(x, z, douve)
}

/** le terrain tel qu'il est creusé, fond de douve compris */
export function lit(x: number, z: number, douve = false): number {
  const r = Math.hypot(x, z)
  // la ville est bâtie sur du plat : inutile d'y chercher des collines
  if (r < 34) return 0
  const m = auLarge(x, z)
  // au large, il n'y a que le fond, et la mer en demande des milliers de points
  if (m >= 15 && r > DE) return -5.5 - Math.min(9, m * 0.05)
  let h = 0
  // des ondulations, nulles sous la ville, et que la montagne n'a plus besoin qu'on lui compte
  const hors = lisse(40, 78, r) * (r > DE ? lisse(320, 280, r) : 1)
  // jamais sous le niveau de la plaine : une cuvette passerait pour une grève
  if (hors > 0) h += hors * (Math.log(1 + Math.exp((fbm(x * 0.028 + 5, z * 0.028, 4) - 0.44) * 12)) * 1.5 - 0.35 + (fbm(x * 0.11, z * 0.11 + 7, 2) - 0.3) * 0.9)
  h = Math.max(h, -0.05)
  // passé la plaine : coteaux, piémont, l'Ida et son fleuve, voir horizon.ts
  if (r > DE) h = evaser(h + lointain(x, z, r), x, z, r)
  const mer = lisse(-6, 15, m)
  // les reliefs s'effacent en approchant de la côte
  h = mix(h * lisse(2, -38, m), -5.5 - Math.min(9, Math.max(0, m) * 0.05), mer)
  if (r > DE) h = creuser(h, x, z, r)
  if (douve && r > DOUVE[0] - 0.8 && r < DOUVE[1] + 0.8) {
    const c = lisse(DOUVE[0] - 0.4, DOUVE[0] + 0.5, r) * lisse(DOUVE[1] + 0.4, DOUVE[1] - 0.5, r)
    h -= c * 1.9
  }
  return h
}

/** rayons du maillage ; l'horizon en a un multiple, pour que les deux se joignent */
export const ANG = 384
function rayons(): number[] {
  const l: number[] = [0.01, 2, 4]
  // sous la ville, un demi-pas : c'est ce qu'il faut pour creuser le lit d'une rue
  for (let r = 4.5; r < 32.1; r += 0.5) l.push(r)
  for (let r = 34; r < 40.2; r += 0.28) l.push(r)
  for (let r = 41; r < 72; r += 0.9) l.push(r)
  // au-delà, un maillage plus fin prend le relais : voir lointains.ts
  for (let r = 72, p = 1; r < JONCTION - 0.6; r += p, p *= 1.036) l.push(r)
  return [...l, JONCTION]
}

/** `v` : la voirie, dont le lit se creuse d'un pouce ; le pied se pose sur le DESSUS des pierres, et la terre reste entre elles */
export const maillerTerrain = (douve: boolean, v?: Voirie): Maillage => dUnTrait(maillerTerrainPeuAPeu(douve, v))
export function* maillerTerrainPeuAPeu(douve: boolean, v?: Voirie): Generator<void, Maillage> {
  const m = new Maillage(1)
  const R = rayons()
  const e = 0.35
  for (const [j, r] of R.entries()) {
    if (j % 8 === 7) yield
    for (let i = 0; i <= ANG; i++) {
      const a = (i / ANG) * Math.PI * 2
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      const y = lit(x, z, douve) - (!v || r > 90 || (douve && surPont(x, z, 0.4)) ? 0 : 0.07 * v.lit(x, z))
      const d = e + r * 0.004
      const n = norm([lit(x - d, z, douve) - lit(x + d, z, douve), 2 * d, lit(x, z - d, douve) - lit(x, z + d, douve)])
      m.sommet([x, y, z], n, [255, 255, 255], x, z, MAT.SOL)
    }
  }
  yield
  for (let j = 0; j < R.length - 1; j++)
    for (let i = 0; i < ANG; i++) {
      const k = j * (ANG + 1) + i
      m.idx.push(k, k + 1, k + ANG + 2, k, k + ANG + 2, k + ANG + 1)
    }
  return m
}

/** la mer Égée : une nappe polaire centrée sur la baie, fine au bord, large au loin */
export function maillerMer(): [Float32Array, Uint32Array] {
  const v: number[] = []
  const id: number[] = []
  const cx = -45
  const cz = 45
  const R: number[] = [0]
  // jusqu'à toucher le ciel : vue de haut, une mer trop courte montre son bord
  for (let r = 1.2, p = 1.2; r < 1280; r += p, p *= 1.03) R.push(r)
  const N = 220
  for (const r of R)
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2
      const x = cx + Math.cos(a) * r
      const z = cz + Math.sin(a) * r
      const rc = Math.hypot(x, z)
      // jamais d'eau de mer sous la ville ni dans les creux de l'arrière-pays
      const f = rc < 40 || auLarge(x, z) < -8 ? -1 : Y_EAU - hauteur(x, z)
      v.push(x, Y_EAU, z, f)
    }
  for (let j = 0; j < R.length - 1; j++)
    for (let i = 0; i < N; i++) {
      const k = j * (N + 1) + i
      const t = [k, k + 1, k + N + 2, k + N + 1]
      if (t.every((q) => v[q * 4 + 3] < -0.6)) continue
      id.push(t[0], t[1], t[2], t[0], t[2], t[3])
    }
  return [new Float32Array(v), new Uint32Array(id)]
}

export function maillerDouve(): [Float32Array, Uint32Array] {
  const v: number[] = []
  const id: number[] = []
  const N = 360
  const L = 9
  for (let j = 0; j <= L; j++)
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2
      const r = mix(DOUVE[0] - 0.6, DOUVE[1] + 0.6, j / L)
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      v.push(x, Y_DOUVE, z, Y_DOUVE - lit(x, z, true))
    }
  for (let j = 0; j < L; j++)
    for (let i = 0; i < N; i++) {
      const k = j * (N + 1) + i
      id.push(k, k + 1, k + N + 2, k, k + N + 2, k + N + 1)
    }
  return [new Float32Array(v), new Uint32Array(id)]
}

// ── Le plan du sol ───────────────────────────────────────────────────────────

export const SOL_PX = 1024
export const SOL_U = 170

/** parcelles de la ferme, en repère du monde : centre, dimensions, lacet */
export function parcelles(niveau: number): { x: number; z: number; w: number; d: number; a: number }[] {
  const t = [
    { x: -5.5, z: 47.5, w: 8, d: 7, a: 0.1 },
    { x: 4.5, z: 49, w: 9, d: 8, a: 0.04 },
    { x: -6, z: 56.5, w: 9, d: 7, a: 0.12 },
    { x: 5, z: 58.5, w: 9, d: 7.5, a: 0.06 },
  ]
  return t.slice(0, niveau)
}

/** l'enclos des moutons, à l'est des champs */
export const ENCLOS = { x: 14.5, z: 45.85 }

export const ROUTES: [number, number][][] = [
  [[86, 9], [66, 5], [50, 0.5], [38, 0], [28, 0], [16, 1.5], [6, 2.5]],
  [[6, 2.5], [-2, 6], [-9, 9.5], [-15, 12.5]],
  [[4, 2], [9, 7], [15, 12.5]],
  [[4, -1], [8, -8], [12.5, -14]],
  [[-3, -3], [-7, -8], [-10, -12]],
  [[1, 5], [0.5, 12], [0, 20]],
  [[43, 1], [44, 12], [38, 25], [24, 37], [8, 42.5], [-8, 43], [-19, 43.5], [-29, 43], [-35, 44.5]],
  [[43, -1], [46, -14], [44, -26], [41, -33]],
  [[44, -25], [30, -39], [8, -45], [-18, -44], [-34, -38], [-44, -32]],
]

export function versRoute(x: number, z: number): number {
  let d = 1e9
  for (const r of ROUTES)
    for (let i = 0; i < r.length - 1; i++) {
      const [ax, az] = r[i]
      const bx = r[i + 1][0] - ax
      const bz = r[i + 1][1] - az
      const t = borne(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz), 0, 1)
      d = Math.min(d, Math.hypot(x - ax - bx * t, z - az - bz * t))
    }
  return d
}

export const voirie = (niv: Record<BuildingId, number>): Voirie => tracerVoirie(niv, ROUTES as Point[][], LIEUX.temple.lacet)

export interface PlanSol {
  px: Uint8Array
  /** vrai si l'herbe peut pousser là */
  herbe: (x: number, z: number) => boolean
  /** les rues et les places que ce plan dessine */
  voirie?: Voirie
}
/** la valeur du calque des dalles qui veut dire « lit de pose » : voir FS_SOL */
const LIT = '#333333'

/** un des quatre calques d'un plan : ce dont il dépend, et comment on le peint */
interface Calque {
  cle: string
  peindre: (g: CanvasRenderingContext2D) => void
}
/** les quatre calques du dernier plan, chacun avec ce dont il dépendait */
const peints: { cle: string; v: Uint8Array }[] = []
let dernierPlan: { plan: PlanSol; cles: string[] } | null = null

/** une toile que personne ne voit, dans la page comme sur un fil à part, où il n'y a pas de document */
function toile(cote: number): CanvasRenderingContext2D {
  if (typeof document === 'undefined') return new OffscreenCanvas(cote, cote).getContext('2d', { willReadFrequently: true }) as unknown as CanvasRenderingContext2D
  const c = document.createElement('canvas')
  c.width = c.height = cote
  return c.getContext('2d', { willReadFrequently: true })!
}

/** lesquels des quatre calques ne sont plus à jour */
export const calquesPerimes = (niv: Record<BuildingId, number>): number[] => calquesDe(niv).flatMap((c, i) => (peints[i]?.cle === c.cle ? [] : [i]))
/** peint les calques demandés, un nombre par point */
export function peindreCalques(niv: Record<BuildingId, number>, rangs: readonly number[]): Uint8Array[] {
  const l = calquesDe(niv)
  return rangs.map((r) => {
    const g = toile(SOL_PX)
    g.fillStyle = '#000'
    g.fillRect(0, 0, SOL_PX, SOL_PX)
    const k = SOL_PX / SOL_U
    g.setTransform(k, 0, 0, k, SOL_PX / 2, SOL_PX / 2)
    g.lineCap = g.lineJoin = 'round'
    l[r].peindre(g)
    const d = g.getImageData(0, 0, SOL_PX, SOL_PX).data
    const v = new Uint8Array(SOL_PX * SOL_PX)
    for (let i = 0; i < v.length; i++) v[i] = d[i * 4]
    return v
  })
}
/** retient des calques peints ailleurs : voir fresque.ts */
export function garderCalques(niv: Record<BuildingId, number>, rangs: readonly number[], v: readonly Uint8Array[]): void {
  const l = calquesDe(niv)
  rangs.forEach((r, i) => (peints[r] = { cle: l[r].cle, v: v[i] }))
}

function calquesDe(niv: Record<BuildingId, number>): Calque[] {
  const calque = (cle: unknown, peindre: Calque['peindre']): Calque => ({ cle: JSON.stringify(cle), peindre })
  const tracer = (g: CanvasRenderingContext2D, r: [number, number][]) => {
    g.beginPath()
    g.moveTo(...r[0])
    for (let i = 1; i < r.length - 1; i++) g.quadraticCurveTo(...r[i], (r[i][0] + r[i + 1][0]) / 2, (r[i][1] + r[i + 1][1]) / 2)
    g.lineTo(...r[r.length - 1])
    g.stroke()
  }
  const rond = (g: CanvasRenderingContext2D, x: number, z: number, rx: number, rz = rx, a = 0) => {
    g.beginPath()
    g.ellipse(x, z, rx, rz, a, 0, 7)
    g.fill()
  }
  const rect = (g: CanvasRenderingContext2D, x: number, z: number, w: number, d: number, a: number) => {
    g.save()
    g.translate(x, z)
    g.rotate(-a)
    g.fillRect(-w / 2, -d / 2, w, d)
    g.restore()
  }
  const ids = (Object.keys(LIEUX) as BuildingId[]).filter((b) => b !== 'remparts')
  // les flous sont en pixels du canvas : on les pense en unités du monde
  const flou = (u: number) => `blur(${((u * SOL_PX) / SOL_U).toFixed(1)}px)`
  const bati = ids.reduce((n, b) => n + Math.min(1, niv[b]), 0) / ids.length
  const V = voirie(niv)
  // la rue mène à la porte et s'use à mesure qu'on y passe : large en ville, piste au dehors
  const chemins = calque([ids.map((b) => niv[b] > 0), niv.remparts > 0, V.cle], (g) => {
    // le sol foulé de la ville : l'herbe n'y tient que par îlots
    const gris = Math.round(55 + 50 * bati)
    g.filter = flou(3)
    g.fillStyle = `rgb(${gris},${gris},${gris})`
    if (niv.remparts > 0 || bati > 0.3) rond(g, 0, 0, 30.5)
    g.filter = flou(0.75)
    g.strokeStyle = '#fff'
    ROUTES.forEach((r, i) => {
      g.lineWidth = i === 0 ? 3.9 : i < 6 ? 2.1 : 1.9
      tracer(g, r)
    })
    g.fillStyle = '#d0d0d0'
    for (const b of ids) if (niv[b] > 0 && b !== 'port') rond(g, LIEUX[b].x, LIEUX[b].z, LIEUX[b].r * 0.95)
    // le port n'a pas de cour : on y décharge devant, entre la route et le quai
    if (niv.port > 0) {
      const { x, z, lacet } = LIEUX.port
      const [c, i] = [Math.cos(lacet), Math.sin(lacet)]
      for (const [u, v, rx, rz] of [[-1.2, -4.9, 5.6, 1.5], [-4.6, -5.3, 2.2, 1.4], [2.2, -5.4, 2.6, 1.6]]) rond(g, x + u * c + v * i, z - u * i + v * c, rx, rz, -lacet)
    }
    g.filter = flou(1.8)
    g.fillStyle = '#b4b4b4'
    rond(g, 0, 3, 14, 9.5)
    // la terre battue au pied du rempart, dedans comme dehors
    g.strokeStyle = '#8c8c8c'
    if (niv.remparts > 0)
      for (const [q, l] of [[30.3, 2.4], [34.9, 1.2]]) {
        g.lineWidth = l
        g.beginPath()
        g.arc(0, 0, q, 0, 7)
        g.stroke()
      }
    // au bord des chemins l'herbe avance par langues, et une crête verte tient entre les deux ornières
    // (trois tracés en tout, et sans flou : tache par tache, chacune paierait son calque et le lancement dix secondes)
    const R = alea(1931)
    const taches = [new Path2D(), new Path2D(), new Path2D()]
    const tache = (x: number, z: number, a: number, b: number, l: number) => {
      const p = taches[Math.floor(R() * 3)]
      p.moveTo(x + a * Math.cos(l), z + a * Math.sin(l))
      p.ellipse(x, z, a, b, l, 0, 7)
    }
    ROUTES.slice(6).forEach((r) => {
      const l = courbe(r, 0.36)
      for (const p of l) {
        if (p.s < 2.4 || p.s > l[l.length - 1].s - 5) continue
        const e = (R() < 0.5 ? -1 : 1) * (1.02 + R() * 0.34)
        if (R() < 0.55) tache(p.x - p.dz * e, p.z + p.dx * e, 0.22 + R() * 0.5, 0.12 + R() * 0.16, Math.atan2(p.dz, p.dx))
        if (bruit(p.s * 0.35 + 4, p.x * 0.2) > 0.42) tache(p.x + (R() - 0.5) * 0.12, p.z + (R() - 0.5) * 0.12, 0.3 + R() * 0.3, 0.09 + R() * 0.1, Math.atan2(p.dz, p.dx))
      }
    })
    g.filter = 'none'
    taches.forEach((p, i) => {
      g.fillStyle = `rgba(0,0,0,${0.32 + i * 0.18})`
      g.fill(p)
    })
    // sous les dalles, rien ne pousse
    g.filter = flou(0.15)
    g.fillStyle = '#fff'
    for (const p of V.places) rect(g, p.x, p.z, p.w + 0.5, p.d + 0.5, p.a)
  })
  // le dallage de volume repose sur un lit de terre noire que FS_SOL reconnaît à sa valeur ; au-delà, il peindrait des dalles à plat
  const dalles = calque(V.cle, (g) => {
    g.filter = flou(0.1)
    g.fillStyle = g.strokeStyle = LIT
    for (const p of V.places) rect(g, p.x, p.z, p.w + 0.2, p.d + 0.2, p.a)
    const rue = (r: [number, number][], large: number, x0: number, x1: number) => {
      g.save()
      g.beginPath()
      g.rect(x0, -90, x1 - x0, 180)
      g.clip()
      g.lineWidth = large * 2
      tracer(g, r)
      g.restore()
    }
    // hors les murs le bord des pierres avance et recule : là où elles manquent, la terre du chemin reprend
    rue(ROUTES[0], DEMI_VOIE - 0.28, V.voute ? SEUIL_PORTE[1] : PORTE, 90)
    if (V.rang >= 3) ROUTES.slice(0, 6).forEach((r, i) => rue(r, i ? DEMI_RUE : DEMI_VOIE, -90, PORTE))
    else if (V.rang) rue(ROUTES[0], DEMI_VOIE - 0.28, 12, PORTE)
  })
  // les ornières : deux sillons à l'écart d'un essieu, là où passent les chars
  const ornieres = calque(0, (g) => {
    g.filter = flou(0.12)
    for (const r of ROUTES.slice(6)) {
      g.strokeStyle = '#fff'
      g.lineWidth = 1.42
      tracer(g, r)
      g.strokeStyle = '#000'
      g.lineWidth = 0.86
      tracer(g, r)
    }
  })
  const labours = calque(parcelles(niv.ferme), (g) => {
    g.filter = flou(0.2)
    g.fillStyle = '#fff'
    for (const p of parcelles(niv.ferme)) rect(g, p.x, p.z, p.w, p.d, p.a)
  })
  return [chemins, dalles, ornieres, labours]
}

/**
 * Peindre un calque prend de vingt à deux cents millisecondes. La saison n'en change aucun,
 * et un édifice qui monte n'en touche qu'un ou deux : on ne repeint que ceux-là, et le même
 * plan revient, inchangé, quand rien n'a bougé. En pleine partie, un autre fil s'en charge :
 * voir fresque.ts.
 */
export function dessinerSol(niv: Record<BuildingId, number>): PlanSol {
  const rangs = calquesPerimes(niv)
  if (rangs.length) garderCalques(niv, rangs, peindreCalques(niv, rangs))
  const avant = dernierPlan
  const cles = peints.map((c) => c.cle)
  const neufs = [0, 1, 2, 3].filter((r) => cles[r] !== avant?.cles[r])
  if (!neufs.length && avant) return avant.plan
  const px = avant ? avant.plan.px.slice() : new Uint8Array(SOL_PX * SOL_PX * 4)
  for (const r of neufs) {
    const { v } = peints[r]
    for (let i = r, k = 0; k < v.length; i += 4, k++) px[i] = v[k]
  }
  const plan: PlanSol = {
    px,
    herbe: (x, z) => {
      const u = Math.floor((x / SOL_U + 0.5) * SOL_PX)
      const v = Math.floor((z / SOL_U + 0.5) * SOL_PX)
      if (u < 0 || v < 0 || u >= SOL_PX || v >= SOL_PX) return true
      const i = (v * SOL_PX + u) * 4
      return px[i] < 118 && px[i + 1] < 40 && px[i + 3] < 60
    },
    voirie: voirie(niv),
  }
  dernierPlan = { plan, cles }
  return plan
}
