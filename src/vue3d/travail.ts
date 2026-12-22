import { OEUVRE, SQUELETTE } from './animation'
import { C, MAT, Maillage, OS, type Teinte } from './maillage'
import type { V3 } from './maths'
import { tube } from './personnages'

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
  /** le geste du corps entier, tel que le shader le lit ; 0 quand rien n'occupe les mains */
  corps: number
  /** de 0 (les bras retombent) à 1 (tout à l'ouvrage) */
  engage: number
  /** où en est la foulée, en radians, comptée depuis le départ */
  foulee: number
}
const PAS_V = 1.25
/** l'ampleur du pas qui couvre `v` unités par seconde sans que le pied glisse */
export const foulee = (v: number): number => (Math.sqrt(0.16 + 1.42 * v) - 0.4) / 2
/** de combien la foulée avance par seconde à cette allure ; le shader compte pareil */
export const cadence = (marche: number): number => 7.5 * (0.4 + marche)

/** ce qui se porte à l'épaule ou au poing, et qu'on ne ramasse donc pas à deux bras */
const MANCHES: readonly (Outil | null)[] = ['marteau', 'pioche', 'hache', 'scie', 'houe', 'faucille', 'pinces', 'taille', 'forgeage']
const TRAINEAUX: readonly (Outil | null)[] = ['traineau', 'traineauVide']
/** secondes que prend un cycle de chaque ouvrage */
const DUREES: Record<number, number> = {
  [OEUVRE.FRAPPER]: 0.9, [OEUVRE.FORGER]: 1, [OEUVRE.TAILLER]: 0.85, [OEUVRE.PIOCHER]: 1.75, [OEUVRE.FENDRE]: 1.65, [OEUVRE.BINER]: 1.9,
  [OEUVRE.SCIER]: 1.5, [OEUVRE.SOUFFLER]: 1.9, [OEUVRE.TREUIL]: 2.2, [OEUVRE.HALER]: 1.7, [OEUVRE.FAUCHER]: 1.5, [OEUVRE.REMUER]: 2.3, [OEUVRE.TREMPER]: 2.4, [OEUVRE.RAVAUDER]: 1.2,
}
/** quel mouvement ce geste demande, selon ce que l'on tient ; null : les mains sont libres */
export function gestuelle(geste: number, outil: Outil | null): number | null {
  if (TRAINEAUX.includes(outil)) return OEUVRE.POUSSER
  if (geste === GESTE.PORTER) return outil === 'pioche' || outil === 'hache' || outil === 'houe' ? OEUVRE.EPAULER : MANCHES.includes(outil) ? null : OEUVRE.PORTER
  if (geste === GESTE.REPOS) return outil && !MANCHES.includes(outil) ? OEUVRE.PORTER : null
  if (outil === 'faucille') return OEUVRE.FAUCHER
  if (outil === 'pinces') return geste < 0.2 ? OEUVRE.TREMPER : OEUVRE.REMUER
  if (outil === 'forgeage') return OEUVRE.FORGER
  if (outil === 'taille') return OEUVRE.TAILLER
  if (geste === GESTE.ABATTRE) return outil === 'hache' ? OEUVRE.FENDRE : outil === 'houe' ? OEUVRE.BINER : OEUVRE.PIOCHER
  if (geste === GESTE.TIRER) return outil === 'scie' ? OEUVRE.SCIER : outil === 'soufflet' ? OEUVRE.SOUFFLER : outil === 'levier' ? OEUVRE.TREUIL : OEUVRE.HALER
  if (!outil) return geste > 0.4 && geste < 1 ? OEUVRE.RAVAUDER : OEUVRE.PARLER
  return OEUVRE.FRAPPER
}
const code = (o: number, u = 0): number => 20 + o + Math.max(0, Math.min(0.995, u))

