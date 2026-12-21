import { C, MAT, Maillage, OS, type Teinte } from './maillage'
import type { V3 } from './maths'

/*
 * LE TRAVAIL SE VOIT. Un ouvrier parcourt une boucle d'étapes : il va, fait son
 * geste avec son outil, repart avec sa charge. Tout se déduit de l'heure : rien
 * à mémoriser, donc rien à réparer quand un poste se libère.
 */
export const GESTE = {
  REPOS: 0,
  /** un bras qui frappe : marteau, ciseau */
  FRAPPER: 1,
  /** à deux mains par-dessus l'épaule : pioche, hache, houe */
  ABATTRE: 2,
  /** va-et-vient à deux mains : scie, soufflet, cordage, rame */
  TIRER: 3,
  /** les deux bras devant, chargés */
  PORTER: -1,
} as const

export const OUTILS = ['marteau', 'pioche', 'hache', 'scie', 'houe', 'faucille', 'pinces', 'bloc', 'buche', 'gerbe', 'sac', 'amphore', 'lingots', 'caisse', 'taille', 'forgeage', 'soufflet', 'levier', 'planches', 'traineau', 'traineauVide'] as const
export type Outil = (typeof OUTILS)[number]

export interface Etape {
  p: V3
  lacet: number
  duree: number
  geste: number
  outil: Outil | null
  charge: Outil | null
}
export type Tache = Etape[]

export interface Pose {
  p: V3
  lacet: number
  marche: number
  geste: number
  outil: Outil | null
}
const PAS_V = 1.25
/** l'ampleur du pas qui couvre `v` unités par seconde sans que le pied glisse */
export const foulee = (v: number): number => (Math.sqrt(0.16 + 1.42 * v) - 0.4) / 2

/** où en est l'ouvrier à l'instant `t` de sa boucle */
export function poseDe(tache: Tache, t: number): Pose {
  const n = tache.length
  const trajet = (i: number) => {
    const a = tache[i].p
    const b = tache[(i + 1) % n].p
    return n < 2 ? 0 : Math.hypot(b[0] - a[0], b[2] - a[2]) / PAS_V
  }
  let total = 0
  for (let i = 0; i < n; i++) total += tache[i].duree + trajet(i)
  let r = total > 0 ? ((t % total) + total) % total : 0
  for (let i = 0; i < n; i++) {
    const e = tache[i]
    if (r < e.duree || total === 0) return { p: e.p, lacet: e.lacet, marche: 0, geste: e.geste, outil: e.outil }
    r -= e.duree
    const d = trajet(i)
    if (r < d) {
      const b = tache[(i + 1) % n].p
      const u = r / d
      return {
        p: [e.p[0] + (b[0] - e.p[0]) * u, e.p[1] + (b[1] - e.p[1]) * u, e.p[2] + (b[2] - e.p[2]) * u],
        lacet: Math.atan2(b[0] - e.p[0], b[2] - e.p[2]),
        marche: foulee(PAS_V),
        geste: e.charge ? GESTE.PORTER : GESTE.REPOS,
        outil: e.charge,
      }
    }
    r -= d
  }
  const e = tache[0]
  return { p: e.p, lacet: e.lacet, marche: 0, geste: e.geste, outil: e.outil }
}

/** du métal rouge : la matière du feu, prise loin de son cœur, luit même en plein jour */
export function braise(m: Maillage, x: number, y: number, z: number, w: number, h: number, d: number, coeur = 0.6): void {
  const [a, b, c] = [w / 2, h / 2, d / 2]
  const uv: [number, number][] = [[coeur, 0], [coeur, 0], [coeur, 0], [coeur, 0]]
  const f = (q: [V3, V3, V3, V3], n: V3) => m.panneau(q, uv, n, MAT.FEU, C.or)
  f([[x - a, y + b, z + c], [x + a, y + b, z + c], [x + a, y + b, z - c], [x - a, y + b, z - c]], [0, 1, 0])
  f([[x - a, y - b, z - c], [x + a, y - b, z - c], [x + a, y - b, z + c], [x - a, y - b, z + c]], [0, -1, 0])
  for (const s of [-1, 1]) {
    f([[x - a, y - b, z + s * c], [x + a, y - b, z + s * c], [x + a, y + b, z + s * c], [x - a, y + b, z + s * c]], [0, 0, s])
    f([[x + s * a, y - b, z - c], [x + s * a, y - b, z + c], [x + s * a, y + b, z + c], [x + s * a, y + b, z - c]], [s, 0, 0])
  }
}

/**
 * Un outil se pose au même endroit et avec la même animation que son porteur :
 * il est modelé dans la main droite (0.212, 0.516, 0.085) et suit l'os du bras.
 * Une charge, elle, tient devant la poitrine.
 */
