import { C, hex, MAT, Maillage, type Teinte } from '../maillage'
import type { V3 } from '../maths'
import { PI, cos, sin, type Atelier, type Batir } from './commun'
import { LIEUX, parcelles, Y_EAU } from '../terrain'
import { GESTE } from '../travail'

const TERRE = hex('#6d5236')
const PAILLE = hex('#d6ac54')
/** d'un billon du potager au suivant : la place d'un homme */
const RANG = 0.7

/** une corde qui pend entre deux points */
function cordage(m: Maillage, a: V3, b: V3, creux: number, r = 0.022, n = 7): void {
  const p = (u: number): V3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - creux * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u]
  for (let i = 0; i < n; i++) m.poutre(p(i / n), p((i + 1) / n), r, MAT.UNI, C.chaume, 4)
}
/** une corde lovée au sol */
function glene(m: Maillage, x: number, y: number, z: number, r = 0.24): void {
  for (let k = 0; k < 3; k++)
    for (let i = 0; i < 12; i++) {
      const q = r - k * 0.035
      const [t, u] = [i * 0.5236, (i + 1) * 0.5236]
      m.poutre([x + cos(t) * q, y + 0.03 + k * 0.045, z + sin(t) * q], [x + cos(u) * q, y + 0.03 + k * 0.045, z + sin(u) * q], 0.028, MAT.UNI, C.chaume, 5)
    }
}
/** une gerbe debout, liée à mi-hauteur */
function gerbe(m: Maillage, x: number, z: number, k = 1): void {
  m.tour(x, 0, z, [[0.2 * k, 0], [0.09 * k, 0.42 * k], [0.21 * k, 0.8 * k], [0, 0.86 * k]], 9, MAT.CHAUME, PAILLE)
  m.tour(x, 0.38 * k, z, [[0.105 * k, 0], [0.115 * k, 0.04], [0.105 * k, 0.08 * k]], 9, MAT.UNI, C.boisClair)
}

export const ferme: Batir = (a, n) => {
  const { m } = a
  a.dans(-2.6, 0, -1.6, 0.25, () => a.maison(n >= 3 ? 4.6 : 3.4, 3, n >= 3 ? 2.5 : 1.9, { toit: n >= 3 ? MAT.TUILE : MAT.CHAUME, t: n >= 3 ? C.stuc : C.stucOcre, fen: [1.2], volet: n >= 3 ? C.vert : null, cheminee: -1, pente: 1.2 }))
  if (n >= 2)
    a.dans(-5.6, 0, 3, 1.2, () => {
      // la grange ouverte et son foin
      for (const x of [-1.8, 0, 1.8]) for (const z of [-1.2, 1.2]) m.poutre([x, 0, z], [x, 2, z], 0.1, MAT.BOIS, C.bois)
      m.boite(0, 0, -1.25, 3.8, 1.9, 0.1, MAT.BOIS, C.boisClair)
      m.toit(0, 2, 0, 3.9, 2.6, 1.1, MAT.CHAUME, C.chaume, C.boisClair, MAT.BOIS)
      m.sphere(-0.7, 0.4, -0.2, 0.9, MAT.CHAUME, C.or, 9, 0.8)
      m.sphere(0.9, 0.3, -0.3, 0.7, MAT.CHAUME, C.or, 9, 0.6)
    })
  const meule = (x: number, z: number, k: number) => m.tour(x, 0, z, [[0.75 * k, 0], [0.9 * k, 0.6 * k], [0.55 * k, 1.35 * k], [0.05, 1.8 * k]], 10, MAT.CHAUME, C.or)
  meule(1.4, -2.4, 1)
  if (n >= 2) meule(3.3, -0.95, 0.75)
  if (n >= 3) {
    // le moulin : tour chaulée, quatre voiles
    m.tour(-1.6, 0, 4.2, [[1.35, 0], [1.02, 3.8]], 16, MAT.ENDUIT, C.stuc)
    m.tour(-1.6, 3.8, 4.2, [[1.3, 0], [0.05, 1.35]], 16, MAT.CHAUME, C.chaume)
    a.dans(-1.6, 0, 4.2, 0.35, () => {
      a.porte(0, 0, 1.3, 0.7, 1.5)
      a.fenetre(0, 2.4, 1.12, 0.36, 0.4, null)
      const y = 3.55
      m.poutre([0, y, 0.6], [0, y, 1.75], 0.09, MAT.BOIS, C.boisSombre)
      for (let i = 0; i < 4; i++) {
        const t = i * (PI / 2) + 0.35
        const u: V3 = [cos(t), sin(t), 0]
        const v: V3 = [-sin(t), cos(t), 0]
        const p = (l: number, k: number): V3 => [u[0] * l + v[0] * k, y + u[1] * l + v[1] * k, 1.66]
        m.poutre(p(0, 0), p(2.5, 0), 0.045, MAT.BOIS, C.boisSombre, 5)
        m.panneau([p(0.5, 0), p(2.4, 0), p(2.4, 0.62), p(0.5, 0.42)], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 0, 1], MAT.TISSU, C.creme, [0, 0, 40, 40])
      }
    })
  }
  if (n >= 4) {
    // silos de l'âge du bronze, en ruche
    for (const [x, z] of [[-3.9, 7.5], [-2.2, 8.7]]) m.tour(x, -0.4, z, [[0.95, 0], [0.95, 0.4], [1, 1.3], [0.8, 2.1], [0.35, 2.65], [0, 2.8]], 14, MAT.ENDUIT, C.stucOcre)
    a.charrette(1.6, 3.2, 0.7, false)
  }
  a.sacs(0.6, 0.2, 4)
  a.amphore(0, 0.7)
  if (n >= 2) a.cloture([[31, 4.5], [28.5, 4.5], [28.5, -0.5], [34.5, -0.5], [34.5, 4.5], [32.4, 4.5]])
  potager(a, n)
  if (n >= 3) {
    // le gerbier, au bord du champ
    for (const [x, z, k] of [[5.9, 2.7, 1], [6.35, 2.85, 0.95], [5.5, 3, 1.05], [6, 3.2, 1], [6.5, 3.35, 0.9]]) gerbe(m, x, z, k)
  }
  moissonner(a, n)
}

