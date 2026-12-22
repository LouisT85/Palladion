import { alea } from '../../components/map/art'
import { GEO_EXPEDITION } from '../../game/combat'
import type { VillageCible } from '../../game/expeditions'
import { MAT, Maillage } from '../maillage'
import { bruit, fbm, lisse, mix, norm } from '../maths'
import type { Saison3D, Semis } from '../plantes'
import { DOUVE, PONT, R_MUR, SOL_PX, SOL_U, surPont, Y_EAU } from '../terrain'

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
      if (r > 110) h += lisse(120, 330, r) * crete(x, z) * 62
    } else {
      h = Math.max(-0.05, hors * (bosse * 1.4 - 0.35 + grain) * (0.12 + 0.88 * route))
      if (r > 95 && t !== 'ile') h += lisse(105, 320, r) * crete(x, z) * (z < 0 ? 36 : 20)
      if (t === 'ile') {
        const m = auLarge(t, x, z)
        // des falaises à l'ouest et au nord, coiffées de garrigue
        const a = Math.atan2(z, x)
        const abrupt = lisse(0.75, 1.5, Math.abs(Math.atan2(Math.sin(a - 0.25), Math.cos(a - 0.25))))
        h += r < 130 ? abrupt * lisse(42, 56, r) * (2.6 + 4.6 * bruit(x * 0.05 + 1, z * 0.05 + 6)) * lisse(1, -5, m) : crete(x, z) * 52 * lisse(6, -60, m)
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
export function maillerTerrain(t: Terrain, douve: boolean): Maillage {
  const m = new Maillage(1)
  const R: number[] = [0.01]
  for (let r = 3; r < 34; r += 3) R.push(r)
  for (let r = 34; r < 40.2; r += douve ? 0.28 : 1) R.push(r)
  for (let r = 41; r < 88; r += 0.9) R.push(r)
  for (let r = 88, p = 1; r < 760; r += p, p *= 1.04) R.push(r)
  for (const r of R)
    for (let i = 0; i <= ANG; i++) {
      const a = (i / ANG) * Math.PI * 2
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      const d = 0.35 + r * 0.004
      const plat = r < 33.5
      const n = plat ? ([0, 1, 0] as [number, number, number]) : norm([lit(t, x - d, z, douve) - lit(t, x + d, z, douve), 2 * d, lit(t, x, z - d, douve) - lit(t, x, z + d, douve)])
      m.sommet([x, plat ? 0 : lit(t, x, z, douve), z], n, [255, 255, 255], x, z, MAT.SOL)
    }
  for (let j = 0; j < R.length - 1; j++)
    for (let i = 0; i < ANG; i++) {
      const k = j * (ANG + 1) + i
      m.idx.push(k, k + 1, k + ANG + 2, k, k + ANG + 2, k + ANG + 1)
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
  for (let r = 42, p = 0.8; r < 760; r += p, p *= 1.03) R.push(r)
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
/** même code que la cité : r terre battue, g dallage, b ornières, a labours */
export function dessinerSol(t: Terrain, mur: number, dalle: Emprise | null, lieux: Emprise[]): PlanSol {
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
  const rond = (g: CanvasRenderingContext2D, e: Emprise, k = 1) => {
    g.beginPath()
    g.arc(e.x, e.z, e.r * k, 0, 7)
    g.fill()
  }
  const trait = (g: CanvasRenderingContext2D, p: [number, number][], l: number) => {
    g.lineWidth = l
    g.beginPath()
    p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q)))
    g.stroke()
  }
  const terre = calque((g) => {
    g.filter = 'blur(4px)'
    trait(g, CHEMIN, 4.2)
    for (const l of lieux) {
      trait(g, [[14, 1], [l.x, l.z]], 1.7)
      rond(g, l, 1.25)
    }
    g.filter = 'blur(10px)'
    // la troupe a couché l'herbe devant la porte et sur la place
    g.fillStyle = '#a4a4a4'
    rond(g, { x: 9, z: 2, r: 11 })
    g.beginPath()
    g.ellipse(45, 3, 10, 13, 0, 0, 7)
    g.fill()
    // l'herbe tient encore par îlots, à l'écart des pas
    const R = alea(77)
    g.filter = 'blur(2px)'
    for (let i = 0; i < 230; i++) {
      const a = R() * 6.28
      const q = 7 + R() * 22
      const [x, z] = [Math.cos(a) * q, Math.sin(a) * q]
      if (x > 4 && Math.abs(z) < 3.2) continue
      g.fillStyle = `rgba(0,0,0,${0.55 + R() * 0.45})`
      g.beginPath()
      g.ellipse(x, z, 0.6 + R() * 2.1, 0.4 + R() * 1.2, R() * 3, 0, 7)
      g.fill()
    }
    // et entre les roues, là où nul sabot ne passe
    g.strokeStyle = 'rgba(0,0,0,.75)'
    g.setLineDash([2.6, 1.1, 4.2, 1.9])
    trait(g, CHEMIN, 0.5)
    g.setLineDash([])
    g.filter = 'blur(10px)'
    if (mur > 0) {
      g.strokeStyle = '#888'
      g.lineWidth = 2.4
      g.beginPath()
      g.arc(0, 0, 30.5, 0, 7)
      g.stroke()
    }
  })
  const dalles = calque((g) => {
    if (!dalle) return
    g.filter = 'blur(1.5px)'
    rond(g, dalle)
    trait(g, CHEMIN.slice(5), 3)
  })
  // les roues ont creusé deux sillons jusqu'à la place, puis vers chaque bâtisse
  const ornieres = calque((g) => {
    g.filter = 'blur(1px)'
    for (const s of [-0.75, 0.75]) {
      trait(g, CHEMIN.map(([x, z]) => [x, z + s]), 0.46)
      lieux.forEach((l, i) => l.r < 1.9 || i % 2 || trait(g, [[13, 1 + s], [l.x * 0.6 + 6, l.z * 0.45 + s], [l.x, l.z + s]], 0.36))
    }
  })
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
