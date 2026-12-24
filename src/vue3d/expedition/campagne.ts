import { alea } from '../../components/map/alea'
import { PAYS_PX, PAYS_U } from '../lointains'
import { bruit } from '../maths'
import type { Liste } from '../voirie'
import { auLarge, CHEMIN, lit, type Terrain } from './site'

/*
 * LE PAYS NOURRICIER. Un village sans champs est un campement : passé la
 * place, la terre est partagée depuis toujours, blés, guérets, vignes et
 * oliveraies à la queue leu leu, avec un arbre aux coins et la route qui file
 * vers l'arrière-pays. Rien ici n'est à portée de main : cela se peint sur le
 * sol, comme chez nous (`peindrePays` de lointains.ts), et ne coûte pas un sommet.
 */
type P2 = [number, number]
interface Parcelle {
  p: P2[]
  c: 'ble' | 'labour' | 'vigne' | 'olive'
  ton: number
}
const COINS: P2[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
/** au plus près, la parcelle ne mord pas sur les prés que l'on foule : le sol de l'horizon commence là */
const DEPUIS = 101
const JUSQUA = 236

const deja = new Map<Terrain, Parcelle[]>()
export function parcelles(t: Terrain): Parcelle[] {
  const q = deja.get(t)
  if (q) return q
  const l: Parcelle[] = []
  const R = alea(1240 + t.length)
  if (t !== 'ile')
    // des finages : dans chacun, tout le monde laboure dans le même sens
    for (let i = 0; i < 38; i++) {
      const [a, r] = [i * 2.39996 + R() * 0.5, DEPUIS + 13 + ((i + 0.5) / 38) ** 0.8 * (JUSQUA - DEPUIS - 20)]
      const [cx, cz, u] = [Math.cos(a) * r, Math.sin(a) * r, R() * 3.14]
      const [c, s] = [Math.cos(u), Math.sin(u)]
      const large = 19 + R() * 8
      for (let j = -1; j <= 1; j++) {
        // des lanières étroites et longues : c'est l'araire qui veut cela, il tourne mal
        let v = -31 + R() * 8
        while (v < 27) {
          const h = 6 + R() * 7
          const [mx, mz] = [(j + (bruit(v * 0.1, i) - 0.5) * 0.3) * (large + 1.5), v + h / 2]
          v += h + 1.3
          const p = COINS.map(([x, z]): P2 => {
            const [e, f] = [mx + (x * large) / 2, mz + (z * h) / 2]
            const g = (bruit(e * 0.05 + i, f * 0.05) - 0.5) * 5
            return [cx + (e + g) * c + (f - g) * s, cz - (e + g) * s + (f - g) * c]
          })
          const y = p.map(([x, z]) => lit(t, x, z))
          const bas = Math.min(...y)
          if (R() < 0.1 || Math.max(...y) - bas > (t === 'colline' ? 5 : 3.6) || bas > 13) continue
          if (p.some(([x, z]) => Math.hypot(x, z) < DEPUIS || Math.hypot(x, z) > JUSQUA + 16 || auLarge(t, x, z) > -9)) continue
          // l'arrière-pays a sa route ; on ne la laboure pas
          if (p.some(([x, z]) => x > 96 && Math.abs(z - versFond(x)) < 5)) continue
          if (l.some((o) => Math.hypot(o.p[0][0] + o.p[2][0] - p[0][0] - p[2][0], o.p[0][1] + o.p[2][1] - p[0][1] - p[2][1]) / 2 < 13)) continue
          const k = R()
          l.push({ p, c: k < 0.46 ? 'ble' : k < 0.66 ? 'labour' : k < 0.84 ? 'vigne' : 'olive', ton: 0.74 + R() * 0.26 })
        }
      }
    }
  deja.set(t, l)
  return l
}
/** d'où l'on est venu, passé le camp */
const versFond = (x: number): number => 26 + (x - 112) * 0.2 + Math.sin(x * 0.035) * 9 - Math.sin(112 * 0.035) * 9

/** le point (u, v) de la parcelle, de 0 à 1 dans les deux sens */
const dans = ({ p }: Parcelle, u: number, v: number): P2 => [0, 1].map((k) => (p[0][k] * (1 - u) + p[1][k] * u) * (1 - v) + (p[3][k] * (1 - u) + p[2][k] * u) * v) as P2

/** r les blés, g la terre nue, b l'ombre sous les arbres ; les teintes sont celles que FS_SOL attend, voir lointains.ts */
export function peindrePays(t: Terrain): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = PAYS_PX
  const g = c.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, PAYS_PX, PAYS_PX)
  const k = PAYS_PX / PAYS_U
  g.setTransform(k, 0, 0, k, PAYS_PX / 2, PAYS_PX / 2)
  g.globalCompositeOperation = 'lighter'
  g.lineCap = g.lineJoin = 'round'
  const rvb = (r: number, v: number, b: number) => `rgb(${r | 0},${v | 0},${b | 0})`
  const R = alea(98)
  for (const q of parcelles(t)) {
    const [r, v] = ({ ble: [170, 0], labour: [0, 176], vigne: [0, 50], olive: [0, 74] } as const)[q.c]
    g.beginPath()
    q.p.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)))
    g.closePath()
    g.fillStyle = rvb(r * q.ton, v * q.ton, 0)
    g.fill()
    const n = Math.round(Math.hypot(q.p[3][0] - q.p[0][0], q.p[3][1] - q.p[0][1]) / (q.c === 'vigne' ? 2.1 : q.c === 'olive' ? 5 : 1.7))
    g.lineWidth = q.c === 'olive' ? 1.6 : 0.8
    for (let i = 0; i < n; i++) {
      const s = 0.6 + R() * 0.4
      g.strokeStyle = q.c === 'ble' ? rvb(66 * s, 10 * s, 0) : q.c === 'vigne' ? rvb(0, 96 * s, 0) : q.c === 'olive' ? rvb(20 * s, 34 * s, 0) : rvb(0, 62 * s, 22 * s)
      g.beginPath()
      g.moveTo(...dans(q, 0.02, (i + 0.5) / n))
      g.lineTo(...dans(q, 0.98, (i + 0.5) / n))
      g.stroke()
    }
  }
  // la route continue sans nous
  if (t !== 'ile')
    for (const [l, v] of [[3.6, 70], [2.1, 190]]) {
      g.strokeStyle = rvb(0, v, 0)
      g.lineWidth = l
      g.beginPath()
      g.moveTo(...CHEMIN[1])
      g.lineTo(...CHEMIN[0])
      for (let x = 116; x < 262; x += 4) if (auLarge(t, x, versFond(x)) < -4) g.lineTo(x, versFond(x))
      g.stroke()
    }
  // le soleil est au sud : l'ombre d'un arbre glisse au nord de son pied
  g.fillStyle = rvb(0, 0, 150)
  g.beginPath()
  for (const [x, z, e] of vergers(t)) {
    g.moveTo(x + 2, z - 0.8)
    g.ellipse(x, z - 0.8, 2 * e, 1.5 * e, 0, 0, 7)
  }
  g.fill()
  return c
}