export function modelerOutil(o: Outil): Maillage {
  const m = new Maillage(9)
  const X = 0.212
  const Y = 0.516
  const Z = 0.085
  const manche = (l: number, r = 0.013) => m.poutre([X, Y - 0.05, Z - 0.09], [X, Y + 0.02, Z + l], r, MAT.BOIS, C.boisClair, 6)
  // mains levées devant soi (TIRER, PORTER), l'avant du corps est dans le prolongement
  // du bras : `d` s'éloigne vers l'avant, `h` monte
  const bras = (x: number, d: number, h = 0): V3 => [x, Y - d * 0.867 + h * 0.5, Z + d * 0.5 + h * 0.867]
  const barre = () => m.poutre([-X - 0.05, Y, Z], [X + 0.05, Y, Z], 0.02, MAT.BOIS, C.boisClair, 7)
  /** une planche dans ce repère, de `d0` à `d1` */
  const ruban = (d0: number, d1: number, ep: number, l: number, mat: number, t: Teinte, h = 0) => {
    const [a, b] = [l / 2, ep / 2]
    const p = (x: number, d: number, k: number) => bras(x * a, d, h + k * b)
    m.quad(p(-1, d1, 1), p(-1, d0, 1), p(1, d0, 1), p(1, d1, 1), mat, t)
    m.quad(p(1, d1, -1), p(1, d0, -1), p(-1, d0, -1), p(-1, d1, -1), mat, t)
    for (const s of [-1, 1]) m.quad(p(s, s > 0 ? d0 : d1, -1), p(s, s > 0 ? d1 : d0, -1), p(s, s > 0 ? d1 : d0, 1), p(s, s > 0 ? d0 : d1, 1), mat, t)
    m.quad(p(1, d1, -1), p(-1, d1, -1), p(-1, d1, 1), p(1, d1, 1), mat, t)
  }
  m.os = OS.BRAS_D
  switch (o) {
    case 'marteau':
      manche(0.22)
      m.boite(X, Y - 0.03, Z + 0.22, 0.05, 0.13, 0.06, MAT.BRONZE, C.pierreSombre)
      break
    case 'pioche':
      manche(0.5, 0.016)
      m.poutre([X, Y + 0.02, Z + 0.48], [X, Y - 0.17, Z + 0.42], 0.022, MAT.BRONZE, C.bronze, 6, 0.004)
      m.poutre([X, Y + 0.02, Z + 0.48], [X, Y + 0.2, Z + 0.43], 0.022, MAT.BRONZE, C.bronze, 6, 0.004)
      break
    case 'hache':
      manche(0.42, 0.015)
      m.boite(X, Y - 0.12, Z + 0.38, 0.022, 0.17, 0.11, MAT.BRONZE, C.bronze)
      break
    case 'houe':
      manche(0.55, 0.014)
      m.boite(X, Y - 0.13, Z + 0.53, 0.13, 0.16, 0.018, MAT.BRONZE, C.bronze)
      break
    case 'scie':
      // tenue à deux mains : la lame part du milieu de la poignée
      barre()
      ruban(0, 0.47, 0.055, 0.012, MAT.BRONZE, C.pierreClaire)
      for (let i = 0; i < 9; i++) m.poutre(bras(0, 0.06 + i * 0.045, -0.05), bras(0, 0.075 + i * 0.045, -0.085), 0.012, MAT.BRONZE, C.pierreClaire, 3, 0.001)
      break
    case 'faucille':
      manche(0.06, 0.014)
      for (let i = 0; i < 7; i++) m.poutre([X + Math.sin(i * 0.4) * 0.12 - 0.02, Y + 0.02, Z + 0.06 + (1 - Math.cos(i * 0.4)) * 0.12], [X + Math.sin(i * 0.4 + 0.4) * 0.12 - 0.02, Y + 0.02, Z + 0.06 + (1 - Math.cos(i * 0.4 + 0.4)) * 0.12], 0.011, MAT.BRONZE, C.bronze, 5)
      break
    case 'pinces':
      // le bout plonge un peu : il va au feu et au baquet, pas au-dessus
      for (const s of [-1, 1]) m.poutre([X + s * 0.014, Y, Z - 0.05], [X - s * 0.018, Y - 0.1, Z + 0.32], 0.009, MAT.BRONZE, C.pierreSombre, 5)
      braise(m, X, Y - 0.115, Z + 0.36, 0.045, 0.035, 0.14)
      break
    case 'taille':
    case 'forgeage': {
      // la droite frappe ce que la gauche tient : ciseau du tailleur, pinces du forgeron
      const forge = o === 'forgeage'
      m.poutre([X, Y - 0.02, Z - 0.09], [0.12, Y + 0.02, Z + 0.29], 0.014, MAT.BOIS, C.boisClair, 6)
      if (forge) m.boite(0.12, Y - 0.055, Z + 0.29, 0.075, 0.15, 0.085, MAT.BRONZE, C.pierreSombre, true)
      else m.poutre([0.12, Y - 0.07, Z + 0.29], [0.12, Y + 0.1, Z + 0.29], 0.055, MAT.BOIS, C.bois, 8)
      m.os = OS.BRAS_G
      if (forge) {
        for (const s of [-1, 1]) m.poutre([-X, Y + s * 0.014, Z - 0.06], [0.03, Y + 0.02 - s * 0.012, Z + 0.27], 0.009, MAT.BRONZE, C.pierreSombre, 5)
        braise(m, 0.1, Y + 0.022, Z + 0.3, 0.2, 0.03, 0.05)
      } else m.poutre([-X + 0.02, Y + 0.09, Z], [0.09, Y - 0.02, Z + 0.27], 0.014, MAT.BRONZE, C.pierreSombre, 6, 0.007)
      break
    }
    case 'soufflet':
      // le plateau mobile et son cuir ; la caisse, elle, est bâtie avec la forge
      barre()
      ruban(0.04, 0.5, 0.02, 0.46, MAT.BOIS, C.boisClair)
      for (let i = 0; i < 3; i++) ruban(0.08, 0.47, 0.03, 0.4 - (i % 2) * 0.05, MAT.TISSU, C.boisSombre, -0.055 - i * 0.06)
      break
    case 'levier':
      barre()
      for (const s of [-1, 1]) m.poutre(bras(s * 0.13, 0), bras(s * 0.13, 0.24), 0.02, MAT.BOIS, C.bois, 6)
      break
    default:
      m.os = OS.AUCUN
      if (o === 'planches') for (let i = 0; i < 3; i++) m.boite((i % 2) * 0.05, 0.62 + i * 0.05, 0.31, 1.5, 0.042, 0.22, MAT.BOIS, i % 2 ? C.boisClair : [206, 170, 118], true)
      if (o === 'traineau' || o === 'traineauVide') {
        // poussé devant soi : les mains tombent sur la traverse
        for (const s of [-1, 1]) {
          m.poutre([s * 0.3, 0.07, 0.45], [s * 0.3, 0.07, 1.5], 0.06, MAT.BOIS, C.bois, 7)
          m.poutre([s * 0.3, 0.07, 1.5], [s * 0.3, 0.24, 1.68], 0.055, MAT.BOIS, C.bois, 7)
          m.poutre([s * 0.3, 0.1, 0.62], [s * 0.24, 0.72, 0.36], 0.028, MAT.BOIS, C.boisClair, 6)
        }
        m.poutre([-0.32, 0.71, 0.36], [0.32, 0.71, 0.36], 0.026, MAT.BOIS, C.boisClair, 6)
        for (let i = 0; i < 4; i++) m.boite(0, 0.12, 0.62 + i * 0.25, 0.78, 0.06, 0.14, MAT.BOIS, C.boisClair, true)
        if (o === 'traineau') {
          m.boite(0, 0.18, 1, 0.68, 0.44, 0.84, MAT.MARBRE, C.pierreClaire, true)
          for (const z of [0.75, 1.25]) {
            m.boite(0, 0.17, z, 0.705, 0.465, 0.03, MAT.UNI, C.boisClair)
          }
        }
      }
      if (o === 'bloc') m.boite(0, 0.62, 0.3, 0.38, 0.24, 0.26, MAT.MARBRE, C.pierreClaire, true)
      if (o === 'caisse') {
        m.boite(0, 0.6, 0.31, 0.38, 0.28, 0.28, MAT.BOIS, C.boisClair, true)
        m.boite(0, 0.72, 0.31, 0.4, 0.05, 0.3, MAT.BOIS, C.boisSombre)
      }
      if (o === 'buche') for (const [y, z] of [[0.66, 0.24], [0.66, 0.36], [0.76, 0.3]]) m.poutre([-0.42, y, z], [0.42, y, z], 0.06, MAT.BOIS, C.bois, 8)
      if (o === 'sac') m.sphere(0, 0.72, 0.3, 0.19, MAT.ENDUIT, C.stucOcre, 10, 0.15)
      if (o === 'gerbe') {
        for (let i = 0; i < 16; i++) m.poutre([-0.3, 0.7 + Math.sin(i) * 0.05, 0.3 + Math.cos(i) * 0.05], [0.34, 0.72 + Math.sin(i) * 0.11, 0.3 + Math.cos(i) * 0.11], 0.012, MAT.UNI, [214, 172, 84], 4)
        m.poutre([-0.03, 0.7, 0.3], [0.03, 0.7, 0.3], 0.075, MAT.UNI, C.boisClair, 8)
      }
      if (o === 'amphore') m.tour(0, 0.5, 0.29, [[0.05, 0], [0.13, 0.16], [0.14, 0.24], [0.06, 0.36], [0.055, 0.42], [0.08, 0.44], [0, 0.44]], 12, MAT.UNI, C.argile)
      if (o === 'lingots') for (let i = 0; i < 3; i++) m.boite((i % 2) * 0.05 - 0.02, 0.64 + i * 0.055, 0.29, 0.34, 0.05, 0.17, MAT.BRONZE, C.bronze, true)
  }
  m.os = 0
  return m
}