/** le plan d'une boucle : quand chaque étape commence, quand on se met en route */
interface Trajet {
  /** début de l'étape, puis du trajet qui la suit */
  t0: number
  t1: number
  d: number
  duree: number
  cap: number
  /** on part de l'arrêt, on finit à l'arrêt */
  elan: boolean
  frein: boolean
  v: number
  foulee: number
}
const PLANS = new WeakMap<Tache, { total: number; l: Trajet[] }>()
/** mise en route et arrêt : une demi-foulée */
const RAMPE = 0.4
/** la foulée accumulée au bout de `t` secondes d'accélération jusqu'à `v` */
const elancer = (v: number, t: number): number => {
  const a = (1.42 * v) / RAMPE
  return 7.5 * (0.2 * t + ((0.16 + a * t) ** 1.5 - 0.064) / (3 * a))
}
function plan(tache: Tache): { total: number; l: Trajet[] } {
  const deja = PLANS.get(tache)
  if (deja) return deja
  const n = tache.length
  let t = 0
  const l = tache.map((e, i): Trajet => {
    const b = tache[(i + 1) % n]
    const d = n < 2 ? 0 : Math.hypot(b.p[0] - e.p[0], b.p[2] - e.p[2])
    const duree = d / PAS_V
    const court = duree < RAMPE * 2.2
    const elan = e.duree > 0 && !court
    const frein = b.duree > 0 && !court
    const t0 = t
    t += e.duree + duree
    return { t0, t1: t0 + e.duree, d, duree, cap: Math.atan2(b.p[0] - e.p[0], b.p[2] - e.p[2]), elan, frein, v: duree ? d / (duree - ((elan ? 1 : 0) + (frein ? 1 : 0)) * RAMPE * 0.5) : 0, foulee: 0 }
  })
  // au passage d'un angle, la foulée continue : on la compte depuis le dernier arrêt
  const depart = Math.max(0, tache.findIndex((e) => e.duree > 0))
  let f = 0
  for (let k = 0; k < n; k++) {
    const i = (depart + k) % n
    if (tache[i].duree > 0) f = 0
    l[i].foulee = f
    const s = l[i]
    f += (s.elan ? elancer(s.v, RAMPE) : 0) + (s.frein ? elancer(s.v, RAMPE) : 0) + cadence(foulee(s.v)) * Math.max(0, s.duree - ((s.elan ? 1 : 0) + (s.frein ? 1 : 0)) * RAMPE)
  }
  const p = { total: t, l }
  PLANS.set(tache, p)
  return p
}
const virer = (a: number, b: number, u: number): number => {
  const t = Math.max(0, Math.min(1, u))
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t * t * (3 - 2 * t)
}

/**
 * Où en est l'ouvrier à l'instant `t` de sa boucle. `heure` est l'horloge de tous :
 * deux scieurs face à face s'y accordent, et l'un tire quand l'autre pousse.
 */