const rangs = new Map<Terrain, [number, number, number, string][]>()
/** les oliviers en quinconce, et l'arbre que l'on a laissé au coin du champ pour la sieste */
function vergers(t: Terrain): [x: number, z: number, k: number, e: string][] {
  const q = rangs.get(t)
  if (q) return q
  const R = alea(77 + t.length)
  const l: [number, number, number, string][] = []
  for (const p of parcelles(t)) {
    if (p.c === 'olive')
      for (let v = 0.12; v < 0.95; v += 0.36)
        for (let u = 0.1; u < 0.95; u += 0.3) if (R() > 0.14) l.push([...dans(p, u + (R() - 0.5) * 0.06, v + (R() - 0.5) * 0.06), 0.8 + R() * 0.3, 'olivier'])
    if (p.c !== 'olive' && R() < 0.5) l.push([...dans(p, R() < 0.5 ? -0.03 : 1.03, R()), 0.85 + R() * 0.5, R() < 0.45 ? 'chene' : R() < 0.5 ? 'cypres' : 'olivier'])
  }
  rangs.set(t, l)
  return l
}
/** met ces arbres-là en terre ; de si loin, ils n'ont que leur modèle d'horizon : voir `modeler` */
export function boiser(l: Record<string, Liste>, t: Terrain): void {
  const R = alea(5 + t.length)
  for (const [x, z, k, e] of vergers(t)) {
    const u = 0.88 + R() * 0.22
    ;(l[e] ??= []).push(x, lit(t, x, z) - 0.04, z, R() * 6.28, u, u, u * (0.93 + R() * 0.12), k, R() * 6.28, 0, 0, 0)
  }
}