/** le potager : des billons de terre meuble, dont on remonte les sillons */
function potager(a: Atelier, n: number): void {
  const { m } = a
  const rangs = n + 2
  const l = n >= 2 ? 4 : 3
  const x0 = 0.4
  for (let j = 0; j < rangs; j++) {
    const z = 5.4 + j * RANG
    m.quad([x0, -0.02, z + 0.24], [x0 + l, -0.02, z + 0.24], [x0 + l, 0.17, z], [x0, 0.17, z], MAT.ENDUIT, TERRE)
    m.quad([x0 + l, -0.02, z - 0.24], [x0, -0.02, z - 0.24], [x0, 0.17, z], [x0 + l, 0.17, z], MAT.ENDUIT, TERRE)
    m.quad([x0, -0.02, z + 0.35], [x0 + l, -0.02, z + 0.35], [x0 + l, 0.045, z + 0.24], [x0, 0.045, z + 0.24], MAT.ENDUIT, TERRE)
    // choux, fèves tuteurées, oignons
    for (let i = 0; i < l / 0.42 - 1; i++) {
      const x = x0 + 0.25 + i * 0.42
      if (j % 3 === 0) m.sphere(x, 0.22, z, 0.12, MAT.UNI, i % 2 ? C.vert : C.olivier, 7, 0.1)
      else if (j % 3 === 1) {
        m.poutre([x, 0.1, z], [x + 0.04, 0.72, z], 0.012, MAT.BOIS, C.boisClair, 4)
        for (let k = 0; k < 4; k++) m.sphere(x + cos(k * 2.4) * 0.06, 0.25 + k * 0.12, z + sin(k * 2.4) * 0.06, 0.06, MAT.UNI, C.vert, 5)
      } else for (let k = 0; k < 4; k++) m.poutre([x, 0.13, z], [x + cos(k * 1.57) * 0.07, 0.36, z + sin(k * 1.57) * 0.07], 0.014, MAT.UNI, C.olivier, 4, 0.003)
    }
  }
}