export function poseDe(tache: Tache, t: number, heure = t): Pose {
  const n = tache.length
  const { total, l } = plan(tache)
  const r = total > 0 && n > 1 ? ((t % total) + total) % total : 0
  let i = 0
  while (i < n - 1 && r >= l[i].t0 + tache[i].duree + l[i].duree) i++
  const e = tache[i]
  const s = l[i]
  const suivante = tache[(i + 1) % n]
  const avant = l[(i + n - 1) % n]
  const recu = n > 1 ? tache[(i + n - 1) % n].charge : null
  const lourd = TRAINEAUX.includes(e.charge) || TRAINEAUX.includes(recu)
  const base = { marche: 0, foulee: 0, engage: 1 }

  if (n < 2 || r < s.t1 || s.d === 0) {
    const D = e.duree
    const x = r - s.t0
    let lacet = e.lacet
    if (n > 1) {
      // on se tourne vers l'ouvrage en arrivant, vers la route en partant ; un traîneau vire large
      const v = Math.min(lourd ? 1.9 : 0.5, D * 0.4)
      if (avant.d > 0 && x < v) lacet = virer(avant.cap, e.lacet, x / v)
      else if (s.d > 0 && x > D - v) lacet = virer(e.lacet, s.cap, (x - D + v) / v)
    }
    const lot = (o: Outil | null) => o !== null && !MANCHES.includes(o) && !TRAINEAUX.includes(o)
    const pose = lot(recu) && recu !== e.charge && D > 0.5
    const prend = lot(e.charge) && recu !== e.charge && D > 0.5
    const partage = pose && prend ? 0.5 : 1
    const tq = pose ? Math.min(1.7, D * partage) : 0
    const tp = prend ? Math.min(1.7, D * partage) : 0
    if (pose && x < tq) {
      const u = 1 - x / tq
      return { ...base, p: e.p, lacet, geste: GESTE.PORTER, outil: u > 0.5 ? recu : null, corps: code(OEUVRE.PRENDRE, u) }
    }
    if (prend && x > D - tp) {
      const u = (x - D + tp) / tp
      return { ...base, p: e.p, lacet, geste: GESTE.PORTER, outil: u > 0.5 ? e.charge : null, corps: code(OEUVRE.PRENDRE, u) }
    }
    if (lourd) {
      // au milieu de la halte, le bloc est chargé, ou déchargé
      const o = x < D * 0.42 ? recu : e.charge
      return { ...base, p: e.p, lacet, geste: GESTE.PORTER, outil: o, corps: code(OEUVRE.POUSSER) }
    }
    // la charge est à terre : il n'a plus rien dans les mains
    const outil = pose && e.outil === recu ? null : e.outil
    const o = outil || !e.outil ? gestuelle(e.geste, outil) : null
    // l'engagement nul garde le poing fermé sur ce qu'il tient
    if (o === null) return { ...base, p: e.p, lacet, geste: e.geste, outil, corps: 0, engage: outil ? 0 : 1 }
    const T = DUREES[o] ?? 4
    // le geste part de l'arrêt et y revient : il tombe juste, d'un nombre entier de coups
    const [a, b] = [tq + (n > 1 ? 0.3 : 0), D - tp - (n > 1 ? 0.3 : 0)]
    const coups = Math.max(1, Math.round((b - a) / T))
    let u = n < 2 ? heure / T : ((x - a) / Math.max(0.1, b - a)) * coups
    if (o === OEUVRE.SCIER) u = heure / T + (Math.sin(e.lacet) * 0.83 + Math.cos(e.lacet) * 0.56 > 0 ? 0.5 : 0)
    if (n > 1 && o !== OEUVRE.SCIER && (x < a || x > b)) u = 0
    const engage = n < 2 ? 1 : Math.min(1, Math.max(0, (x - tq) / 0.45), Math.max(0, (D - tp - x) / 0.45))
    return { ...base, p: e.p, lacet, geste: e.geste, outil, corps: code(o, ((u % 1) + 1) % 1), engage: engage * engage * (3 - 2 * engage) }
  }

  // en route : on s'élance, on va d'un pas égal, on ralentit
  const x = r - s.t1
  const reste = s.duree - x
  const { v } = s
  const vi = v * Math.min(1, s.elan ? x / RAMPE : 1, s.frein ? reste / RAMPE : 1)
  const [xa, xb] = [s.elan ? RAMPE : 0, s.frein ? RAMPE : 0]
  const fait = x < xa ? (v * x * x) / (2 * RAMPE) : reste < xb ? s.d - (v * reste * reste) / (2 * RAMPE) : (v * xa) / 2 + v * (x - xa)
  const pas = s.foulee + (x < xa ? elancer(v, x) : (xa ? elancer(v, RAMPE) : 0) + cadence(foulee(v)) * (Math.min(x, s.duree - xb) - xa) + (reste < xb ? elancer(v, RAMPE) - elancer(v, Math.max(0, reste)) : 0))
  const u = fait / s.d
  const w = lourd ? 0.9 : 0.32
  let lacet = s.cap
  if (e.duree === 0 && x < w) lacet = virer(avant.cap, s.cap, 0.5 + (0.5 * x) / w)
  else if (suivante.duree === 0 && reste < w) lacet = virer(s.cap, l[(i + 1) % n].cap, 0.5 - (0.5 * reste) / w)
  const geste = e.charge ? GESTE.PORTER : GESTE.REPOS
  const o = gestuelle(geste, e.charge)
  return {
    p: [e.p[0] + (suivante.p[0] - e.p[0]) * u, e.p[1] + (suivante.p[1] - e.p[1]) * u, e.p[2] + (suivante.p[2] - e.p[2]) * u],
    lacet, marche: foulee(vi), geste, outil: e.charge, corps: o === null ? 0 : code(o), engage: o === OEUVRE.EPAULER && s.elan ? Math.min(1, x / 0.5) : o === null && e.charge ? 0 : 1, foulee: pas,
  }
}