/** une étape par employé et par ouvrage, dans l'ordre où la ferme embauche */
function moissonner(a: Atelier, n: number): void {
  const f = LIEUX.ferme
  /** exécute `g` dans le repère d'une parcelle : u le long des rangs, v en travers */
  const passage = (x: number, z: number): [number, number] => {
    const [dx, dz] = [x - f.x, z - f.z]
    return [dx * cos(f.lacet) - dz * sin(f.lacet), dx * sin(f.lacet) + dz * cos(f.lacet)]
  }
  const p = parcelles(1)[0]
  const [cx, cz] = passage(p.x, p.z)
  const [N, S] = [cz - p.d / 2 - 0.12, cz + p.d / 2 + 0.1]
  const { ABATTRE, REPOS } = GESTE
  // un petit va-et-vient du bras droit : la lame reste à hauteur des tiges
  const FAUCHER = 0.5
  /** les sillons du potager, l'un après l'autre ; on pioche devant soi */
  const sillon = (j: number, sens: number): Parameters<Atelier['tache']>[number][] => {
    const z = 5.4 + RANG / 2 + j * RANG
    const X = sens > 0 ? [0.5, 1.6, 2.6] : [3.3, 2.3, 1.2]
    return X.map((x) => [x, z, (sens * PI) / 2, 5, ABATTRE, 'houe'])
  }
  const O = cx - p.w / 2
  // le premier moissonne le bord nord, face aux blés, et porte à la meule
  a.tache(
    [O + 4.4, N, 0, 7, FAUCHER, 'faucille'],
    [O + 3, N, 0, 7, FAUCHER, 'faucille'],
    [O + 1.6, N, 0, 7, FAUCHER, 'faucille', 'gerbe'],
    [2.75, -2.35, -PI / 2, 2.5, REPOS, null],
    ...(n === 1 ? ([[4.4, 0.4, 0, 0], [4, 5, 0, 0], ...sillon(0, -1), [-0.1, 5.7, 0, 0], [-0.1, 5.1, 0, 0], [4, 5, 0, 0], [5.2, 0.4, 0, 0]] as Parameters<Atelier['tache']>) : []),
  )
  if (n >= 2) a.tache(...sillon(0, 1), [4.7, 5.4 + RANG / 2, 0, 0], [4.7, 5.4 + RANG * 1.5, 0, 0], ...sillon(1, -1), [0, 5.4 + RANG * 1.5, 0, 0], [0, 5.4 + RANG / 2, 0, 0])
  if (n >= 3)
    // du gerbier à la grange, puis du moulin au grenier
    a.tache(
      [5.9, 2.05, 0, 3, REPOS, null, 'gerbe'],
      [0, 1.75, 0, 0, REPOS, null, 'gerbe'],
      [-2.9, 2.05, 0, 0, REPOS, null, 'gerbe'],
      [-3.35, 3.3, -1.95, 2.5, REPOS, null],
      [-3.35, 5.5, 0, 0],
      [-1, 6.15, 0.35 + PI, 3, REPOS, null, 'sac'],
      ...((n >= 4 ? [[-2.55, 7.2, -1.35, 2.5, REPOS, null]] : [[-3.35, 5.5, 0, 0, REPOS, null, 'sac'], [-3.5, 3.9, -1.95, 2.5, REPOS, null]]) as Parameters<Atelier['tache']>),
      [-3.35, 5.5, 0, 0],
      [-3.35, 3.2, 0, 0],
      [-2.9, 2.05, 0, 0],
      [0, 1.75, 0, 0],
    )
  if (n >= 4)
    // le second moissonneur prend le champ par le sud et garnit le gerbier
    a.tache(
      [O + 4.6, S, PI, 7, FAUCHER, 'faucille'],
      [O + 3.2, S, PI, 7, FAUCHER, 'faucille'],
      [O + 1.8, S, PI, 7, FAUCHER, 'faucille', 'gerbe'],
      [O - 0.5, S - 0.2, 0, 0, REPOS, null, 'gerbe'],
      [6.05, 3.95, PI, 2.5, REPOS, null],
      [O - 0.5, S - 0.2, 0, 0],
    )
}


export const port: Batir = (a, n) => {
  const { m } = a
  const Q = 0.35
  const fond = (x: number, z: number): V3 => [x, -4, z]
  const pierre = n >= 3
  if (!pierre) {
    // un terre-plein de moellons, et un ponton de pieux
    const l = 6 + n * 2.5
    m.boite(1, -1.4, -4, 11.2, 1.45, 2.8, MAT.MOELLON, C.pierre)
    m.boite(3.9, -2.4, -1, 5.6, 2.45, 3.4, MAT.MOELLON, C.pierre)
    m.boite(0, Q - 0.15, l / 2 - 2.2, 2, 0.15, l + 1.4, MAT.BOIS, C.boisClair, true)
    for (let i = 0; i < l / 0.42; i++) m.boite(0, Q - 0.01, -2.6 + i * 0.42, 2.06, 0.03, 0.36, MAT.BOIS, i % 3 ? C.boisClair : C.bois)
    for (let i = 0; i <= l / 1.6; i++) for (const s of [-1, 1]) m.poutre(fond(s * 0.95, -1.2 + i * 1.6), [s * 0.95, Q + (i % 2 ? 0.1 : 0.55), -1.2 + i * 1.6], 0.11, MAT.BOIS, C.bois)
    // la marche entre le ponton et le terre-plein
    m.boite(1.25, 0, -0.1, 0.5, 0.2, 1.4, MAT.BOIS, C.bois)
    m.boite(0, 0, -3.15, 1.8, 0.2, 0.5, MAT.BOIS, C.bois)
    if (n === 2) m.boite(2.6, Q - 0.15, l - 2.6, 3.4, 0.15, 1.8, MAT.BOIS, C.boisClair, true)
  } else {
    // quais de pierre et môle ; le quai s'avance jusqu'à la terre ferme
    m.boite(0, -4, 0.2, 15, 4 + Q, 7.2, MAT.PIERRE, C.pierreClaire)
    m.boite(0, Q - 0.2, 3.76, 15.1, 0.23, 0.3, MAT.PIERRE, C.pierre)
    m.boite(0, -0.6, -3.7, 6, 0.75, 0.9, MAT.PIERRE, C.pierre)
    m.boite(-6.2, -4, 7.5, 2.8, 4 + Q, 8.6, MAT.PIERRE, C.pierreClaire)
    m.boite(2.6, -4, 6.6, 2.2, 4 + Q, 6.4, MAT.PIERRE, C.pierreClaire)
    if (n >= 4) {
      // le phare
      a.dans(-6.2, Q, 11, 0, () => {
        m.boite(0, -4, 0, 4, 4, 4, MAT.PIERRE, C.pierreClaire)
        m.boite(0, 0, 0, 2.5, 3.6, 2.5, MAT.PIERRE, C.marbre)
        m.boite(0, 3.6, 0, 2.9, 0.25, 2.9, MAT.MARBRE, C.marbre)
        m.tour(0, 3.85, 0, [[1, 0], [0.85, 2.4]], 8, MAT.PIERRE, C.marbre, true)
        m.tour(0, 6.25, 0, [[1.1, 0], [1.1, 0.2], [0, 0.2]], 12, MAT.MARBRE, C.marbre)
        for (let i = 0; i < 6; i++) a.colonne(cos(i * 1.047) * 0.85, sin(i * 1.047) * 0.85, 6.45, 1.2, 0.09)
        m.tour(0, 7.65, 0, [[1.1, 0], [0.05, 0.75]], 12, MAT.TUILE, C.toit)
        a.flamme(0, 6.5, 0, 1.05, 4.5)
        a.porte(0, 0, 1.25, 0.8, 1.7)
      })
    }
  }
  const y = pierre ? Q : 0.05
  a.dans(pierre ? 1.6 : 4, y, pierre ? 0.4 : -2.4, pierre ? 0 : 0.2, () => a.maison(pierre ? 6 : 3.4, 2.8, 2.3, { toit: n >= 2 ? MAT.TUILE : MAT.CHAUME, t: C.stuc, fen: pierre ? [-2, 2] : [1.1], soub: false, pente: 1 }))
  if (n >= 4) a.dans(-4, y, 0.2, 0, () => a.portique(4.2, 2.2, 2.2, 5))
  const bitte = (x: number, z: number) => m.tour(x, Q, z, [[0.16, 0], [0.13, 0.35], [0.2, 0.42], [0, 0.5]], 9, pierre ? MAT.UNI : MAT.BOIS, pierre ? C.pierreSombre : C.bois)
  a.dans(0, y, 0, 0, () => {
    if (pierre) {
      a.caisse(5.6, 2.4)
      a.caisse(6.2, 2, 0.5, 0.6)
      a.caisse(5.7, 2.4, 0.42, 0.9, 0.55)
      // ce que les dockers ont déjà rangé devant l'entrepôt
      a.caisse(0, 2.2, 0.5, 0.1)
      a.caisse(-0.6, 2.25, 0.46, -0.2)
      a.caisse(-0.25, 2.2, 0.42, 0.4, 0.5)
      for (let i = 0; i < 6; i++) a.amphore(2.75 + (i % 3) * 0.4, 2.15 + Math.floor(i / 3) * 0.38, 0.95)
      a.sacs(4.3, 2.3, 4)
      a.etal(5.3, 0.3, -0.5, C.bleu)
      a.brasero(-2.4, 2.2)
      glene(m, 1.9, 0, 4.4)
      glene(m, -2.6, 0, 3.35, 0.2)
    } else {
      a.caisse(2.5, -0.62, 0.5, 0.1)
      a.caisse(3.05, -0.6, 0.44, -0.15)
      a.caisse(2.6, -0.62, 0.38, 0.4, 0.5)
      for (let i = 0; i < 2 + n * 2; i++) a.amphore(5.15 + (i % 3) * 0.42, -0.3 + Math.floor(i / 3) * 0.42, 0.95)
      a.sacs(1, -4.6, 1 + n)
      glene(m, 0.6, 0.31, 5.8, 0.2)
    }
  })

  // ── les navires, leurs amarres et leurs passerelles
  const nav = (x: number, z: number, l: number, k: number) => {
    const [mx, , mz] = m.monde([x, Y_EAU, z])
    a.navires.push([mx, mz, l - 0.753, k])
  }
  const [x1, z1, k1] = pierre ? [-0.9, 8.9, 1] : [-2.4, 6.6, 0.85]
  nav(x1, z1, 0, k1)
  const zp = z1 - 2.3 * k1
  const bord = x1 + 0.84 * k1
  passerelle(a, pierre ? 1.65 : -0.85, bord, zp, Q, pierre ? 0.33 : 0.2)
  if (pierre) {
    nav(6.1, 8.9, 0.12, 0.95)
    passerelle(a, 3.55, 5, zp, Q, 0.3)
    for (const [x, z] of [[-4, 3.4], [-1.9, 3.4], [5.5, 3.4], [1.75, 9.3], [3.45, 9.3]]) bitte(x, z)
    cordage(m, [-1.9, Q + 0.38, 3.4], [-1.05, 1.1, 4.75], 0.18)
    cordage(m, [5.5, Q + 0.38, 3.4], [5.6, 1.1, 4.8], 0.18)
    cordage(m, [1.75, Q + 0.38, 9.3], [-0.2, 0.3, 11.6], 0.15)
    cordage(m, [3.45, Q + 0.38, 9.3], [5.6, 0.3, 11.5], 0.15)
    grue(a, n)
  } else {
    bitte(-0.7, 2.6)
    cordage(m, [-0.7, Q + 0.38, 2.6], [-2.3, 1, 3], 0.2)
    if (n === 2) for (const x of [1.4, 4]) bitte(x, 9.1)
  }

  // ── le séchoir à filets, face au large
  const [xf, zf, yf] = pierre ? [-5.6, 2.35, Q] : [-2.6, -4.55, 0.05]
  sechoir(a, xf, yf, zf)
  a.dans(0, yf, 0, 0, () => {
    // nasses et paniers du pêcheur
    for (const [x, z, k] of [[1.35, 0.1, 1], [1.5, 0.55, 0.8], [-1.35, 0.25, 0.9]]) {
      m.tour(xf + x, 0, zf + z, [[0.13 * k, 0], [0.24 * k, 0.26 * k], [0.21 * k, 0.26 * k], [0.12 * k, 0.06]], 11, MAT.CHAUME, C.boisClair)
      for (let i = 0; i < 6; i++) m.sphere(xf + x + cos(i * 1.05) * 0.09 * k, 0.24 * k, zf + z + sin(i * 1.05) * 0.09 * k, 0.07 * k, MAT.BRONZE, [150, 165, 175], 6, 0.03)
    }
  })

  // ── les dockers : à bord on prend, à terre on range
  const { TIRER, REPOS } = GESTE
  type Pas = Parameters<Atelier['tache']>[number]
  const aBord = bord - 0.5 * k1
  /** un tour complet : du pont du navire jusqu'au dépôt (x, z), face à `la` */
  const tour = (charge: 'caisse' | 'amphore' | 'sac', x: number, z: number, la: number): Pas[] => {
    const c = charge
    const depot: Pas = [x, z, la, 2, REPOS, null, null, y]
    const terre: [number, number, number][] = pierre ? [[1.75, zp, Q], [2.05, 3.5, Q]] : [[-0.75, zp, Q], [0, zp - 0.5, Q], [0, -0.1, Q], [1, -0.1, Q], [1.65, 0.25, y]]
    return [
      [aBord, zp, 0, 3, REPOS, null, c, 0.03],
      [bord + 0.05, zp, 0, 0, REPOS, null, c, pierre ? 0.35 : 0.22],
      ...terre.map(([x, z, h]): Pas => [x, z, 0, 0, REPOS, null, c, h]),
      depot,
      ...terre.reverse().map(([x, z, h]): Pas => [x, z, 0, 0, REPOS, null, null, h]),
      [bord + 0.05, zp, 0, 0, REPOS, null, null, pierre ? 0.35 : 0.22],
    ]
  }
  if (!pierre) {
    a.tache(
      ...tour('caisse', 2.8, 0.25, PI),
      ...tour('amphore', 4.6, 0.3, PI / 2),
      // sa cargaison à terre, il reprend ses filets
      [aBord, zp, 0, 3, REPOS, null, 'sac', 0.03],
      [bord + 0.05, zp, 0, 0, REPOS, null, 'sac', 0.22],
      [-0.75, zp, 0, 0, REPOS, null, 'sac', Q],
      [0, zp - 0.5, 0, 0, REPOS, null, 'sac', Q],
      [0, -2.75, 0, 0, REPOS, null, 'sac', Q],
      [0, -3.5, 0, 0, REPOS, null, 'sac', y],
      [1.2, -3.95, PI, 2, REPOS, null, null, y],
      [xf + 0.3, zf + 0.5, PI, 14, 0.45, null, null, y],
      [0, -3.5, 0, 0, REPOS, null, null, y],
      [0, -2.75, 0, 0, REPOS, null, null, Q],
      [0, zp - 0.5, 0, 0, REPOS, null, null, Q],
      [-0.75, zp, 0, 0, REPOS, null, null, Q],
      [bord + 0.05, zp, 0, 0, REPOS, null, null, 0.22],
    )
    return
  }
  a.tache(...tour('caisse', 0, 2.8, PI), ...tour('amphore', 3.1, 3.1, PI), ...tour('sac', 4.4, 2.95, PI))
  // le grutier hisse, porte une caisse à l'entrepôt, puis ravaude
  a.tache(
    [2.8, 8.75, PI, 13, TIRER, null, null, Q],
    [2.5, 8.98, 0, 0, REPOS, null, null, Q],
    [1.75, 8.6, 0, 0, REPOS, null, null, Q],
    [1.75, 7.3, 0, 0, REPOS, null, null, Q],
    [2.4, 6.75, PI / 2, 2.5, REPOS, null, 'caisse', Q],
    [2.1, 3.4, 0, 0, REPOS, null, 'caisse', Q],
    [1.6, 2.7, PI, 2.5, REPOS, null, null, Q],
    [1, 3.2, 0, 0, REPOS, null, null, Q],
    [-3.4, 3, 0, 0, REPOS, null, null, Q],
    [xf + 0.3, zf + 0.5, PI, 13, 0.45, null, null, Q],
    [-3.4, 3, 0, 0, REPOS, null, null, Q],
    [2.05, 3.5, 0, 0, REPOS, null, null, Q],
    [1.75, 7.3, 0, 0, REPOS, null, null, Q],
    [1.75, 8.6, 0, 0, REPOS, null, null, Q],
    [2.5, 8.98, 0, 0, REPOS, null, null, Q],
  )
}