/** du métal rouge : la matière du feu, prise loin de son cœur, luit même en plein jour */
export function braise(m: Maillage, x: number, y: number, z: number, w: number, h: number, d: number, coeur = 0.6): void {
  const [a, b, c] = [w / 2, h / 2, d / 2]
  // à cet étage du dessin des flammes le rouge tient ; à zéro, le shader l'éteint
  const uv: [number, number][] = [0, 1, 2, 3].map(() => [coeur * 0.5, 0.26])
  const f = (q: [V3, V3, V3, V3], n: V3) => m.panneau(q, uv, n, MAT.FEU, C.or)
  f([[x - a, y + b, z + c], [x + a, y + b, z + c], [x + a, y + b, z - c], [x - a, y + b, z - c]], [0, 1, 0])
  f([[x - a, y - b, z - c], [x + a, y - b, z - c], [x + a, y - b, z + c], [x - a, y - b, z + c]], [0, -1, 0])
  for (const s of [-1, 1]) {
    f([[x - a, y - b, z + s * c], [x + a, y - b, z + s * c], [x + a, y + b, z + s * c], [x - a, y + b, z + s * c]], [0, 0, s])
    f([[x + s * a, y - b, z - c], [x + s * a, y - b, z + c], [x + s * a, y + b, z + c], [x + s * a, y + b, z - c]], [s, 0, 0])
  }
}

/**
 * Un outil se pose au même endroit et avec la même animation que son porteur. Il
 * est modelé autour du creux de la main droite, manche vers l'avant : à l'ouvrage
 * le shader lui donne sa course, et les deux mains le suivent. Une charge tient
 * entre les bras ; un traîneau reste au sol.
 */