/** la planche du quai au bastingage, puis la caisse qui sert de marche à bord */
function passerelle(a: Atelier, xq: number, xb: number, z: number, yq: number, yb: number): void {
  const { m } = a
  const s = Math.sign(xb - xq)
  for (const d of [-0.3, 0, 0.3]) {
    const p = (x: number, y: number, e: number): V3 => [x, y, z + d + e]
    const [g, dr] = s > 0 ? [xq, xb] : [xb, xq]
    const [yg, yd] = s > 0 ? [yq, yb] : [yb, yq]
    const t = d ? C.boisClair : C.bois
    m.quad(p(g, yg + 0.05, 0.14), p(dr, yd + 0.05, 0.14), p(dr, yd + 0.05, -0.14), p(g, yg + 0.05, -0.14), MAT.BOIS, t)
    m.quad(p(g, yg, 0.14), p(dr, yd, 0.14), p(dr, yd + 0.05, 0.14), p(g, yg + 0.05, 0.14), MAT.BOIS, t)
    m.quad(p(dr, yd, -0.14), p(g, yg, -0.14), p(g, yg + 0.05, -0.14), p(dr, yd + 0.05, -0.14), MAT.BOIS, t)
    m.quad(p(g, yg, -0.14), p(dr, yd, -0.14), p(dr, yd, 0.14), p(g, yg, 0.14), MAT.BOIS, C.boisSombre)
  }
  // les tasseaux, contre la glissade
  for (let i = 1; i < 6; i++) {
    const u = i / 6
    m.boite(xq + (xb - xq) * u, yq + (yb - yq) * u + 0.045, z, 0.05, 0.03, 0.86, MAT.BOIS, C.boisSombre)
  }
  // à bord : un caillebotis, qui ne suit pas la houle
  m.boite(xb + s * 0.42, -0.12, z, 0.72, 0.13, 0.95, MAT.BOIS, C.bois, true)
}

/** la grue : un mât, une flèche, une poulie, et la caisse qui monte */
function grue(a: Atelier, n: number): void {
  const { m } = a
  const y = 0.35
  const [x, z] = [2.6, 7.65]
  const h = n >= 4 ? 4.4 : 3.5
  const bout: V3 = [-0.35, h + 0.5, 7.75]
  m.boite(x, y, z, 0.95, 0.12, 0.95, MAT.BOIS, C.boisSombre)
  m.poutre([x, y, z], [x, h, z], 0.13, MAT.BOIS, C.bois, 9, 0.1)
  for (const [u, v] of n >= 4 ? [[-0.45, -0.35], [0.8, -0.35], [0.8, 0.35], [-0.45, 0.35]] : [[0.75, 0], [0, -0.45]]) m.poutre([x + u, y, z + v], [x, y + (n >= 4 ? 2.3 : 1.5), z], 0.065, MAT.BOIS, C.boisSombre, 6)
  // la flèche, son hauban et son contrepoids
  m.poutre([x + 0.9, h - 0.75, z], bout, 0.085, MAT.BOIS, C.boisClair, 8, 0.06)
  m.poutre([x, h, z], [x, h + 0.75, z], 0.07, MAT.BOIS, C.bois, 7)
  cordage(m, [x, h + 0.72, z], bout, 0.03, 0.018, 3)
  cordage(m, [x, h + 0.72, z], [x + 0.9, h - 0.7, z], 0.02, 0.018, 3)
  m.boite(x + 0.95, h - 1.35, z, 0.42, 0.5, 0.42, MAT.PIERRE, C.pierreSombre, true)
  const poulie = (p: V3) => {
    m.poutre([p[0], p[1], p[2] - 0.05], [p[0], p[1], p[2] + 0.05], 0.12, MAT.BOIS, C.boisSombre, 12)
    m.poutre([p[0], p[1], p[2] - 0.08], [p[0], p[1], p[2] + 0.08], 0.03, MAT.BRONZE, C.bronze, 6)
  }
  const tete: V3 = [bout[0], bout[1] - 0.18, bout[2]]
  const pied: V3 = [x, h - 0.4, z + 0.18]
  poulie(tete)
  poulie(pied)
  m.poutre([tete[0] + 0.05, tete[1] + 0.12, tete[2]], [pied[0], pied[1] + 0.12, pied[2]], 0.018, MAT.UNI, C.chaume, 4)
  // la charge, prise dans son élingue au-dessus du pont
  const yc = 1.75
  m.poutre([tete[0] - 0.1, tete[1], tete[2]], [tete[0] - 0.1, yc + 0.95, tete[2]], 0.018, MAT.UNI, C.chaume, 4)
  a.dans(tete[0] - 0.1, yc, tete[2], 0.35, () => {
    m.boite(0, 0, 0, 0.55, 0.5, 0.55, MAT.BOIS, C.boisClair, true)
    m.boite(0, 0.18, 0, 0.6, 0.08, 0.6, MAT.BOIS, C.boisSombre, true)
    for (const u of [-0.27, 0.27]) for (const v of [-0.27, 0.27]) m.poutre([u, 0.5, v], [0, 0.95, 0], 0.014, MAT.UNI, C.chaume, 4)
  })
  // le brin que tire le grutier, de la poulie à ses mains puis au sol
  m.poutre([pied[0], pied[1] - 0.05, pied[2] + 0.1], [x, y + 0.78, 8.42], 0.018, MAT.UNI, C.chaume, 4)
  cordage(m, [x, y + 0.78, 8.42], [x - 0.12, y + 0.05, 8.42], 0.02, 0.018, 3)
  glene(m, x - 0.3, y, 8.42, 0.18)
  // les caisses déjà débarquées
  a.caisse(3.15, 6.95, 0.5, 0.1, y)
  a.caisse(3.2, 6.95, 0.4, 0.5, y + 0.5)
}