export function modelerOutil(o: Outil): Maillage {
  const m = new Maillage(9)
  const [X, Y, Z] = SQUELETTE.main
  const FER: Teinte = [112, 104, 92]
  const manche = (l: number, r = 0.0125, z = -0.07) => {
    m.poutre([X, Y, Z + z], [X, Y, Z + l], r, MAT.BOIS, C.boisClair, 9, r * 0.92)
    m.sphere(X, Y, Z + z, r * 1.12, MAT.BOIS, C.boisClair, 8)
  }
  /** un pavé sans repère, d'axes quelconques dans la main : centre et demi-côtés */
  const pave = (x: number, y: number, z: number, w: number, h: number, d: number, mat: number, t: Teinte) => m.boite(X + x, Y + y - h / 2, Z + z, w, h, d, mat, t, true)
  /** une lame taillée : contour dans le plan (y, z) de l'outil, tranchant aminci */
  const lame = (c: [y: number, z: number, e: number][], mat: number, t: Teinte) => {
    const n = c.length / 2
    for (const s of [-1, 1])
      for (let i = 0; i < n - 1; i++) {
        const q = [c[i], c[i + 1], c[c.length - 2 - i], c[c.length - 1 - i]].map(([y, z, e]): V3 => [X + s * e, Y + y, Z + z])
        if (s > 0) m.quad(q[0], q[1], q[2], q[3], mat, t)
        else m.quad(q[3], q[2], q[1], q[0], mat, t)
      }
  }
  m.os = OS.OUTIL
  switch (o) {
    case 'marteau':
      manche(0.26)
      m.poutre([X, Y - 0.052, Z + 0.245], [X, Y + 0.058, Z + 0.245], 0.026, MAT.BRONZE, FER, 8, 0.022)
      m.poutre([X, Y - 0.056, Z + 0.245], [X, Y - 0.045, Z + 0.245], 0.0285, MAT.BRONZE, FER, 8)
      break
    case 'pioche':
      manche(0.5, 0.0145)
      tube(m, [[X, Y + 0.2, Z + 0.4], [X, Y + 0.1, Z + 0.465], [X, Y, Z + 0.485], [X, Y - 0.1, Z + 0.465], [X, Y - 0.2, Z + 0.4]], (u) => 0.004 + 0.021 * Math.sin(Math.PI * u) ** 0.7, 7, 14, MAT.BRONZE, C.bronze, 0.8)
      m.poutre([X, Y, Z + 0.45], [X, Y, Z + 0.515], 0.024, MAT.BRONZE, C.bronze, 9)
      break
    case 'hache':
      tube(m, [[X, Y + 0.012, Z - 0.09], [X, Y, Z], [X, Y - 0.004, Z + 0.2], [X, Y + 0.006, Z + 0.42]], (u) => 0.0145 - 0.002 * u, 8, 12, MAT.BOIS, C.boisClair)
      lame([[0.035, 0.352, 0.016], [-0.03, 0.352, 0.016], [-0.085, 0.335, 0.009], [-0.128, 0.31, 0.0008], [-0.136, 0.375, 0.0008], [-0.128, 0.442, 0.0008], [-0.085, 0.412, 0.009], [0.035, 0.405, 0.016]].map(([y, z, e]): [number, number, number] => [y, z, e]), MAT.BRONZE, C.bronze)
      m.boite(X, Y + 0.03, Z + 0.3785, 0.033, 0.012, 0.055, MAT.BRONZE, C.bronze, true)
      break
    case 'houe':
      manche(0.55, 0.0135)
      // le fer en feuille, un peu rentrant
      for (const s of [-1, 1]) {
        const q: V3[] = [[X - 0.03, Y + 0.01, Z + 0.535], [X + 0.03, Y + 0.01, Z + 0.535], [X + 0.068, Y - 0.14, Z + 0.475], [X - 0.068, Y - 0.14, Z + 0.475]]
        const [a, b, c, d] = q.map(([x, y, z]): V3 => [x, y, z + s * 0.004])
        if (s > 0) m.quad(d, c, b, a, MAT.BRONZE, C.bronze)
        else m.quad(a, b, c, d, MAT.BRONZE, C.bronze)
      }
      m.poutre([X, Y, Z + 0.505], [X, Y, Z + 0.565], 0.021, MAT.BRONZE, C.bronze, 9)
      break
    case 'scie': {
      // la moitié d'un passe-partout : poignée debout, lame qui file vers l'autre scieur
      m.poutre([X, Y - 0.085, Z], [X, Y + 0.115, Z], 0.0135, MAT.BOIS, C.boisClair, 9)
      pave(0, -0.012, 0.215, 0.006, 0.062, 0.4, MAT.BRONZE, FER)
      for (let i = 0; i < 17; i++) lame([[-0.04, 0.03 + i * 0.0225, 0.003], [-0.062, 0.041 + i * 0.0225, 0.001], [-0.04, 0.052 + i * 0.0225, 0.003], [-0.04, 0.041 + i * 0.0225, 0.003]], MAT.BRONZE, FER)
      break
    }
    case 'faucille':
      manche(0.055, 0.0125, -0.06)
      tube(m, Array.from({ length: 9 }, (_, i): V3 => [X - 0.1 + Math.cos(i * 0.36 - 0.35) * 0.115 - 0.008, Y, Z + 0.085 + Math.sin(i * 0.36 - 0.35) * 0.1]), (u) => 0.013 * (1 - 0.85 * u ** 1.5), 6, 18, MAT.BRONZE, FER, 0.22, [0, 1, 0])
      break
    case 'pinces':
      for (const s of [-1, 1]) tube(m, [[X + s * 0.016, Y, Z - 0.08], [X + s * 0.011, Y, Z + 0.05], [X, Y, Z + 0.24], [X - s * 0.018, Y, Z + 0.31], [X - s * 0.012, Y, Z + 0.37]], () => 0.0062, 6, 12, MAT.BRONZE, FER)
      braise(m, X, Y, Z + 0.4, 0.03, 0.026, 0.13)
      break
    case 'taille':
    case 'forgeage':
      // la droite frappe ce que la gauche tient : ciseau du tailleur, pinces du forgeron
      manche(o === 'forgeage' ? 0.29 : 0.25)
      if (o === 'forgeage') {
        m.poutre([X, Y - 0.055, Z + 0.268], [X, Y + 0.06, Z + 0.268], 0.031, MAT.BRONZE, FER, 4, 0.024)
        m.os = OS.OUTIL_G
        for (const s of [-1, 1]) tube(m, [[-X + s * 0.013, Y, Z - 0.08], [-X + s * 0.01, Y, Z + 0.05], [-X, Y, Z + 0.16], [-X - s * 0.014, Y, Z + 0.21], [-X - s * 0.008, Y, Z + 0.25]], () => 0.006, 6, 12, MAT.BRONZE, FER)
        braise(m, -X + 0.035, Y - 0.004, Z + 0.285, 0.2, 0.022, 0.04)
      } else {
        m.poutre([X, Y - 0.062, Z + 0.24], [X, Y + 0.062, Z + 0.24], 0.043, MAT.BOIS, C.bois, 12, 0.04)
        m.os = OS.OUTIL_G
        m.poutre([-X, Y, Z - 0.09], [-X, Y, Z + 0.15], 0.0085, MAT.BRONZE, FER, 8, 0.0075)
        m.poutre([-X, Y, Z + 0.15], [-X, Y, Z + 0.2], 0.0075, MAT.BRONZE, FER, 6, 0.002)
      }
      break
    case 'soufflet':
      // le plateau mobile et son cuir ; la caisse, elle, est bâtie avec la forge
      m.poutre([X - 0.24, Y, Z], [X + 0.24, Y, Z], 0.0145, MAT.BOIS, C.boisClair, 8)
      pave(0, -0.004, 0.27, 0.44, 0.02, 0.48, MAT.BOIS, C.boisClair)
      for (let i = 0; i < 4; i++) pave(0, -0.03 - i * 0.034, 0.285, 0.4 - (i % 2) * 0.05, 0.026, 0.42 - (i % 2) * 0.04, MAT.TISSU, C.boisSombre)
      break
    case 'levier':
      m.poutre([X - 0.19, Y, Z], [X + 0.19, Y, Z], 0.0145, MAT.BOIS, C.boisClair, 8)
      for (const s of [-1, 1]) m.poutre([X + s * 0.1, Y, Z - 0.03], [X + s * 0.1, Y, Z + 0.28], 0.018, MAT.BOIS, C.bois, 8)
      break
    default:
      m.os = TRAINEAUX.includes(o) ? OS.TRAINE : OS.CHARGE
      if (o === 'planches') for (let i = 0; i < 3; i++) m.boite((i % 2) * 0.05, 0.676 + i * 0.044, 0.27, 1.5, 0.036, 0.2, MAT.BOIS, i % 2 ? C.boisClair : [206, 170, 118], true)
      if (o === 'traineau' || o === 'traineauVide') {
        // poussé devant soi : les mains tombent sur la traverse
        for (const s of [-1, 1]) {
          m.poutre([s * 0.3, 0.07, 0.45], [s * 0.3, 0.07, 1.5], 0.06, MAT.BOIS, C.bois, 9)
          m.poutre([s * 0.3, 0.07, 1.5], [s * 0.3, 0.24, 1.68], 0.055, MAT.BOIS, C.bois, 9)
          m.poutre([s * 0.3, 0.1, 0.62], [s * 0.24, 0.72, 0.36], 0.026, MAT.BOIS, C.boisClair, 7)
        }
        m.poutre([-0.32, 0.715, 0.355], [0.32, 0.715, 0.355], 0.0165, MAT.BOIS, C.boisClair, 8)
        for (let i = 0; i < 4; i++) m.boite(0, 0.12, 0.62 + i * 0.25, 0.78, 0.06, 0.14, MAT.BOIS, C.boisClair, true)
        if (o === 'traineau') {
          m.boite(0, 0.18, 1, 0.68, 0.44, 0.84, MAT.MARBRE, C.pierreClaire, true)
          for (const z of [0.75, 1.25]) m.boite(0, 0.17, z, 0.705, 0.465, 0.03, MAT.UNI, C.boisClair)
        }
      }
      if (o === 'bloc') m.boite(0, 0.6, 0.27, 0.305, 0.22, 0.24, MAT.MARBRE, C.pierreClaire, true)
      if (o === 'caisse') {
        m.boite(0, 0.585, 0.27, 0.305, 0.25, 0.25, MAT.BOIS, C.boisClair, true)
        for (const y of [0.6, 0.79]) m.boite(0, y, 0.27, 0.32, 0.03, 0.265, MAT.BOIS, C.boisSombre, true)
      }
      if (o === 'buche') for (const [y, z] of [[0.722, 0.215], [0.722, 0.325], [0.815, 0.27]]) {
        m.poutre([-0.36, y, z], [0.36, y, z], 0.054, MAT.BOIS, C.bois, 11)
        for (const s of [-1, 1]) m.poutre([s * 0.36, y, z], [s * 0.363, y, z], 0.047, MAT.UNI, C.boisClair, 11)
      }
      if (o === 'sac')
        // un sac plein, noué au col, qui s'affaisse entre les mains
        m.galbe(0, 0.575, 0.28, [[0, 0], [0.105, 0.012], [0.15, 0.08], [0.142, 0.17], [0.085, 0.245], [0.032, 0.275], [0.045, 0.305], [0, 0.31]], 18, MAT.TISSU, C.stucOcre, 0.82)
      if (o === 'gerbe') {
        for (let i = 0; i < 40; i++) {
          const [a, q] = [i * 2.4, Math.sqrt((i + 0.5) / 40)]
          const c = (x: number, r: number): V3 => [x, 0.745 + Math.sin(a) * r * q, 0.27 + Math.cos(a) * r * q]
          m.poutre(c(-0.32, 0.075), c(0, 0.05), 0.006, MAT.UNI, [206, 164, 82], 4)
          m.poutre(c(0, 0.05), c(0.3, 0.12), 0.006, MAT.UNI, [214, 172, 84], 4, 0.004)
          m.poutre(c(0.3, 0.12), c(0.4, 0.15), 0.013, MAT.UNI, [224, 184, 92], 5, 0.003)
        }
        m.poutre([-0.02, 0.745, 0.27], [0.02, 0.745, 0.27], 0.056, MAT.UNI, C.boisClair, 12)
      }
      if (o === 'amphore') {
        m.galbe(0, 0.5, 0.27, [[0.022, 0], [0.05, 0.03], [0.125, 0.18], [0.138, 0.27], [0.07, 0.36], [0.04, 0.4], [0.04, 0.46], [0.06, 0.475], [0, 0.475]], 20, MAT.UNI, C.argile)
        for (const s of [-1, 1]) tube(m, [[s * 0.042, 0.945, 0.27], [s * 0.095, 0.935, 0.27], [s * 0.1, 0.87, 0.27], [s * 0.082, 0.842, 0.27]], () => 0.011, 7, 10, MAT.UNI, C.argile)
      }
      if (o === 'lingots') for (let i = 0; i < 3; i++) m.boite((i % 2) * 0.03 - 0.015, 0.645 + i * 0.048, 0.27, 0.29, 0.042, 0.15, MAT.BRONZE, C.bronze, true)
  }
  m.os = 0
  return m
}