/** deux perches, une traverse, et le filet qu'on y ravaude */
function sechoir(a: Atelier, x: number, y: number, z: number): void {
  const { m } = a
  const L = 2.3
  a.dans(x, y, z, 0, () => {
    for (const s of [-1, 1]) {
      m.poutre([(s * L) / 2, 0, -0.35], [(s * L) / 2, 1.5, 0], 0.045, MAT.BOIS, C.bois, 6)
      m.poutre([(s * L) / 2, 0, 0.18], [(s * L) / 2, 1.5, 0], 0.045, MAT.BOIS, C.bois, 6)
    }
    m.poutre([-L / 2 - 0.15, 1.45, 0], [L / 2 + 0.15, 1.45, 0], 0.04, MAT.BOIS, C.boisClair, 6)
    // les mailles, en losange, lestées de plombs
    const [NX, NY] = [16, 9]
    const p = (i: number, j: number): V3 => {
      const u = i / NX
      return [-L / 2 + 0.1 + u * (L - 0.2), 1.43 - (j / NY) * (1.12 + 0.12 * sin(u * 9)), 0.03 + 0.1 * sin((j / NY) * PI) * (1 + 0.4 * sin(u * 12))]
    }
    for (let j = 0; j < NY; j++)
      for (let i = 0; i < NX; i++) {
        if ((i + j) % 2) m.poutre(p(i, j), p(i + 1, j + 1), 0.007, MAT.UNI, C.boisClair, 3)
        else m.poutre(p(i + 1, j), p(i, j + 1), 0.007, MAT.UNI, C.boisClair, 3)
      }
    for (let i = 0; i < NX; i++) {
      m.poutre(p(i, NY), p(i + 1, NY), 0.014, MAT.UNI, C.chaume, 4)
      if (i % 2) m.sphere(...p(i, NY), 0.03, MAT.UNI, C.pierreSombre, 5)
    }
  })
}

/** une pentécontère : coque effilée, éperon de bronze, voile carrée */
export function navire(): Maillage {
  const m = new Maillage(6)
  const S = 16
  const L = 4.6
  const prof = (i: number) => {
    const u = i / S
    const q = u * 2 - 1
    return { z: q * L, w: 0.95 * Math.pow(1 - Math.pow(Math.abs(q), 2.6), 0.7) + 0.02, y: 0.62 + Math.pow(Math.abs(q), 3) * (q < 0 ? 1.4 : 0.9) }
  }
  for (let i = 0; i < S; i++) {
    const a = prof(i)
    const b = prof(i + 1)
    for (const s of [-1, 1]) {
      const f = (p: V3, q: V3, r: V3, t: V3, mat: number, c: Teinte) => (s > 0 ? m.quad(q, p, t, r, mat, c) : m.quad(p, q, r, t, mat, c))
      const bas = (p: typeof a): V3 => [s * p.w * 0.35, -0.5, p.z * 0.94]
      const mi = (p: typeof a): V3 => [s * p.w * 0.92, 0.12, p.z]
      const ht = (p: typeof a): V3 => [s * p.w, p.y, p.z]
      f(bas(a), bas(b), mi(b), mi(a), MAT.UNI, C.noir)
      f(mi(a), mi(b), ht(b), ht(a), MAT.BOIS, C.rouge)
      m.poutre(ht(a), ht(b), 0.055, MAT.BOIS, C.or, 4)
    }
    m.quad([-b.w * 0.95, 0.46, b.z], [b.w * 0.95, 0.46, b.z], [a.w * 0.95, 0.46, a.z], [-a.w * 0.95, 0.46, a.z], MAT.BOIS, C.boisClair)
  }
  m.poutre([0, 0, L * 0.95], [0, -0.05, L + 1], 0.16, MAT.BRONZE, C.bronze, 7, 0.05)
  // la cargaison, à l'arrière du mât
  for (const [x, z, k] of [[-0.3, -1.45, 0.42], [0.24, -1.4, 0.46], [-0.05, -0.9, 0.44]]) m.boite(x, 0.46, z, k, k * 0.9, k, MAT.BOIS, C.bois)
  for (let i = 0; i < 4; i++) m.tour(-0.42 + i * 0.28, 0.46, -0.5, [[0.05, 0], [0.13, 0.16], [0.14, 0.24], [0.06, 0.36], [0.08, 0.43], [0, 0.43]], 8, MAT.UNI, C.argile)
  m.sphere(0.4, 0.6, 1.1, 0.2, MAT.ENDUIT, C.stucOcre, 8, 0.16)
  m.sphere(-0.3, 0.6, 1.2, 0.2, MAT.ENDUIT, C.stucOcre, 8, 0.16)
  // l'œil de proue et la poupe recourbée
  for (const s of [-1, 1]) m.sphere(s * 0.42, 0.75, L * 0.86, 0.13, MAT.UNI, C.creme, 7)
  m.poutre([0, 1.9, -L], [0, 2.9, -L + 0.5], 0.09, MAT.BOIS, C.or, 6, 0.03)
  m.poutre([0, 0.3, 0.2], [0, 5, 0.2], 0.09, MAT.BOIS, C.bois)
  m.poutre([-1.9, 4.5, 0.25], [1.9, 4.5, 0.25], 0.06, MAT.BOIS, C.boisSombre, 5)
  const V = 6
  for (let i = 0; i < V; i++)
    for (let j = 0; j < 4; j++) {
      const p = (u: number, v: number): V3 => [-1.8 + (3.6 * u) / V, 4.45 - (2.7 * v) / 4, 0.32 + sin((u / V) * PI) * sin((v / 4) * PI * 0.75 + 0.3) * 0.75]
      m.quad(p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), p(i, j), MAT.TISSU, i % 2 ? C.creme : C.rouge)
    }
  for (const s of [-1, 1]) {
    m.poutre([s * 0.9, 0.7, -1.6], [0, 4.9, 0.2], 0.015, MAT.UNI, C.creme, 3)
    m.poutre([s * 0.5, 0.8, 3.4], [0, 4.9, 0.2], 0.015, MAT.UNI, C.creme, 3)
    for (let i = 0; i < 9; i++) m.poutre([s * 0.85, 0.5, -2.7 + i * 0.62], [s * 2.3, -0.12, -3 + i * 0.62], 0.028, MAT.BOIS, C.boisClair, 4)
  }
  return m
}
