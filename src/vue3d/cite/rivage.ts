import { alea } from '../../components/map/art'
import { C, hex, MAT, type Maillage, type Teinte } from '../maillage'
import { mix, type V3 } from '../maths'
import { houppier, type Saison3D } from '../plantes'
import { hauteur, LIEUX, parcelles, Y_EAU } from '../terrain'
import { GESTE } from '../travail'
import { algues, ancre, anneau, auventToile, avirons, ballot, bollard, cedres, claieAFilet, contrefort, dallage, dauphin, disque, EAU, filet, flaque, glene, glyphes, grille, lanterne, lierre, lingots, nappe, nasse, OSIER, pendre, PIN, pithos, ratelier, tasDeFilet, tourne, trident, tube, vagues } from './armement'
import { drape, meler, nuancer, P, PI, cos, sin, type Atelier, type Baie, type Batir } from './commun'
import { abreuvoir, aireBattue, billon, brin, fouloir, gerbe, habillerGrange, habillerMoulin, meule, pigeonnier, pithos as jarreDeCave, poulailler, rucher, verger } from './basse-cour'
import { autel, banc, botte, bucher, chaumer, fagot, faitage, lucarne, panDeBois, peauTendue, pignon, porteHabitee, porteJarres, rives, surface, torchis, tors } from './humble'
import { brelage, bribes, CORDE, doux, ECORCE, eclat, fil, flou, FRAIS, madrier, talus, tourner } from './traces'
import { barque, embarquement, FLOTTE, jarre, MOULIN, paniers, poisson, posee, sac, TOUR_DE_GRUE, triere } from './navires'

const TORCHIS = hex('#a1794f')
const PAILLE = hex('#c79f55')
/** d'un billon du potager au suivant : la place d'un homme */
const RANG = 0.7
/** le fond, tel que le peint la grève */
const SABLE_NOYE = hex('#d2bd98')
type Pas = Parameters<Atelier['tache']>[number]

/** la hauteur du terrain sous un point du repère local */
const sol = (a: Atelier, x: number, z: number): number => {
  const p = a.m.monde([x, 0, z])
  return hauteur(p[0], p[2])
}

// ── Ce que la ferme et le port partagent ─────────────────────────────────────

/** une claie d'osier : des piquets et des brins qui passent devant, derrière */
function claie(a: Atelier, p: [number, number][], h = 0.55): void {
  const { m } = a
  for (let i = 0; i < p.length - 1; i++) {
    const [[x0, z0], [x1, z1]] = [p[i], p[i + 1]]
    const l = Math.hypot(x1 - x0, z1 - z0)
    const nb = Math.max(1, Math.round(l / 0.42))
    const [nx, nz] = [-(z1 - z0) / l, (x1 - x0) / l]
    const q = (k: number, y: number, e: number): V3 => {
      const [x, z] = [x0 + ((x1 - x0) * k) / nb, z0 + ((z1 - z0) * k) / nb]
      return [x + nx * e, y, z + nz * e]
    }
    for (let k = 0; k <= nb; k++) m.poutre(q(k, -0.15, 0), q(k, h + 0.06 + m.rnd() * 0.12, 0), 0.024, MAT.BOIS, C.boisSombre, 5, 0.016)
    for (let j = 0; j < 6; j++) for (let k = 0; k < nb; k++) {
      const s = (j + k) % 2 ? 1 : -1
      m.poutre(q(k, 0.06 + (j * h) / 6, -s * 0.026), q(k + 1, 0.06 + (j * h) / 6 + (m.rnd() - 0.5) * 0.02, s * 0.026), 0.017, MAT.BOIS, nuancer(OSIER, 0.8 + m.rnd() * 0.4), 4)
    }
  }
}
/** une poule qui picore, ou le coq qui la surveille */
function poule(m: Maillage, x: number, z: number, a: number, coq = false): void {
  const t: Teinte = coq ? [122, 52, 30] : nuancer([176, 132, 84], 0.7 + m.rnd() * 0.5)
  m.dans(x, 0, z, a, () => {
    for (const s of [-1, 1]) {
      brin(m, [s * 0.03, 0, 0.01], [s * 0.03, 0.1, 0], 0.008, [196, 142, 60])
      brin(m, [s * 0.03, 0.008, 0], [s * 0.03, 0.004, 0.055], 0.008, [196, 142, 60], 0.02, MAT.UNI, false)
      m.sphere(s * 0.05, 0.155, -0.02, 0.05, MAT.CHAUME, nuancer(t, 0.8), 7, 0.045)
    }
    m.sphere(0, 0.155, 0, 0.075, MAT.CHAUME, t, 9, 0.07)
    for (let i = 0; i < 4; i++) brin(m, [0, 0.17, -0.04], [(i - 1.5) * 0.022, (coq ? 0.34 : 0.26) - (i % 2) * 0.03, -0.14 - (coq ? 0.05 : 0)], 0.028, coq ? [36, 52, 50] : nuancer(t, 0.75), 0.012, MAT.CHAUME)
    const [y, d] = coq ? [0.3, 0.08] : [0.075, 0.15]
    m.poutre([0, 0.18, 0.045], [0, y, d], 0.036, MAT.CHAUME, t, 6, 0.024)
    m.sphere(0, y, d, 0.03, MAT.UNI, t, 7)
    m.poutre([0, y, d + 0.02], [0, y - 0.012, d + 0.06], 0.01, MAT.UNI, [210, 160, 70], 4, 0.002)
    m.boite(0, y + 0.015, d, 0.01, coq ? 0.045 : 0.022, 0.045, MAT.UNI, [168, 44, 34])
  }, 1.25)
}
/** une vasque d'eau immobile : le bronze sombre du shader fait un bon miroir */
const eau = (m: Maillage, x: number, y: number, z: number, w: number, d: number) => m.quad([x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2], MAT.BRONZE, EAU)

// ═══════════════════════════════ LA FERME ════════════════════════════════════

/** de la masure au grand domaine. `saison` règle les ouvrages : on ne moissonne pas sous la neige */
export const ferme = (a: Atelier, n: number, saison: Saison3D = 'ete'): void => {
  const { m } = a
  const moisson = saison === 'ete' || saison === 'automne'
  a.dans(-2.6, 0, -1.6, 0.25, () => [masure, longere, mas, domaine][n - 1](a, saison))
  if (n >= 2) a.dans(-5.6, 0, 3, 1.2, () => grange(a, n))
  const y = (x: number, z: number) => sol(a, x, z)
  if (moisson || n >= 2) meule(m, 1.4, -2.4, 1, 1.9, y)
  if (n >= 2) meule(m, 3.3, -0.95, 0.72, null, y)
  if (n <= 2) grenier(a, 5.95, 1.9, -0.5) // le grain dort au sec tant qu'il n'y a pas de grange de pierre
  if (n === 1) {
    // l'eau se porte à la jarre, le bois se fend devant la porte
    jarreDeCave(m, alea(9311), 0.15, 0, -0.15, 0.92)
    a.amphore(0.2, 0.42, 1.1)
    a.amphore(0.6, 0.12, 0.9)
    airette(a, 2.35, 2.35, moisson)
    parc(a, moisson)
    autel(a, alea(9331), -0.45, 0, 1.95, 0.4)
    m.poutre([1.3, 0, 0.5], [1.3, 0.34, 0.5], 0.2, MAT.BOIS, C.bois, 10, 0.21)
    m.poutre([1.3, 0.32, 0.5], [1.62, 0.68, 0.6], 0.016, MAT.BOIS, C.boisClair, 5)
    m.boite(1.31, 0.3, 0.5, 0.13, 0.08, 0.025, MAT.BRONZE, C.bronze)
    for (let i = 0; i < 9; i++) m.poutre([1.75 + m.rnd() * 0.5, 0.06, 0.1 + m.rnd() * 0.7], [1.95 + m.rnd() * 0.5, 0.07, 0.2 + m.rnd() * 0.7], 0.045, MAT.BOIS, nuancer(C.boisClair, 0.8 + m.rnd() * 0.3), 5)
  } else puits(a, 0.95, 0.15, n)
  for (const [x, z, b] of [[0.1, 0.75, 1], [-0.5, 0.95, 2.6], [2.3, 0.7, 4], [1.6, -0.95, 0.4], [2.9, -2.9, 5]].slice(0, n + 2)) poule(m, x, z, b)
  poule(m, 0.4, -1.1, 0.8, true)
  potager(a, n, saison)
  if (n >= 2) {
    // les ruches de paille, sur leur banc ; les poules au nord de la maison ; l'eau des bêtes près du puits
    rucher(m, 5.55, [6.4, 7.1, 7.8], 0)
    a.dans(-2.6, 0, -1.6, 0.25, () => a.dans(-0.95, 0.09, -2.08, PI, () => poulailler(a, n)))
    abreuvoir(a, 2.15, y(2.15, 0.1), 0.1, 1.45)
  }
  if (n >= 3) {
    moulin(a, n, saison)
    aireBattue(a, 3.2, 2.45, n, moisson, y)
    bassin(a, n)
    a.charrette(5.2, -0.35, 1.5, false)
  }
  if (n >= 4) {
    // silos de l'âge du bronze, en ruche
    for (const [x, z] of [[-3.9, 7.5], [-2.2, 8.7]]) silo(a, x, z)
    a.dans(-7.05, 0, -1.5, 0.25, () => pressoir(a))
    // Déméter veille sur l'aire, une gerbe à ses pieds
    demeter(m, 0.75, 3.5)
    if (moisson) gerbe(m, 1.25, y(1.25, 3.85), 3.85, 0.75)
  }
  // vigne et verger, au fond du potager
  const V = [0, 0, 1, 2][n - 1]
  for (let i = 0; i < V; i++) vigne(a, 0.2, 4.6, 9.05 + i * 0.85, saison)
  if (n >= 2) verger(a, [0, 0, 9.5, 10.3, 11][n], saison, y)
  if (n >= 3) fouloir(a, -0.75, 9.55, saison)
  if (n >= 2) enclos(a, n)
  if (n >= 3) {
    // au bord du champ : le gerbier après la moisson, le bois de chauffe sinon
    for (const [x, z, k] of [[5.9, 2.7, 1], [6.35, 2.85, 0.95], [5.5, 3, 1.05], [6, 3.2, 1], [6.5, 3.35, 0.9]]) if (moisson) gerbe(m, x, y(x, z), z, k)
    if (!moisson) a.grumes(6, 3, 3, 1.3)
  }
  ouvrages(a, n, saison)
}

// ── Les quatre logis ─────────────────────────────────────────────────────────

/** niveau 1 : une case ronde de torchis sous une cloche de chaume. Neuf pans entre neuf perches torses : c'est un rond, mais fait à la main */
function masure(a: Atelier): void {
  const { m } = a
  const R = alea(9301)
  const N = 9
  const [ri, H] = [1.56, 1.48]
  const re = ri / cos(PI / N)
  const L = 2 * ri * Math.tan(PI / N)
  const TROUS: Record<number, [number, number, number, number][]> = { 2: [[-0.12, 0.92, 0.3, 0.24]], 3: [[0.2, 0.42, 0.24, 0.17]], 5: [[0.05, 1.0, 0.34, 0.22]], 7: [[-0.05, 0.66, 0.28, 0.32]] }
  for (let i = 0; i < N; i++) {
    const b = (i / N) * 2 * PI
    a.dans(0, 0, 0, b, () => {
      if (i) a.dans(0, 0, ri, 0, () => torchis(a, R, -L / 2 - 0.02, L / 2 + 0.02, 0, H, { trous: TROUS[i], baies: i === 4 ? [[0, 0.8, 0.44, 0.36]] : undefined, chaux: i === 4 ? [226, 212, 182] : undefined }))
      if (i === 4) lucarne(a, R, 0, 0.8, ri + 0.03, 0.42, 0.34, 0.95)
    })
    const c = ((i + 0.5) / N) * 2 * PI
    const [s, k] = [sin(c), cos(c)]
    tors(m, R, [s * (re + 0.02), -0.12, k * (re + 0.02)], [s * re, H + 0.12, k * re], 0.078, { r2: 0.066, ecorce: 0.4, seg: 7, jeu: 0.03 })
  }
  // la sablière : des branches souples, liées bout à bout, qui serrent les têtes des poteaux
  for (const y of [H - 0.04, H * 0.52]) fil(m, Array.from({ length: 29 }, (_, i) => { const c = 0.38 + (i / 28) * (2 * PI - 0.76); const q = (y > 1 ? 1.66 : 1.655) - 0.05 * Math.abs(sin((c * N) / 2 + PI / 2)); return [sin(c) * q, y + 0.02 * sin(c * 5), cos(c) * q, y > 1 ? 0.046 : 0.026] }), MAT.BOIS, (i) => nuancer(ECORCE, 0.85 + 0.3 * Math.abs(sin(i * 1.7))), 6)
  // le pied : des pierres des champs, que la pluie de l'égout éclabousse
  for (let i = 0; i < 34; i++) {
    const c = 0.36 + (i / 33) * (2 * PI - 0.72)
    const q = 1.72 + R() * 0.07
    eclat(m, R, sin(c) * q, 0.03, cos(c) * q, 0.13 + R() * 0.07, MAT.ROCHE, nuancer(C.pierre, 0.8 + R() * 0.35), 0.16, 0.7)
  }
  porteHabitee(a, R, 0, 0, ri + 0.03, 0.78, 1.36, { peau: [172, 130, 88], creux: 0.85, feu: true })
  // la cloche, ventrue, un peu de travers, posée botte à botte
  const S = (u: number, v: number): V3 => {
    const c = u * 2 * PI
    const q = 2.24 - 2.05 * v + 0.1 * sin(v * PI) + 0.04 * sin(c * 2 + 1) * (1 - v)
    return [sin(c) * q + 0.05 * v, 1.1 + 2.2 * v ** 0.94 + 0.05 * sin(c * 3) * (1 - v), cos(c) * q - 0.03 * v]
  }
  for (let i = 0; i < 16; i++) {
    const c = ((i + 0.3) / 16) * 2 * PI
    const [p, q] = [S(c / 2 / PI, 0.02), S(c / 2 / PI, 0.62)]
    tors(m, R, [p[0] * 1.03, p[1] - 0.05, p[2] * 1.03], [q[0], q[1] - 0.05, q[2]], 0.034, { seg: 5, jeu: 0.02 })
  }
  chaumer(a, R, S, { ferme: true, ep: 0.2, rang: 0.22, botte: 0.19, dents: 10, perches: [0.26, 0.6], mousse: 0.45 })
  // le chapeau, levé sur trois piquets : la fumée sort dessous, la pluie passe dessus
  tourner(m, 0.05, 3.42, -0.03, [[0.3, 0], [0.26, 0.1], [0.2, 0.12], [0.16, 0]], 12, MAT.CHAUME, [92, 74, 52])
  for (let i = 0; i < 3; i++) m.poutre([0.05 + sin(i * 2.1) * 0.2, 3.35, -0.03 + cos(i * 2.1) * 0.2], [0.05 + sin(i * 2.1) * 0.16, 3.74, -0.03 + cos(i * 2.1) * 0.16], 0.022, MAT.BOIS, C.boisSombre, 5)
  chaumer(a, R, (u, v) => [0.05 + sin(u * 2 * PI) * (0.46 - 0.42 * v), 3.62 + 0.42 * v, -0.03 + cos(u * 2 * PI) * (0.46 - 0.42 * v)], { ferme: true, ep: 0.09, rang: 0.16, botte: 0.13, mousse: 0.2 })
  tors(m, R, [-0.32, 4.36, 0.12], [0.2, 3.86, -0.1], 0.03, { seg: 5 })
  tors(m, R, [0.42, 4.34, -0.14], [-0.1, 3.86, 0.05], 0.03, { seg: 5 })
  brelage(m, [0.05, 4.03, -0.02], [0, 1, 0], 0.075, 4)
  // les cordes et leurs pierres, contre le vent de Troade
  for (let i = 0; i < 7; i++) {
    const u = (i + 0.35) / 7
    const l = Array.from({ length: 6 }, (_, k) => { const [q, d] = [S(u, 0.93 - k * 0.184), 0.285]; return [q[0] + sin(u * 2 * PI) * d * 0.7, q[1] + d * 0.7, q[2] + cos(u * 2 * PI) * d * 0.7, 0.012] })
    const p = l[5]
    fil(m, [...l, [p[0] + sin(u * 2 * PI) * 0.06, p[1] - 0.3, p[2] + cos(u * 2 * PI) * 0.06, 0.012]], MAT.CHAUME, CORDE, 4)
    eclat(m, R, p[0] + sin(u * 2 * PI) * 0.06, p[1] - 0.4, p[2] + cos(u * 2 * PI) * 0.06, 0.085, MAT.ROCHE, C.pierre, 0.15, 0.6)
  }
  a.fumee(0.05, 3.75, 0, 0.8)
  // contre les murs, sous l'égout, tout ce que la pluie ne doit pas mouiller
  peauTendue(a, R, -2.5, 0, 1.15, 0.7, 0.8)
  const autour = (d: number, q: number, f: (lac: number) => void) => a.dans(sin(d) * q, 0, cos(d) * q, 0, () => f(d))
  autour(2.32, 2.0, (l) => bucher(a, R, 0, 0, 0, 1.0, 6, l, 0.4))
  autour(3.22, 2.12, (l) => banc(a, R, 0, 0, 0, 1.05, l))
  autour(1.72, 1.98, () => { a.amphore(0, 0, 1.15); a.amphore(0.1, 0.36, 0.85) })
  autour(3.95, 1.95, (l) => { fagot(m, R, 0, 0, 0, 1.25, 0.17, -l, 1.38); a.panier(-0.42, -0.02, 1.1) })
  autour(1.28, 2.06, () => porteJarres(a, R, 0, 0, 0, 0.4, 1.2))
  a.dans(0.74, 0, 1.72, 0, () => {
    // la houe, la faucille, et l'ail tressé au montant de la porte
    fil(m, [[0.1, 0, 0.14, 0.016], [0.07, 0.62, 0.05, 0.017], [0.05, 1.22, -0.04, 0.015]], MAT.BOIS, C.boisClair, 6)
    m.quad([0.02, 1.16, 0.02], [0.13, 1.16, 0.06], [0.17, 1.02, 0.16], [0.05, 1.02, 0.14], MAT.BRONZE, C.bronze)
    for (let i = 0; i < 8; i++) m.sphere(-0.2 + (i % 2) * 0.05, 1.2 - i * 0.065, 0.02, 0.038, MAT.UNI, i % 3 ? [224, 212, 188] : [196, 168, 176], 6)
  })
  a.panier(1.15, 1.6, 1, [128, 134, 70])
}
/** le grenier du premier hiver : une ruche de terre sur quatre jambes, hors d'atteinte des rats et de l'eau */
function grenier(a: Atelier, x: number, z: number, lac: number): void {
  const { m } = a
  const R = alea(9321)
  a.dans(x, 0, z, lac, () => {
    const h = 0.78
    for (const u of [-1, 1]) for (const v of [-1, 1]) {
      tors(m, R, [u * 0.5, -0.12, v * 0.5], [u * 0.44, h - 0.09, v * 0.44], 0.085, { r2: 0.075, seg: 8 })
      // la pierre plate que le rat ne contourne pas
      eclat(m, R, u * 0.44, h - 0.08, v * 0.44, 0.22, MAT.ROCHE, nuancer(C.pierreClaire, 0.9 + R() * 0.15), 0.07, 0.94)
    }
    for (const v of [-0.44, 0.44]) tors(m, R, [-0.82, h + 0.05, v], [0.82, h + 0.05, v], 0.06, { seg: 7 })
    for (let i = 0; i < 9; i++) tors(m, R, [-0.68 + i * 0.17, h + 0.13, -0.72 - R() * 0.06], [-0.68 + i * 0.17, h + 0.13, 0.74 + R() * 0.08], 0.05, { r2: 0.044, seg: 6, jeu: 0.012 })
    const g = 4
    const terre = (b: number, y: number): Teinte => {
      const c = meler([192, 160, 118], [222, 198, 158], 0.7 * doux(0.2, 0.45, flou(b * 1.3, y * 2.6, g)))
      return meler(nuancer(c, 0.95 + 0.1 * flou(b * 3, y * 6, g)), [122, 92, 62], 0.65 * doux(0.2, 0, y + 0.08 * flou(b * 3, 1, g)) + 0.4 * doux(0.75, 0.98, y))
    }
    const relief = (b: number, y: number) => 0.022 * flou(b * 1.6, y * 2.4, g) + 0.007 * flou(b * 6, y * 8, g)
    tourner(m, 0, h + 0.17, 0, [[0.6, 0], [0.66, 0.18], [0.67, 0.5], [0.6, 0.86], [0.52, 1.0]], 26, MAT.ENDUIT, terre, { relief, fin: 2 })
    // les cerceaux d'osier noyés dans la terre
    for (const [y, q] of [[0.12, 0.655], [0.46, 0.695], [0.8, 0.645]]) fil(m, Array.from({ length: 21 }, (_, i) => [sin(i * 0.31416) * q, h + 0.17 + y + 0.012 * sin(i * 1.9), cos(i * 0.31416) * q, 0.02]), MAT.BOIS, OSIER, 5)
    // la trappe et sa cheville, sous l'égout
    a.dans(0, h + 0.58, 0.67, 0, () => {
      madrier(m, [-0.19, 0.02, 0], [0.19, 0.02, 0], 0.09, 0.07, C.bois)
      madrier(m, [-0.18, 0.36, -0.02], [0.18, 0.36, -0.02], 0.08, 0.06, C.bois)
      for (let i = 0; i < 3; i++) m.quad([-0.15 + i * 0.1, 0.05, 0.03], [-0.055 + i * 0.1, 0.05, 0.03], [-0.055 + i * 0.1, 0.34, 0.01], [-0.15 + i * 0.1, 0.34, 0.01], MAT.BOIS, nuancer(C.boisClair, 0.7 + R() * 0.3))
      fil(m, [[-0.2, 0.2, 0.05, 0.014], [0.2, 0.19, 0.05, 0.016]], MAT.BOIS, C.boisSombre, 5)
    })
    chaumer(a, R, (u, v) => { const [c, q] = [u * 2 * PI, 1.0 - 0.93 * v + 0.05 * sin(v * PI)]; return [sin(c) * q, h + 0.98 + 0.86 * v ** 0.95 + 0.03 * sin(c * 2), cos(c) * q] }, { ferme: true, ep: 0.12, rang: 0.17, botte: 0.15, dents: 12, perches: [0.4], mousse: 0.4 })
    tourner(m, 0, h + 1.86, 0, [[0.16, 0], [0.12, 0.08], [0.06, 0.16], [0.1, 0.26], [0.02, 0.36]], 9, MAT.CHAUME, (b) => nuancer(PAILLE, 0.8 + 0.2 * Math.abs(sin(b * 4))), { relief: (b, y) => 0.02 * flou(b * 3, y * 9, 1) })
    brelage(m, [0, h + 2.02, 0], [0, 1, 0], 0.075, 3, 0.024)
    // le tronc entaillé qui sert d'échelle : on le retire le soir
    a.dans(0.22, 0, 0.72, 0.12, () => {
      tors(m, R, [0, -0.05, 0.5], [0, h + 0.36, 0.02], 0.075, { r2: 0.065, seg: 7, ecorce: 0.6 })
      for (let i = 0; i < 4; i++) { const u = 0.2 + i * 0.2; madrier(m, [-0.075, u * (h + 0.36) + 0.05, 0.56 - u * 0.48], [0.075, u * (h + 0.36) + 0.05, 0.56 - u * 0.48], 0.07, 0.03, FRAIS) }
    })
    a.amphore(-0.62, 0.72, 1.05)
    a.panier(-0.2, 0.95, 0.95, [206, 172, 96])
    a.sacs(0.05, -0.1, 2)
  })
}
/** l'aire du premier champ : de la terre damée à la batte, une bordure de pierres, ce qu'il reste de la dernière airée */
function airette(a: Atelier, x: number, z: number, moisson: boolean): void {
  const { m } = a
  const R = alea(9341)
  const y = (u: number, v: number) => sol(a, u, v)
  talus(m, R, x, y, z, 1.2, 0.045, MAT.ENDUIT, [188, 160, 116], { seg: 22, rangs: 4, rug: 0.05 })
  for (let i = 0; i < 27; i++) {
    const c = (i / 27) * 2 * PI
    if (c > 0.95 && c < 1.85) continue // on y entre par l'est
    const [l, h, p] = [0.115 + R() * 0.04, 0.07 + R() * 0.05, 0.075 + R() * 0.03]
    const t = nuancer(meler(C.pierre, C.terre, 0.25), 0.78 + R() * 0.32)
    a.dans(x + sin(c) * 1.25, y(x, z) - 0.02, z + cos(c) * 1.25, c + (R() - 0.5) * 0.16, () => surface(m, 7, 3, (u, k) => {
      const b = u * 2 * PI
      const q = Math.max(0, cos((k * PI) / 2)) ** 0.55 * (1 + 0.14 * sin(b * 3 + i * 1.9))
      return [cos(b) * l * q, sin((k * PI) / 2) ** 0.8 * h + 0.012 * sin(b * 2 + i) * k, sin(b) * p * q]
    }, MAT.ROCHE, () => t, { envers: true }))
  }
  bribes(m, R, x, (u, v) => y(u, v) + 0.045 * (1 - Math.hypot(u - x, v - z) / 1.2), z, 1.05, 150, [0.13, 0.014], [[222, 186, 112], [198, 160, 88], [236, 206, 140]], { mat: MAT.CHAUME, haut: 0.03 })
  if (moisson) {
    talus(m, R, x - 0.3, y(x, z) + 0.03, z - 0.25, 0.4, 0.22, MAT.UNI, [216, 172, 92], { seg: 12, rangs: 4, rug: 0.08 })
    for (const [u, v, k] of [[0.45, -0.55, 0.9], [0.1, -0.85, 1], [-0.45, 0.68, 0.85]]) gerbe(m, x + u, y(x, z) + 0.02, z + v, k)
  } else botte(m, R, x - 0.2, y(x, z) + 0.03, z - 0.3, 0.8, 0.17, 0.5)
  // le fléau et la pelle à vanner
  fil(m, [[x + 0.2, 0.09, z + 0.75, 0.015], [x + 0.75, 0.1, z + 0.1, 0.014]], MAT.BOIS, C.boisClair, 5)
  fil(m, [[x + 0.76, 0.1, z + 0.08, 0.008], [x + 0.8, 0.09, z + 0.02, 0.008]], MAT.CHAUME, CORDE, 3)
  fil(m, [[x + 0.8, 0.09, z + 0.02, 0.02], [x + 0.58, 0.1, z - 0.24, 0.024]], MAT.BOIS, C.bois, 6, { bouts: true })
}
/** l'enclos tressé : des claies fichées en rond, le fourrage au sec sur son râtelier, l'auge creusée dans un tronc */
function parc(a: Atelier, moisson: boolean): void {
  const { m } = a
  const R = alea(9361)
  claie(a, [[-4.75, 1.55], [-5.35, 1.0], [-6.6, 1.05], [-7.35, 2.0], [-7.3, 3.6], [-6.3, 4.5], [-4.95, 4.35], [-4.3, 3.45]], 0.72)
  // la barrière est restée ouverte, appuyée contre son poteau
  tors(m, R, [-4.72, -0.1, 1.55], [-4.7, 1.12, 1.55], 0.055, { seg: 6 })
  tors(m, R, [-4.28, -0.1, 3.4], [-4.3, 1.08, 3.4], 0.055, { seg: 6 })
  a.dans(-4.3, 0, 3.3, 1.05, () => { for (const y of [0.22, 0.48, 0.74]) tors(m, R, [0, y, 0], [1.25, y + 0.04, 0], 0.026, { seg: 5 }); for (const x of [0.12, 0.62, 1.15]) tors(m, R, [x, 0.08, 0.03], [x + 0.03, 0.92, 0.03], 0.024, { seg: 5 }) })
  a.dans(-6.4, sol(a, -6.4, 3.0), 3.0, 1.2, () => {
    for (const s of [-1, 1]) { tors(m, R, [s * 0.6, -0.05, -0.28], [s * 0.6, 0.86, 0.26], 0.036, { seg: 5 }); tors(m, R, [s * 0.6, -0.05, 0.28], [s * 0.6, 0.86, -0.26], 0.036, { seg: 5 }) }
    tors(m, R, [-0.72, 0.42, 0], [0.72, 0.42, 0], 0.036, { seg: 5 })
    botte(m, R, 0, 0.42, 0.02, 1.25, 0.2, 0.03, moisson ? [198, 180, 104] : [170, 152, 100])
  })
  a.dans(-5.6, sol(a, -5.6, 3.9), 3.9, -0.25, () => {
    surface(m, 8, 8, (u, v) => { const c = PI + v * PI; return [-0.6 + 1.2 * (1 - u), 0.3 + sin(c) * 0.23, cos(c) * 0.24] }, MAT.BOIS, (u) => nuancer(ECORCE, 0.85 + 0.25 * Math.abs(sin(u * 9))), { envers: true, du: 1.2, dv: 0.7 })
    surface(m, 8, 6, (u, v) => { const c = PI + v * PI; return [-0.54 + 1.08 * u, 0.3 + sin(c) * 0.15, -cos(c) * 0.19] }, MAT.BOIS, () => [116, 88, 60], { envers: true, du: 1.1, dv: 0.5 })
    m.quad([-0.52, 0.24, 0.17], [0.52, 0.24, 0.17], [0.52, 0.24, -0.17], [-0.52, 0.24, -0.17], MAT.BRONZE, EAU)
    for (const s of [-1, 1]) { m.quad([s * 0.6 - 0.05, 0.3, 0.24], [s * 0.6 + 0.05, 0.3, 0.24], [s * 0.6 + 0.05, 0.3, -0.24], [s * 0.6 - 0.05, 0.3, -0.24], MAT.BOIS, FRAIS); eclat(m, R, s * 0.42, 0.04, 0.16, 0.13, MAT.ROCHE, C.pierre, 0.12, 0.7) }
  })
}
/** niveau 2 : la longère à pans de bois, son four et son bûcher */
function longere(a: Atelier, saison: Saison3D): void {
  const { m } = a
  const [w, d, h] = [4.4, 3, 1.85]
  m.boite(0, -0.1, 0, w + 0.16, 0.5, d + 0.16, MAT.MOELLON, C.pierre)
  a.maison(w, d, h, { toit: MAT.CHAUME, t: P.creme, fen: [-1.35, 1.35], volet: P.vert, cheminee: -1.2, pente: 1.75, bande: null, soub: false })
  const R = alea(9401)
  const baies: [number, number, number, number][] = [[0, 0, 1.0, 1.5], ...[-1.35, 1.35].map((x): [number, number, number, number] => [x, h * 0.42 - 0.08, 0.72, 0.72])]
  a.dans(0, 0, d / 2, 0, () => panDeBois(a, R, w, 0.4, h, { t: [206, 180, 140], poteaux: [-0.68, 0.68, -1.8, 1.8], echarpes: [[-0.8, -1.05], [0.8, 1.05]], baies, trous: [[-1.02, 0.62, 0.17, 0.13], [2.0, 1.05, 0.14, 0.24]] }))
  for (const i of [1, 2, 3]) a.dans(0, 0, 0, (i * PI) / 2, () => {
    const l = i % 2 ? d : w
    a.dans(0, 0, (i % 2 ? w : d) / 2, 0, () => panDeBois(a, R, l, 0.4, h, { t: [206, 180, 140], comble: i % 2 ? 1.75 : undefined, poteaux: i % 2 ? [0.04] : [-0.75, 0.72], traverses: [1.12], echarpes: [[-l / 2 + 0.15, i % 2 ? -0.12 : -0.85], [l / 2 - 0.15, i % 2 ? 0.14 : 0.85]], cornieres: i === 2, trous: i === 1 ? [[0.62, 1.42, 0.26, 0.17]] : i === 2 ? [[-0.1, 0.74, 0.34, 0.2], [1.5, 1.45, 0.26, 0.16]] : [[-0.7, 0.72, 0.24, 0.22]] }))
  })
  // le mur du nord, celui que voit la route : le bois à l'abri, le banc, les jarres
  a.dans(0, 0, -d / 2 - 0.36, PI, () => {
    bucher(a, R, -1.5, 0, 0.05, 1.15, 7, 0, 0.42)
    porteJarres(a, R, -0.62, 0, 0.22, 0.3, 1.25)
    a.panier(-0.3, 0.12, 1.05)
  })
  // les rives se croisent au faîte : on reconnaît la longère à sa découpe sur la mer
  for (const s of [-1, 1]) rives(m, R, s * (w / 2 + 0.39), h + 1.95, d / 2 + 0.35, 1.75 / (d / 2))
  tonnelle(a, R, 1.5, 2.45, 1.75, 1.25, 1.95, saison)
  // la porte haute du fenil, son foin qui déborde et la perche qui le monte
  a.dans(w / 2 + 0.07, 0, 0, PI / 2, () => {
    m.quad([-0.3, h + 0.16, 0.012], [0.3, h + 0.16, 0.012], [0.3, h + 0.8, 0.012], [-0.3, h + 0.8, 0.012], MAT.UNI, C.noir)
    for (const [p, q] of [[[-0.34, h + 0.12], [-0.34, h + 0.86]], [[0.34, h + 0.12], [0.34, h + 0.86]], [[-0.42, h + 0.84], [0.42, h + 0.84]], [[-0.42, h + 0.12], [0.42, h + 0.12]]]) madrier(m, [p[0], p[1], 0.04], [q[0], q[1], 0.04], 0.08, 0.08, C.bois)
    botte(m, R, -0.02, h + 0.2, 0.06, 0.52, 0.13, 0.03, [196, 168, 98])
    bribes(m, R, 0, h + 0.17, 0.12, 0.3, 26, [0.2, 0.012], [[214, 184, 112], [186, 156, 88]], { mat: MAT.CHAUME, haut: 0.12, ez: 0.3 })
    a.dans(0.38, h + 0.18, 0.08, -1.95, () => { for (let i = 0; i < 3; i++) m.boite(-0.1 - i * 0.18, 0, 0, 0.17, 0.62, 0.035, MAT.BOIS, nuancer(P.vert, 0.8 + R() * 0.25)); for (const y of [0.1, 0.48]) m.boite(-0.28, y, 0.025, 0.54, 0.06, 0.02, MAT.BOIS, C.bois) })
    tors(m, R, [0, h + 1.12, -0.3], [0.02, h + 1.16, 0.95], 0.055, { seg: 6 })
    fil(m, [[0.02, h + 1.14, 0.86, 0.012], [0.02, h + 0.1, 0.86, 0.012]], MAT.CHAUME, CORDE, 4)
    botte(m, R, 0, h - 0.18, 0.86, 0.6, 0.16, 0.4, [206, 176, 104])
  })
  // le four à pain
  a.dans(2.75, 0, 0.55, 0.3, () => {
    m.boite(0, 0, 0, 1.05, 0.5, 1.05, MAT.MOELLON, C.pierre)
    m.galbe(0, 0.5, 0, [[0.5, 0], [0.47, 0.28], [0.3, 0.52], [0, 0.6]], 14, MAT.ENDUIT, TORCHIS, 1, 2)
    m.poutre([0, 0.68, 0.38], [0, 0.68, 0.51], 0.18, MAT.UNI, C.noir, 12)
    m.boite(0, 0.46, 0.55, 0.5, 0.05, 0.25, MAT.PIERRE, C.pierreSombre, true)
    a.fumee(0, 1.15, -0.1, 0.4)
  })
  // les bûches sous l'avant-toit, l'ail et les herbes pendus au linteau
  for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) m.poutre([-2.08 + i * 0.13, 0.08 + j * 0.115, 1.6], [-2.08 + i * 0.13, 0.08 + j * 0.115, 1.95], 0.058, MAT.BOIS, nuancer(C.bois, 0.8 + m.rnd() * 0.4), 6)
  for (let i = 0; i < 5; i++) m.sphere(0.62 + (i % 2) * 0.05, 1.42 - i * 0.08, 1.63, 0.04, MAT.UNI, [214, 200, 176], 6)
  m.boite(1.35, 0.42, 1.78, 0.9, 0.05, 0.3, MAT.BOIS, C.boisClair, true)
  for (const x of [1, 1.7]) m.boite(x, 0, 1.78, 0.07, 0.42, 0.26, MAT.BOIS, C.bois)
}
/** un auvent en appentis, sur la façade : couverture, chevrons, et la rive */
function auvent(a: Atelier, w: number, y0: number, y1: number, z0: number, z1: number, t: Teinte): void {
  const { m } = a
  m.quad([-w / 2, y1 + 0.12, z1], [w / 2, y1 + 0.12, z1], [w / 2, y0 + 0.12, z0], [-w / 2, y0 + 0.12, z0], MAT.TUILE, t)
  m.quad([w / 2, y1, z1], [-w / 2, y1, z1], [-w / 2, y0, z0], [w / 2, y0, z0], MAT.BOIS, C.boisSombre)
  m.quad([-w / 2, y1, z1], [w / 2, y1, z1], [w / 2, y1 + 0.12, z1], [-w / 2, y1 + 0.12, z1], MAT.UNI, nuancer(t, 0.85))
  for (const s of [-1, 1]) m.quad([(s * w) / 2, y1, z1], [(s * w) / 2, y0, z0], [(s * w) / 2, y0 + 0.12, z0], [(s * w) / 2, y1 + 0.12, z1], MAT.UNI, nuancer(t, 0.85))
  const nb = Math.round(w / 0.3)
  for (let i = 0; i <= nb; i++) {
    const x = -w / 2 + (i * w) / nb
    m.poutre([x, y1 + 0.13, z1 + 0.02], [x, y0 + 0.13, z0], 0.05, MAT.UNI, nuancer(t, 0.8 + m.rnd() * 0.35), 6)
    if (i % 2) m.poutre([x, y1 - 0.03, z1 + 0.05], [x, y0 - 0.03, z0], 0.035, MAT.BOIS, C.boisSombre, 4)
  }
}
/** la tonnelle : quatre fourches, des perches en travers, et la vigne qui a tout pris ; dessous, il fait bon */
function tonnelle(a: Atelier, R: () => number, x: number, z: number, w: number, d: number, h: number, saison: Saison3D): void {
  const { m } = a
  a.dans(x, 0, z, 0, () => {
    for (const u of [-1, 1]) for (const v of [-1, 1]) tors(m, R, [u * w * 0.5, -0.1, v * d * 0.5], [u * w * 0.49, h, v * d * 0.48], 0.055, { r2: 0.045, seg: 7, ecorce: 0.5 })
    for (const v of [-1, 1]) tors(m, R, [-w / 2 - 0.25, h, v * d * 0.48], [w / 2 + 0.25, h + 0.02, v * d * 0.48], 0.045, { seg: 6 })
    for (let i = 0; i < 6; i++) tors(m, R, [-w / 2 - 0.05 + (i * (w + 0.1)) / 5, h + 0.05, -d / 2 - 0.2], [-w / 2 - 0.05 + (i * (w + 0.1)) / 5, h + 0.06, d / 2 + 0.22], 0.026, { seg: 5 })
    for (const u of [-1, 1]) brelage(m, [u * w * 0.49, h - 0.03, d * 0.48], [0, 1, 0], 0.06, 3, 0.024)
    // le cep, vieux et tordu, et ses bras
    for (const [u, v, q] of [[-1, 1, 1], [1, -1, 0.8]] as const) {
      fil(m, Array.from({ length: 9 }, (_, i) => [u * w * 0.5 + 0.09 * cos(i * 1.7) * q, (i / 8) * h, v * d * 0.5 + 0.09 * sin(i * 1.7) * q, 0.048 - i * 0.003]), MAT.BOIS, (k) => nuancer([104, 80, 58], 0.8 + 0.25 * Math.abs(sin(k * 2.3))), 6, { rug: (k, s) => 0.2 * sin(k * 3 + s * 2) })
      fil(m, Array.from({ length: 7 }, (_, i) => [u * w * 0.5 - u * (i / 6) * w * 0.9, h + 0.09 + 0.03 * sin(i * 2), v * d * 0.45 - v * (i / 6) * d * 0.5, 0.026 - i * 0.002]), MAT.BOIS, [112, 88, 62], 5)
    }
    if (saison === 'hiver') return
    for (const [u, v, l] of [[-0.3, 0.2, 0.62], [0.32, -0.15, 0.6], [0.05, 0.42, 0.5]]) houppier(m, [u * w, h + 0.13, v * d], [l, 0.15, l * 0.62], 110, 0.115, feuilleDeVigne(saison), { bouquets: 9, port: 'palme' })
    if (saison !== 'printemps') for (let i = 0; i < 7; i++) grappe(m, -w * 0.4 + (i * w * 0.8) / 6, h - 0.08, (i % 3 - 1) * d * 0.3)
  })
}
/** la treille qui grimpe à l'auvent */
function treille(m: Maillage, x: number, y: number, z: number, l: number, saison: Saison3D): void {
  for (let i = 0; i < 6; i++) m.poutre([x + 0.03 * sin(i * 2), (i * y) / 6, z + 0.03 * cos(i * 2)], [x + 0.03 * sin(i * 2 + 2), ((i + 1) * y) / 6, z + 0.03 * cos(i * 2 + 2)], 0.03, MAT.BOIS, C.boisSombre, 5)
  if (saison === 'hiver') return
  houppier(m, [x + l / 2, y, z], [l / 2 + 0.1, 0.16, 0.2], 150, 0.11, feuilleDeVigne(saison), { bouquets: 9, port: 'palme' })
  if (saison !== 'printemps') for (let i = 0; i < 5; i++) grappe(m, x + 0.2 + (i * l) / 5, y - 0.12, z + 0.08)
}
const feuilleDeVigne = (s: Saison3D): V3 => (s === 'automne' ? [168, 84, 44] : s === 'printemps' ? [142, 166, 78] : [112, 138, 66])
function grappe(m: Maillage, x: number, y: number, z: number): void {
  // d'un seul tenant, bosselée et tachetée : le grain se lit, il ne se compte pas
  fil(m, [[x, y + 0.03, z, 0.006], [x, y, z, 0.036], [x + 0.004, y - 0.045, z, 0.042], [x, y - 0.09, z, 0.028], [x, y - 0.135, z, 0.005]], MAT.UNI, (k, s) => nuancer([78, 40, 68], 0.72 + ((k * 2 + s) % 3) * 0.28), 6, { rug: (k, s) => ((k + s) % 2 ? 0.16 : -0.1) })
}
/** niveau 3 : le mas à étage, son auvent de tuiles et sa treille */
function mas(a: Atelier, saison: Saison3D): void {
  const { m } = a
  const [w, d] = [4.6, 3]
  m.boite(0, -0.1, 0, w + 0.14, 0.36, d + 0.14, MAT.MOELLON, C.pierre)
  a.murs(w, d, 0, 1.95, { mur: MAT.ENDUIT, t: P.creme, bande: P.rouge, porte: 0, fen: [-1.55, 1.55], volet: null })
  m.boite(0, 1.95, 0, w + 0.1, 0.1, d + 0.1, MAT.PIERRE, C.pierreClaire, true)
  a.murs(w, d, 2.05, 1.45, { mur: MAT.ENDUIT, t: P.creme, bande: null, porte: null, fen: [-1.5, 0, 1.5], volet: P.bleu, haut: true })
  a.toiture(0, 3.5, 0, w, d, 0.85, MAT.TUILE, C.toit, P.creme, MAT.ENDUIT)
  a.cheminee(1.5, 3.6, -0.6, 0.75)
  // les chaînes d'angle en pierre
  for (const x of [-1, 1]) for (let i = 0; i < 9; i++) m.boite((x * w) / 2, 0.2 + i * 0.36, d / 2, i % 2 ? 0.3 : 0.2, 0.34, i % 2 ? 0.2 : 0.3, MAT.PIERRE, nuancer(C.pierreClaire, 0.88 + m.rnd() * 0.16))
  m.boite(0, 0, 2, 3.7, 0.08, 1, MAT.PIERRE, C.pierreClaire)
  for (const x of [-1.7, -0.6, 0.6, 1.7]) a.colonne(x, 2.35, 0.06, 1.55, 0.07, MAT.BOIS, C.bois)
  m.boite(0, 1.58, 2.35, 3.7, 0.12, 0.13, MAT.BOIS, C.boisSombre, true)
  auvent(a, 3.9, 1.98, 1.66, 1.5, 2.55, C.toit)
  treille(m, -1.78, 1.72, 2.5, 3.2, saison)
  m.boite(-1.2, 0.42, 1.68, 0.95, 0.06, 0.3, MAT.BOIS, C.boisClair, true)
  for (const x of [-1.55, -0.85]) m.boite(x, 0.05, 1.68, 0.08, 0.38, 0.26, MAT.BOIS, C.bois)
  a.amphore(1.3, 1.75, 1.1, 0.06)
}
/** niveau 4 : la villa du domaine, sa galerie de marbre et sa tour-pigeonnier */
function domaine(a: Atelier, saison: Saison3D): void {
  const { m } = a
  const [w, d] = [4.8, 3.1]
  m.boite(0, -0.1, 0, w + 0.24, 0.42, d + 0.24, MAT.PIERRE, C.pierre)
  a.murs(w, d, 0, 2.15, { mur: MAT.PIERRE, t: C.pierreClaire, bande: null, porte: 0, fen: [], volet: null })
  m.boite(0, 2.15, 0, w + 0.16, 0.13, d + 0.16, MAT.MARBRE, P.marbre, true)
  a.murs(w, d, 2.28, 1.6, { mur: MAT.ENDUIT, t: P.ocre, bande: null, porte: null, fen: [-1.6, -0.55, 0.55, 1.6], volet: P.bleu, haut: true })
  // une frise peinte de rinceaux sous le larmier
  m.boite(0, 3.72, d / 2 + 0.02, w, 0.2, 0.04, MAT.ENDUIT, P.bleu)
  for (let i = 0; i < 20; i++) m.sphere(-w / 2 + 0.15 + i * 0.237, 3.82, d / 2 + 0.04, 0.05, MAT.ENDUIT, i % 2 ? C.or : C.creme, 5)
  a.toiture(0, 3.95, 0, w, d, 0.95, MAT.TUILE, C.toit, P.ocre, MAT.ENDUIT, 0.38)
  // la galerie
  m.boite(0, 0, 2.05, 4.9, 0.14, 1.2, MAT.MARBRE, P.marbre)
  for (const x of [-2.2, -1.1, 1.1, 2.2]) a.colonne(x, 2.45, 0.14, 1.72, 0.12)
  m.boite(0, 1.86, 2.45, 4.75, 0.2, 0.3, MAT.MARBRE, P.marbre, true)
  for (let i = 0; i <= 12; i++) a.triglyphe(-2.25 + i * 0.375, 1.88, 2.61, 0.14, 0.15)
  auvent(a, 5, 2.4, 2.08, 1.55, 2.75, C.toit)
  // la mosaïque du seuil, un épi d'or sur fond bleu
  for (let i = 0; i < 11; i++) for (let j = 0; j < 7; j++) {
    const e = Math.abs(i - 5) === (j < 5 ? 5 - j : 9) - 2 || i === 5
    m.quad([-0.53 + i * 0.097, 0.146, 1.73 + j * 0.097 + 0.09], [-0.44 + i * 0.097, 0.146, 1.73 + j * 0.097 + 0.09], [-0.44 + i * 0.097, 0.146, 1.73 + j * 0.097], [-0.53 + i * 0.097, 0.146, 1.73 + j * 0.097], MAT.UNI, i % 10 === 0 || j % 6 === 0 ? P.rouge : e ? C.or : nuancer(P.bleu, 0.85 + m.rnd() * 0.3))
  }
  treille(m, 1.15, 2, 2.72, 1.25, saison)
  for (const x of [-1.65, 1.65]) {
    m.tour(x, 0.14, 1.95, [[0.13, 0], [0.24, 0.12], [0.26, 0.32], [0.29, 0.36], [0.22, 0.34]], 12, MAT.UNI, C.argile)
    houppier(m, [x, 0.78, 1.95], [0.3, 0.32, 0.3], 60, 0.1, [96, 116, 66], { bouquets: 4 })
  }
  // la tour : trois niveaux, des boulins où nichent les pigeons
  a.dans(1.75, 0, -0.75, 0, () => {
    m.boite(0, 0, 0, 1.9, 6.1, 1.9, MAT.PIERRE, C.pierreClaire)
    pigeonnier(a, saison)
    for (const y of [4.55, 6]) m.boite(0, y, 0, 2.1, 0.12, 2.1, MAT.MARBRE, P.marbre, true)
    for (let i = 0; i < 4; i++) a.dans(0, 0, 0, (i * PI) / 2, () => {
      for (let u = 0; u < 4; u++) for (let v = 0; v < 3; v++) {
        m.quad([-0.675 + u * 0.4, 4.85 + v * 0.34, 0.961], [-0.525 + u * 0.4, 4.85 + v * 0.34, 0.961], [-0.525 + u * 0.4, 5.04 + v * 0.34, 0.961], [-0.675 + u * 0.4, 5.04 + v * 0.34, 0.961], MAT.UNI, C.noir)
        m.boite(-0.6 + u * 0.4, 4.81 + v * 0.34, 0.99, 0.24, 0.035, 0.1, MAT.PIERRE, C.pierre, true)
      }
    })
    m.pavillon(0, 6.12, 0, 1.9, 1.9, 0.85, MAT.TUILE, C.toit, 0.28)
    m.sphere(0, 7.05, 0, 0.12, MAT.BRONZE, C.or, 10)
    for (const [x, z, b] of [[0.9, 0.5, 1], [-0.4, 1.05, 0], [0.5, 1.05, 0.4]]) posee(m, x, x > 0.8 ? 6.12 : 4.67, z, b)
  })
}

// ── Les communs ──────────────────────────────────────────────────────────────

function grange(a: Atelier, n: number): void {
  const { m } = a
  const h = [0, 0, 2, 2.2, 2.6][n]
  for (const x of [-1.8, 0, 1.8]) for (const z of [-1.2, 1.2]) {
    if (n >= 3) {
      m.boite(x, 0, z, 0.32, h - 0.1, 0.32, MAT.PIERRE, C.pierreClaire)
      m.boite(x, h - 0.16, z, 0.42, 0.1, 0.42, MAT.PIERRE, C.pierre, true)
    } else {
      m.boite(x, 0, z, 0.3, 0.22, 0.3, MAT.PIERRE, C.pierre)
      m.poutre([x, 0.1, z], [x, h, z], 0.1, MAT.BOIS, C.bois, 7, 0.085)
      if (z > 0) for (const s of [-1, 1]) if (Math.abs(x + s * 0.5) < 2) m.poutre([x, h - 0.55, z], [x + s * 0.5, h, z], 0.05, MAT.BOIS, C.boisSombre, 5)
    }
  }
  if (n >= 3) {
    a.mur(-1.95, 1.95, 0, h, -1.2, [], MAT.MOELLON, C.pierre)
    a.dans(0, 0, -1.3, PI, () => a.mur(-1.95, 1.95, 0, h, 0.02, [], MAT.MOELLON, C.pierre))
    m.boite(0, 0, -1.25, 3.9, h, 0.08, MAT.MOELLON, C.pierre)
  } else {
    a.planches(-1.85, 1.85, 0.1, h, -1.18, C.boisClair, 0.2)
    a.dans(0, 0, -1.24, PI, () => a.planches(-1.85, 1.85, 0.1, h, 0, C.bois, 0.2))
  }
  for (const z of [-1.2, 1.2]) m.boite(0, h - 0.06, z, 4, 0.16, 0.2, MAT.BOIS, C.bois, true)
  // le fenil : un plancher à mi-toit d'où déborde le foin
  m.boite(-0.95, h - 0.02, -0.1, 1.9, 0.07, 2.3, MAT.BOIS, C.boisClair, true)
  a.toiture(0, h, 0, 3.9, 2.6, [0, 0, 1.35, 0.8, 0.95][n], n >= 3 ? MAT.TUILE : MAT.CHAUME, n >= 3 ? C.toit : C.chaume, n >= 3 ? P.sable : C.boisClair, n >= 3 ? MAT.ENDUIT : MAT.BOIS, 0.35)
  habillerGrange(a, n, h, [0, 0, 1.35, 0.8, 0.95][n])
  for (let i = 0; i < 3; i++) gerbe(m, 1.5 - (i % 3) * 0.38, 0, 0.3 + (i % 2) * 0.12, 0.9)
  // la fourche, l'araire et le joug
  m.poutre([-1.62, 0, 0.95], [-1.72, 1.55, 1.08], 0.018, MAT.BOIS, C.boisClair, 5)
  for (const s of [-1, 0, 1]) m.poutre([-1.72, 1.5, 1.08], [-1.73 + s * 0.09, 1.82, 1.1], 0.012, MAT.BOIS, C.boisClair, 4)
  a.dans(0.15, 0, 0.75, 1.2, () => {
    m.poutre([0, 0.12, -0.5], [0, 0.55, 1.1], 0.045, MAT.BOIS, C.bois, 6, 0.035)
    m.poutre([0, 0.05, 0.12], [0, 0.95, -0.62], 0.038, MAT.BOIS, C.bois, 6, 0.025)
    m.poutre([0, 0.12, -0.32], [0, 0.03, 0.32], 0.055, MAT.BRONZE, C.bronze, 6, 0.012)
  })
  for (const s of [-1, 1]) m.poutre([1.8, 1.35, 1.34 - 0.02], [1.8 + s * 0.42, 1.28, 1.34], 0.045, MAT.BOIS, C.boisClair, 6, 0.03)
}

function puits(a: Atelier, x: number, z: number, n: number): void {
  const { m } = a
  const riche = n >= 4
  m.tour(x, -0.1, z, [[0.52, 0], [0.5, 0.7], [0.56, 0.72], [0.56, 0.8], [0.36, 0.8], [0.35, 0.1]], 16, riche ? MAT.MARBRE : n >= 3 ? MAT.PIERRE : MAT.MOELLON, riche ? P.marbre : C.pierre)
  m.tour(x, 0.32, z, [[0.36, 0], [0, 0.005]], 14, MAT.BRONZE, EAU)
  for (const s of [-1, 1]) m.poutre([x + s * 0.58, 0, z], [x + s * 0.5, 1.75, z], 0.05, MAT.BOIS, C.boisSombre, 6)
  m.poutre([x - 0.68, 1.5, z], [x + 0.68, 1.5, z], 0.06, MAT.BOIS, C.bois, 8)
  for (let i = 0; i < 6; i++) m.tour(x - 0.12 + i * 0.045, 1.5, z, [[0.07, -0.02], [0.08, 0], [0.07, 0.02]], 8, MAT.UNI, C.chaume)
  m.poutre([x + 0.68, 1.5, z], [x + 0.7, 1.28, z + 0.12], 0.02, MAT.BOIS, C.boisClair, 5)
  m.poutre([x, 1.44, z], [x, 1.02, z], 0.013, MAT.UNI, C.chaume, 4)
  m.tour(x, 0.8, z, [[0.09, 0], [0.12, 0.2], [0.1, 0.19]], 10, MAT.BOIS, C.bois)
  if (n >= 3) a.toiture(x, 1.78, z, 1.15, 0.75, 0.32, MAT.TUILE, C.toit, C.boisSombre, MAT.BOIS, 0.14)
  a.amphore(x - 0.72, z + 0.42, 1)
  m.boite(x + 0.2, 0, z + 0.62, 0.8, 0.05, 0.4, MAT.PIERRE, C.pierreSombre)
}

/** le potager : des billons de terre meuble, dont on remonte les sillons */
function potager(a: Atelier, n: number, saison: Saison3D): void {
  const { m } = a
  const R = alea(7700 + n)
  const rangs = n === 1 ? 3 : 5
  const l = n >= 2 ? 4 : 3
  const x0 = 0.4
  const fin = 5.4 + rangs * RANG - 0.25
  for (let j = 0; j < rangs; j++) {
    const z = 5.4 + j * RANG
    billon(m, R, x0, l, z, (u, v) => sol(a, u, v))
    if (saison === 'hiver' && j % 3) continue // la terre se repose ; seuls les choux tiennent
    for (let i = 0; i < l / 0.42 - 1; i++) {
      const x = x0 + 0.25 + i * 0.42
      if (j % 3 === 0) chou(m, x, 0.14, z, 0.85 + m.rnd() * 0.35)
      else if (j % 3 === 1) {
        // des fèves sur leurs rames
        for (const s of [-1, 1]) brin(m, [x + s * 0.09, 0.1, z], [x, 0.86, z], 0.01, C.boisClair, 0.008, MAT.BOIS)
        houppier(m, [x, 0.48, z], [0.12, 0.32, 0.1], 16, 0.075, [104, 130, 62], { bouquets: 3 })
        for (let k = 0; k < 2; k++) brin(m, [x + 0.09, 0.42 + k * 0.17, z + 0.05], [x + 0.1, 0.31 + k * 0.17, z + 0.06], 0.013, [128, 150, 74], 0.006)
      } else for (let k = 0; k < 6; k++) brin(m, [x, 0.13, z], [x + cos(k * 1.05) * 0.1, 0.36 + (k % 2) * 0.06, z + sin(k * 1.05) * 0.08], 0.014, nuancer([96, 124, 72], 0.9 + (k % 3) * 0.12), 0.003)
    }
  }
  // la clôture suit la fortune : osier, puis lices, puis muret
  const bord: [number, number][] = [[-0.4, 5], [-0.4, fin], [x0 + l + 0.1, fin]]
  if (n <= 2) claie(a, bord, 0.5)
  else {
    m.boite(-0.42, 0, (5 + fin) / 2, 0.22, 0.42, fin - 5, MAT.MOELLON, C.pierre)
    m.boite((x0 + l - 0.4) / 2, 0, fin, x0 + l + 0.6, 0.42, 0.22, MAT.MOELLON, C.pierre)
    m.boite((x0 + l - 0.4) / 2, 0.42, fin, x0 + l + 0.7, 0.06, 0.3, MAT.PIERRE, C.pierreClaire)
  }
  if (n <= 2) {
    // l'épouvantail
    const [x, z] = [x0 + l - 0.6, fin - 0.22]
    m.poutre([x, 0, z], [x, 1.35, z], 0.028, MAT.BOIS, C.bois, 5)
    m.poutre([x - 0.48, 1.02, z], [x + 0.48, 1.06, z], 0.022, MAT.BOIS, C.bois, 5)
    m.galbe(x, 0.5, z, [[0.24, 0], [0.17, 0.3], [0.2, 0.52], [0.06, 0.62]], 9, MAT.TISSU, [128, 104, 74], 0.5, 2)
    for (const s of [-1, 1]) m.poutre([x + s * 0.12, 1.02, z], [x + s * 0.42, 0.98, z], 0.07, MAT.TISSU, [120, 96, 70], 6, 0.09)
    m.sphere(x, 1.25, z, 0.11, MAT.CHAUME, PAILLE, 8)
    m.tour(x, 1.3, z, [[0.26, 0], [0.12, 0.05], [0.09, 0.16], [0, 0.17]], 10, MAT.CHAUME, nuancer(PAILLE, 0.7))
  }
  a.panier(x0 + l + 0.35, 7.6, 1.1, [118, 136, 66])
}
function chou(m: Maillage, x: number, y: number, z: number, k: number): void {
  const t: V3 = [126, 144, 100]
  m.sphere(x, y + 0.08 * k, z, 0.07 * k, MAT.UNI, nuancer(t, 1.15), 7)
  for (let i = 0; i < 9; i++) {
    const b = i * 2.4
    const [r, h] = [(i < 4 ? 0.09 : 0.16) * k, (i < 4 ? 0.16 : 0.1) * k]
    const [c, s] = [cos(b), sin(b)]
    const w = 0.075 * k
    const u = nuancer(t, 0.75 + (i % 3) * 0.15)
    m.quad([x + c * 0.03, y + 0.02, z + s * 0.03], [x + c * r * 0.7 - s * w, y + h * 0.6, z + s * r * 0.7 + c * w], [x + c * r, y + h, z + s * r], [x + c * r * 0.7 + s * w, y + h * 0.6, z + s * r * 0.7 - c * w], MAT.UNI, u)
  }
}

/** un rang de vigne sur fil et piquets */
function vigne(a: Atelier, x0: number, x1: number, z: number, saison: Saison3D): void {
  const { m } = a
  const nb = Math.round((x1 - x0) / 0.85)
  const l = (x1 - x0) / nb
  for (let i = 0; i <= nb; i++) {
    const x = x0 + i * l
    m.poutre([x, -0.1, z], [x, 1.05, z], 0.028, MAT.BOIS, C.bois, 5)
    if (i === nb) break
    for (const y of [0.55, 0.95]) brin(m, [x, y, z], [x + l, y, z], 0.007, OSIER)
    // le cep, noueux, et ses deux bras
    const c = x + l / 2
    const p: V3[] = [[c, -0.05, z], [c + 0.05, 0.18, z + 0.03], [c - 0.02, 0.36, z - 0.02], [c + 0.02, 0.53, z]]
    for (let j = 0; j < 3; j++) m.poutre(p[j], p[j + 1], 0.045 - j * 0.007, MAT.BOIS, C.boisSombre, 6, 0.038 - j * 0.007)
    for (const s of [-1, 1]) m.poutre(p[3], [c + s * l * 0.42, 0.6, z], 0.02, MAT.BOIS, C.boisSombre, 5, 0.01)
    if (saison === 'hiver') continue
    houppier(m, [c, 0.78, z], [l * 0.5, 0.26, 0.17], 48, 0.135, feuilleDeVigne(saison), { bouquets: 5, port: 'palme' })
    if (saison !== 'printemps') for (const s of [-1, 1]) grappe(m, c + s * 0.2, 0.56, z + s * 0.13)
  }
}

function moulin(a: Atelier, n: number, saison: Saison3D): void {
  const { m } = a
  const [h, r] = n >= 4 ? [5.1, 1.06] : [4, 1.02]
  const ax = MOULIN.y[n]
  /** le rayon de la tour, qui se resserre en montant */
  const au = (y: number) => 1.34 - ((1.34 - r) * (y - 0.72)) / (h - 0.72)
  a.dans(MOULIN.x, 0, MOULIN.z, MOULIN.a, () => {
    m.tour(0, 0, 0, [[1.42, 0], [1.38, 0.72], [1.33, 0.78]], 22, MAT.MOELLON, C.pierre)
    m.tour(0, 0.72, 0, [[1.34, 0], [r, h - 0.72]], 26, n >= 4 ? MAT.PIERRE : MAT.ENDUIT, n >= 4 ? C.pierreClaire : P.creme)
    m.tour(0, h - 0.16, 0, [[r + 0.02, 0], [r + 0.13, 0.08], [r + 0.13, 0.16], [0, 0.16]], 22, MAT.PIERRE, C.pierreClaire)
    if (n >= 4) for (const y of [1.75, 3.2]) m.tour(0, y, 0, [[au(y) - 0.02, 0], [au(y) + 0.06, 0.02], [au(y) + 0.06, 0.1], [au(y) - 0.02, 0.12]], 22, MAT.MARBRE, P.marbre)
    else m.tour(0, 0.8, 0, [[1.345, 0], [1.33, 0.22]], 26, MAT.ENDUIT, P.bleu)
    // la calotte de bardeaux, qui pivote pour prendre le vent
    const Y = [[1.38, 0], [1.12, 0.42], [0.76, 0.86], [0.36, 1.22], [0, 1.45]]
    for (let i = 0; i < 4; i++) m.tour(0, h + Y[i][1] - 0.02, 0, [[Y[i][0] + 0.03, 0], [Y[i][0] + 0.03, 0.05], [Y[i + 1][0], Y[i + 1][1] - Y[i][1] + 0.05]], 20, n >= 4 ? MAT.TUILE : MAT.CHAUME, nuancer(n >= 4 ? C.toit : C.chaume, 0.88 + i * 0.05))
    m.poutre([0, h + 1.35, 0], [0, h + 2, 0], 0.03, MAT.BOIS, C.boisSombre, 5)
    if (n >= 4) {
      m.sphere(0, h + 1.62, 0, 0.09, MAT.BRONZE, C.or, 8)
      m.quad([0, h + 1.8, 0], [0.55, h + 1.76, 0.1], [0.55, h + 1.98, 0.1], [0, h + 2, 0], MAT.BRONZE, C.bronze)
    }
    habillerMoulin(a, n, h, r, au, saison)
    // la queue du moulin, qu'on pousse pour l'orienter
    m.poutre([0, h + 0.1, -1.15], [0, 0.95, -1.72], 0.055, MAT.BOIS, C.bois, 6)
    m.poutre([0, ax, r - 0.35], [0, ax, r + 0.12], 0.17, MAT.BOIS, C.boisSombre, 10)
    a.porte(0, 0, 1.37, 0.72, 1.5)
    a.fenetre(0, h * 0.5, au(h * 0.5) + 0.03, 0.34, 0.42, null)
    // la meule usée contre le mur, les sacs qui attendent
    m.poutre([0.86, 0.42, 1.12], [0.97, 0.42, 1.24], 0.42, MAT.PIERRE, C.pierre, 18)
    m.poutre([0.95, 0.42, 1.22], [0.98, 0.42, 1.25], 0.07, MAT.UNI, C.noir, 9)
    for (const [x, z] of [[-0.8, 1.3], [-1.05, 1.1], [-0.95, 1.45]]) sac(m, x, 0, z, 1.15)
  })
}

/** la citerne, son balancier, et la rigole qui mène l'eau au potager */
function bassin(a: Atelier, n: number): void {
  const { m } = a
  const [mat, t] = n >= 4 ? [MAT.MARBRE, P.marbre] : [MAT.PIERRE, C.pierreClaire]
  const [x, z] = [5.55, 5]
  for (const s of [-1, 1]) {
    m.boite(x, 0, z + s * 0.4, 1.15, 0.42, 0.13, mat, t)
    m.boite(x + s * 0.51, 0, z, 0.13, 0.42, 0.72, mat, t)
  }
  eau(m, x, 0.34, z, 0.95, 0.7)
  m.boite(4.88, 0.22, z - 0.05, 0.24, 0.06, 0.16, mat, t)
  for (const s of [-1, 1]) m.boite(2.62, -0.05, 4.95 + s * 0.15, 4.5, 0.12, 0.09, MAT.PIERRE, C.pierre)
  eau(m, 2.62, 0.03, 4.95, 4.5, 0.22)
  // le chadouf : une perche en balance, un seau, une pierre
  m.poutre([5.9, -0.1, 5.66], [5.9, 1.62, 5.6], 0.06, MAT.BOIS, C.boisSombre, 6)
  m.poutre([6.45, 1.2, 5.95], [5.1, 2.25, 5.08], 0.035, MAT.BOIS, C.bois, 6, 0.022)
  m.sphere(6.45, 1.12, 5.95, 0.15, MAT.ROCHE, C.pierreSombre, 7)
  m.poutre([5.12, 2.23, 5.09], [5.3, 0.75, 5], 0.01, MAT.UNI, C.chaume, 4)
  m.tour(5.3, 0.52, 5, [[0.08, 0], [0.12, 0.2], [0.1, 0.19]], 9, MAT.BOIS, C.bois)
}

function silo(a: Atelier, x: number, z: number): void {
  const { m } = a
  m.tour(x, -0.4, z, [[1, 0], [1, 0.62]], 20, MAT.MOELLON, C.pierre)
  m.galbe(x, 0.2, z, [[0.96, 0], [1, 0.7], [0.82, 1.5], [0.36, 2.05], [0, 2.2]], 20, MAT.ENDUIT, P.sable, 1, 3)
  m.tour(x, 0.85, z, [[0.995, 0], [1.01, 0.02], [1.005, 0.2], [0.985, 0.22]], 20, MAT.ENDUIT, P.rouge)
  m.tour(x, 2.32, z, [[0.17, 0], [0.19, 0.06], [0, 0.12]], 10, MAT.BOIS, C.bois)
  a.dans(x, 0, z, 1.75, () => {
    m.boite(0, 0.55, 0.98, 0.42, 0.42, 0.1, MAT.BOIS, C.boisSombre)
    m.boite(0, 0.59, 1.04, 0.34, 0.34, 0.03, MAT.BOIS, C.boisClair)
    // l'échelle, jusqu'à la trappe du haut
    for (const s of [-1, 1]) m.poutre([-0.75 + s * 0.16, -0.05, 1.15], [-0.45 + s * 0.12, 2.05, 0.35], 0.022, MAT.BOIS, C.bois, 5)
    for (let i = 1; i < 8; i++) m.poutre([-0.9 + i * 0.037, i * 0.26, 1.15 - i * 0.1], [-0.6 + i * 0.037, i * 0.26, 1.15 - i * 0.1], 0.015, MAT.BOIS, C.boisClair, 4)
  })
}

/** Déméter de marbre : voilée, la torche levée, les épis d'or au creux du bras */
function demeter(m: Maillage, x: number, z: number): void {
  m.boite(x, -0.05, z, 0.95, 0.17, 0.95, MAT.PIERRE, C.pierre)
  m.boite(x, 0.12, z, 0.66, 0.42, 0.66, MAT.MARBRE, nuancer(P.marbre, 0.94))
  m.boite(x, 0.54, z, 0.76, 0.07, 0.76, MAT.MARBRE, P.marbre, true)
  m.dans(x, 0.61, z, 0.25, () => {
    const t = P.marbre
    const M = MAT.MARBRE
    drape(m, 0, 0, 0, [[0.18, 0, 0.14], [0.165, 0.05, 0.14], [0.15, 0.25, 0.11, 0.006, 0.01], [0.145, 0.42, 0.07, 0.01, 0.006], [0.118, 0.56, 0.04, 0.006]], 0.78, 11, M, t, 36)
    // le manteau, jeté en biais, puis le buste
    drape(m, 0, 0, 0, [[0.172, 0.3, 0.1, 0.012, 0.004], [0.158, 0.44, 0.1, 0.01], [0.128, 0.57, 0.05, 0.004], [0.145, 0.7, 0.04], [0.138, 0.785, 0.02], [0.09, 0.83, 0], [0.045, 0.85, 0]], 0.74, 9, M, nuancer(t, 0.96), 34)
    m.poutre([0, 0.82, 0], [0, 0.9, 0.008], 0.037, M, t, 9, 0.032)
    m.sphere(0, 0.945, 0.014, 0.056, M, t, 12, 0.07)
    m.poutre([0, 0.962, 0.066], [0, 0.934, 0.08], 0.007, M, t, 5, 0.01)
    for (const s of [-1, 1]) {
      m.sphere(s * 0.022, 0.957, 0.065, 0.0085, M, nuancer(t, 0.86), 6, 0.006)
      fil(m, [[s * 0.008, 0.969, 0.0705, 0.002], [s * 0.022, 0.9745, 0.0655, 0.0036], [s * 0.038, 0.967, 0.0545, 0.0016]], M, nuancer(t, 0.93), 5)
      // les boucles qui sortent du voile
      m.poutre([s * 0.05, 0.955, 0.02], [s * 0.066, 0.8, 0.055], 0.018, M, nuancer(t, 0.85), 6, 0.01)
    }
    fil(m, [[-0.0135, 0.9165, 0.0655, 0.001], [-0.005, 0.915, 0.069, 0.0032], [0.005, 0.915, 0.069, 0.0032], [0.0135, 0.9165, 0.0655, 0.001]], M, nuancer(t, 0.86), 5)
    // le voile, posé sur la couronne d'épis
    m.galbe(0, 0.66, -0.035, [[0.13, 0], [0.105, 0.16], [0.078, 0.27], [0.062, 0.345], [0, 0.385]], 14, M, nuancer(t, 0.9), 0.8, 2)
    for (let i = 0; i < 7; i++) m.poutre([(i - 3) * 0.017, 0.985, 0.062 - Math.abs(i - 3) * 0.008], [(i - 3) * 0.028, 1.035, 0.07 - Math.abs(i - 3) * 0.008], 0.008, MAT.BRONZE, C.or, 4, 0.003)
    // le bras droit lève la torche, le gauche serre la gerbe
    m.poutre([-0.125, 0.775, 0], [-0.24, 0.72, 0.06], 0.04, M, t, 8, 0.032)
    m.poutre([-0.24, 0.72, 0.06], [-0.27, 0.92, 0.11], 0.031, M, t, 8, 0.024)
    m.poutre([-0.265, 0.56, 0.1], [-0.28, 1.16, 0.125], 0.013, MAT.BRONZE, C.bronze, 7, 0.024)
    m.galbe(-0.28, 1.16, 0.125, [[0.022, 0], [0.036, 0.04], [0.02, 0.1], [0, 0.16]], 8, MAT.BRONZE, C.or, 1, 2)
    m.poutre([0.125, 0.775, 0], [0.19, 0.6, 0.04], 0.04, M, t, 8, 0.033)
    m.poutre([0.19, 0.6, 0.04], [0.06, 0.61, 0.16], 0.032, M, t, 8, 0.023)
    // la gerbe d'or : les chaumes se croisent au poing, les épis retombent
    for (let i = 0; i < 13; i++) {
      const [u, v, l] = [(i - 6) / 6, ((i * 7) % 5) / 4 - 0.5, 0.79 + ((i * 5) % 4) * 0.018]
      const b: V3 = [0.09 + u * 0.075, l - u * u * 0.05, 0.155 + v * 0.05]
      const c: V3 = [b[0] + u * 0.022, b[1] + 0.055, b[2] + 0.012 + v * 0.012]
      brin(m, [0.1 - u * 0.028, 0.5, 0.135 - v * 0.02], b, 0.0035, C.or, 0.003, MAT.BRONZE)
      fil(m, [[...b, 0.004], [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2, (b[2] + c[2]) / 2, 0.0105], [...c, 0.002]], MAT.BRONZE, nuancer(C.or, 0.92 + (i % 3) * 0.1), 4)
      brin(m, c, [c[0] + u * 0.014, c[1] + 0.03, c[2] + 0.008], 0.004, C.or, 0.0015, MAT.BRONZE)
    }
    m.poutre([0.096, 0.618, 0.145], [0.094, 0.634, 0.147], 0.03, MAT.BRONZE, nuancer(C.or, 0.8), 8)
  }, 1.45)
}

/** le pressoir à huile : la meule qui broie, l'arbre qui écrase, l'huile qui coule */
function pressoir(a: Atelier): void {
  const { m } = a
  const [w, d, h] = [2.7, 2.5, 2]
  const R = alea(7810)
  m.boite(0, -0.1, 0, w + 0.2, 0.16, d + 0.2, MAT.PIERRE, C.pierre)
  for (const x of [-1.2, 1.2]) for (const z of [-1.1, 1.1]) {
    m.boite(x, 0, z, 0.26, h, 0.26, MAT.PIERRE, C.pierreClaire)
    m.boite(x, h - 0.1, z, 0.36, 0.1, 0.36, MAT.PIERRE, C.pierre, true)
  }
  m.boite(0, 0, -1.15, w - 0.3, h, 0.14, MAT.MOELLON, C.pierre)
  a.toiture(0, h, 0, w, d, 0.62, MAT.TUILE, C.toit, P.sable, MAT.ENDUIT, 0.28)
  m.tour(-0.55, 0.05, 0.2, [[0.55, 0], [0.57, 0.42], [0.5, 0.42], [0.46, 0.28], [0, 0.28]], 18, MAT.PIERRE, C.pierreClaire)
  m.poutre([-0.42, 0.56, 0.2], [-0.2, 0.56, 0.2], 0.28, MAT.PIERRE, C.pierre, 18)
  m.poutre([-0.55, 0.3, 0.2], [-0.55, 0.95, 0.2], 0.05, MAT.BOIS, C.boisSombre, 6)
  m.poutre([-0.7, 0.56, 0.2], [0.35, 0.56, 0.2], 0.03, MAT.BOIS, C.bois, 6)
  for (let i = 0; i < 26; i++) eclat(m, R, -0.55 + cos(i * 2.4) * 0.085 * Math.sqrt(i), 0.335, 0.2 + sin(i * 2.4) * 0.085 * Math.sqrt(i), 0.034, MAT.UNI, i % 2 ? [82, 84, 46] : [62, 44, 56], 0.032)
  // l'arbre du pressoir, ancré au mur, lesté de pierres
  m.poutre([0.62, 0.88, -1.08], [0.62, 1.12, 1.35], 0.09, MAT.BOIS, C.bois, 8)
  m.boite(0.62, 0.05, -0.4, 0.72, 0.36, 0.72, MAT.PIERRE, C.pierreClaire)
  for (let i = 0; i < 4; i++) m.tour(0.62, 0.41 + i * 0.1, -0.4, [[0.26, 0], [0.29, 0.05], [0.26, 0.1], [0, 0.1]], 13, MAT.CHAUME, nuancer(OSIER, 0.75 + (i % 2) * 0.2))
  for (const z of [0.9, 1.22]) {
    m.poutre([0.62, 1.05, z], [0.62, 0.55, z], 0.014, MAT.UNI, C.chaume, 4)
    m.sphere(0.62, 0.42, z, 0.17, MAT.ROCHE, C.pierreSombre, 7, 0.19)
  }
  a.amphore(0.15, 0.95, 0.9)
  for (let i = 0; i < 4; i++) jarreDeCave(m, R, -1.02 + i * 0.3, 0.05, 0.98 - (i % 2) * 0.05, 0.92 + R() * 0.16)
  a.panier(-0.9, -0.6, 1.2, [72, 74, 44], 0.05)
}

/** l'enclos des moutons, puis leur bergerie */
function enclos(a: Atelier, n: number): void {
  const { m } = a
  if (n === 2) return a.cloture([[31, 4.5], [28.5, 4.5], [28.5, -0.5], [34.5, -0.5], [34.5, 4.5], [32.4, 4.5]])
  if (n === 3) {
    a.cloture([[31, 4.5], [28.5, 4.5], [28.5, -0.5], [30, -0.5]])
    a.cloture([[33, -0.5], [34.5, -0.5], [34.5, 4.5], [32.4, 4.5]])
  } else
    for (const [x0, z0, x1, z1] of [[28.5, 4.5, 31, 4.5], [32.4, 4.5, 34.5, 4.5], [28.5, -0.5, 28.5, 4.5], [34.5, -0.5, 34.5, 4.5], [28.5, -0.5, 30, -0.5], [33, -0.5, 34.5, -0.5]]) {
      const [w, d] = [Math.max(0.26, x1 - x0), Math.max(0.26, z1 - z0)]
      m.boite((x0 + x1) / 2, -0.15, (z0 + z1) / 2, w, 0.85, d, MAT.MOELLON, C.pierre)
      m.boite((x0 + x1) / 2, 0.7, (z0 + z1) / 2, w + 0.08, 0.07, d + 0.08, MAT.PIERRE, C.pierreClaire, true)
    }
  a.dans(31.5, 0, -1.5, 0, () => {
    a.mur(-1.5, 1.5, 0, 1.6, -0.86, [], MAT.MOELLON, C.pierre)
    a.dans(0, 0, 0, PI, () => a.mur(-1.6, 1.6, 0, 1.6, 0.98, [[0, 0.8, 0.4, 0.35]], MAT.MOELLON, C.pierre))
    for (const s of [-1, 1]) m.boite(s * 1.52, 0, 0, 0.18, 1.6, 1.95, MAT.MOELLON, C.pierre)
    for (const x of [-0.5, 0.5]) m.poutre([x, 0, 0.9], [x, 1.6, 0.9], 0.07, MAT.BOIS, C.bois, 6)
    m.boite(0, 1.5, 0.9, 3.1, 0.13, 0.16, MAT.BOIS, C.boisSombre, true)
    a.toiture(0, 1.6, 0, 3.2, 2, 0.7, n >= 4 ? MAT.TUILE : MAT.CHAUME, n >= 4 ? C.toit : C.chaume, P.sable, MAT.ENDUIT, 0.3)
    m.tour(0, 0, 0, [[1.1, 0], [0.8, 0.06], [0, 0.08]], 12, MAT.CHAUME, PAILLE, false, 0.6)
    // l'auge
    m.boite(-0.95, 0.12, 0.55, 0.75, 0.22, 0.32, MAT.BOIS, C.bois, true)
    m.boite(-0.95, 0.3, 0.55, 0.65, 0.05, 0.24, MAT.CHAUME, PAILLE)
  })
}

/** un ouvrage par employé, dans l'ordre où la ferme embauche, et selon la saison */
function ouvrages(a: Atelier, n: number, saison: Saison3D): void {
  const f = LIEUX.ferme
  const p = parcelles(1)[0]
  const [dx, dz] = [p.x - f.x, p.z - f.z]
  const [cx, cz] = [dx * cos(f.lacet) - dz * sin(f.lacet), dx * sin(f.lacet) + dz * cos(f.lacet)]
  const [N, S] = [cz - p.d / 2 - 0.12, cz + p.d / 2 + 0.1]
  const O = cx - p.w / 2
  const { ABATTRE, REPOS } = GESTE
  const ete = saison === 'ete'
  // un petit va-et-vient du bras droit : la lame reste à hauteur des tiges
  const champ = (x: number, z: number, l: number, charge: 'gerbe' | null = null): Pas => (ete ? [x, z, l, 7, 0.5, 'faucille', charge] : [x, z, l, 7, ABATTRE, 'houe'])
  // l'été on rentre les gerbes ; le reste de l'année on part semer ou fumer, sac au bras
  const rendu: Pas[3] = 2.5
  const depose = (x: number, z: number, l: number): Pas => [x, z, l, rendu, REPOS, null, ete ? null : 'sac']
  /** les sillons du potager ; on pioche devant soi */
  const sillon = (j: number, sens: number): Pas[] => {
    const z = 5.4 + RANG / 2 + j * RANG
    const X = sens > 0 ? [0.5, 1.6, 2.6] : [3.3, 2.3, 1.2]
    return X.map((x) => [x, z, (sens * PI) / 2, 5, ABATTRE, 'houe'])
  }
  const [r0, r1] = [5.4 + RANG / 2, 5.4 + RANG * 1.5]
  a.tache(
    champ(O + 4.4, N, 0), champ(O + 3, N, 0), champ(O + 1.6, N, 0, 'gerbe'),
    ...(n === 1
      ? ([[2.75, -2.35, -PI / 2, 2.5, REPOS, null], [4.4, 0.4, 0, 0], [4, 5, 0, 0], ...sillon(0, -1), [3.9, r0, 0, 0], [4, 5, 0, 0], [4.4, 0.4, 0, 0], [2.75, -2.35, -PI / 2, 1, REPOS, null, ete ? null : 'sac']] as Pas[])
      : [depose(2.75, -2.35, -PI / 2)]),
  )
  if (n >= 2) a.tache(...sillon(0, 1), [4.7, r0, 0, 0], [4.7, r1, 0, 0], ...sillon(1, -1), [0, r1, 0, 0], [0, r0, 0, 0])
  if (n >= 3) {
    // du gerbier à la grange, puis du moulin au grenier
    const c = ete || saison === 'automne' ? 'gerbe' : 'buche'
    a.tache(
      [5.9, 2.05, 0, 3, REPOS, null, c],
      [0, 1.75, 0, 0, REPOS, null, c],
      [-2.9, 2.05, 0, 0, REPOS, null, c],
      [-3.35, 3.3, -1.95, 2.5, REPOS, null],
      [-3.35, 5.5, 0, 0],
      [-1.35, 6.35, 0.35 + PI, 3, REPOS, null, 'sac'],
      ...((n >= 4 ? [[-2.45, 7.05, -1.35, 2.5, REPOS, null]] : [[-3.35, 5.5, 0, 0, REPOS, null, 'sac'], [-3.5, 3.9, -1.95, 2.5, REPOS, null]]) as Pas[]),
      [-3.35, 5.5, 0, 0],
      [-3.35, 3.2, 0, 0],
      [-2.9, 2.05, 0, 0],
      [0, 1.75, 0, 0],
    )
  }
  if (n >= 4)
    // le second prend le champ par le sud et garnit le gerbier
    a.tache(
      champ(O + 4.6, S, PI), champ(O + 3.2, S, PI), champ(O + 1.8, S, PI, 'gerbe'),
      [O - 0.3, S - 0.1, 0, 0, REPOS, null, ete ? 'gerbe' : null],
      [7.05, 4.2, 0, 0, REPOS, null, ete ? 'gerbe' : null],
      depose(6.05, 3.95, PI),
      [7.05, 4.2, 0, 0, REPOS, null, ete ? null : 'sac'],
      [O - 0.3, S - 0.1, 0, 0, REPOS, null, ete ? null : 'sac'],
    )
}

// ═══════════════════════════════ LE PORT ═════════════════════════════════════

/** le dessus des quais et des pontons */
const Q = 0.35

/** du ponton de pêcheurs au grand port de guerre et de commerce */
export const port: Batir = (a, n) => {
  // le premier de la liste est celui qu'on décharge ; la scène les fait flotter (animerRivage)
  for (const f of FLOTTE[n]) {
    const [x, , z] = a.m.monde([f.x, Y_EAU, f.z])
    a.navires.push([x, z, f.a + LIEUX.port.lacet, f.e])
  }
  ;[hameau, bourg, cite, arsenal][n - 1](a)
}

/** une rangée de pieux et son platelage, plus ou moins droits */
function ponton(a: Atelier, x: number, w: number, z0: number, z1: number, soin: number): void {
  const { m } = a
  const g = (1 - soin) * 0.12
  for (let z = z0; z < z1; z += 0.27) m.boite(x + (m.rnd() - 0.5) * g, Q - 0.07 - m.rnd() * g * 0.25, z + 0.13, w + (m.rnd() - 0.3) * g * 2, 0.07, 0.24, MAT.BOIS, nuancer(m.rnd() < 0.25 ? P.boisGris : C.bois, 0.8 + m.rnd() * 0.4), true)
  for (const s of [-1, 1]) m.poutre([x + s * w * 0.36, Q - 0.13, z0], [x + s * w * 0.36, Q - 0.13, z1], 0.075, MAT.BOIS, C.boisSombre, 6)
  const nb = Math.round((z1 - z0) / 1.4)
  for (let i = 0; i <= nb; i++) {
    const z = z0 + 0.1 + ((z1 - z0 - 0.2) * i) / nb
    for (const s of [-1, 1]) {
      const e = () => (m.rnd() - 0.5) * g * 1.6
      const h = Q + (i % 2 ? 0.03 : 0.42) + e()
      m.poutre([x + s * (w / 2 + 0.02) + e(), -4, z + e()], [x + s * (w / 2 + 0.04), h, z], 0.1, MAT.BOIS, nuancer(P.boisGris, 0.75 + m.rnd() * 0.3), 7, 0.085)
      // le collier d'algues à la ligne d'eau
      m.tour(x + s * (w / 2 + 0.03), Y_EAU - 0.25, z, [[0.108, 0], [0.12, 0.16], [0.103, 0.36]], 7, MAT.UNI, [58, 70, 46])
    }
    m.poutre([x - w / 2, Q - 0.75, z], [x + w / 2, Q - 0.2, z], 0.045, MAT.BOIS, C.boisSombre, 5)
  }
}
const bitte = (m: Maillage, x: number, z: number, pierre: boolean) => {
  if (pierre) return bollard(m, x, Q, z)
  m.poutre([x, -3, z], [x, Q + 0.48, z], 0.12, MAT.BOIS, C.bois, 9, 0.11)
  // le bois s'est creusé sous l'amarre ; on l'a cerclé pour qu'il ne fende pas
  tourne(m, x, Q + 0.4, z, [[0.112, 0], [0.128, 0.01], [0.128, 0.05], [0.11, 0.06]], 9, MAT.BRONZE, nuancer(C.bronze, 0.7))
  tube(m, Array.from({ length: 29 }, (_, i): V3 => [x + cos(i * 0.66) * 0.137, Q + 0.12 + i * 0.0048, z + sin(i * 0.66) * 0.137]), 0.02, MAT.UNI, (u) => nuancer(C.chaume, 0.7 + 0.2 * Math.abs(sin(u * 43))), 4)
}
/** la claie où sèche la pêche du matin */
function sechoirAPoisson(a: Atelier, x: number, y: number, z: number, l: number): void {
  const { m } = a
  a.dans(x, y, z, 0, () => {
    for (const s of [-1, 1]) for (const d of [-1, 1]) m.poutre([(s * l) / 2, 0, d * 0.35], [(s * l) / 2, 1.42, -d * 0.04], 0.032, MAT.BOIS, C.bois, 5)
    for (const [h, d] of [[1.3, 0], [0.85, 0.14], [0.85, -0.14]]) {
      m.poutre([-l / 2 - 0.12, h, d], [l / 2 + 0.12, h, d], 0.02, MAT.BOIS, C.boisClair, 5)
      for (let i = 0; i < l / 0.15 - 1; i++) poisson(m, [-l / 2 + 0.15 + i * 0.15, h - 0.13, d], 0, 0.2 + m.rnd() * 0.06, true)
    }
  })
}
/** le chevalet où l'on ravaude, et ce que le pêcheur a posé à côté */
function sechoir(a: Atelier, x: number, y: number, z: number): void {
  const { m } = a
  a.dans(x, y, z, 0, () => {
    claieAFilet(m)
    paniers(m, 1.5, 0, 0.1)
    paniers(m, 1.65, 0, 0.6, 0.85)
    nasse(m, -1.5, 0, 0.35, 0.4)
  })
}
/** une barque tirée au sec, droite entre ses étais ; `y` : le sol sous elle */
/** une vieille barque mise à l'envers sur deux tins : on lui refait les coutures, et le chat dort dessous */
function coqueRetournee(a: Atelier, R: () => number): void {
  const { m } = a
  const L = 1.42
  const corps = (u: number, v: number, e = 0): V3 => {
    // u : de la poupe à la proue ; v : d'un plat-bord à l'autre, la quille en haut
    const x = (u * 2 - 1) * L
    const f = Math.max(0, 1 - Math.abs(u * 2 - 1) ** 2.6) ** 0.62
    const c = Math.min(1, Math.max(0, v)) * PI
    return [x, 0.34 + (0.46 + 0.05 * f) * sin(c) ** 0.72 * (0.35 + 0.65 * f) + 0.13 * (1 - f) + e, -cos(c) * (0.5 + e) * f]
  }
  const virures = 10
  // la coque pleine, sombre : entre deux clins on ne voit pas le jour
  surface(m, 16, 10, (u, v) => corps(1 - u, v, -0.012), MAT.UNI, () => [70, 52, 38])
  for (let j = 0; j < virures; j++) {
    const [v0, v1] = j < virures / 2 ? [j / virures - 0.012, (j + 1) / virures] : [j / virures, (j + 1) / virures + 0.012]
    const t: Teinte = j === 0 || j === virures - 1 ? [74, 118, 134] : j === 1 || j === virures - 2 ? [204, 188, 154] : meler([150, 114, 78], [164, 128, 90], R())
    // chaque virure recouvre celle du dessus : retournée, la coque montre ses clins à l'envers
    surface(m, 16, 1, (u, v) => corps(1 - u, v0 + (v1 - v0) * v, j < virures / 2 ? 0.026 * (1 - v) : 0.026 * v), MAT.BOIS, (u) => nuancer(t, 0.94 + 0.1 * Math.abs(sin(u * 5 + j * 1.7))), { du: 2.8, dv: 0.16 })
  }
  fil(m, Array.from({ length: 13 }, (_, i) => { const p = corps(0.02 + (i / 12) * 0.96, 0.5, 0.02); return [p[0], p[1], p[2], 0.035] }), MAT.BOIS, C.bois, 5, { bouts: true })
  // la poix fraîche sur deux coutures
  for (const v of [0.3, 0.41]) fil(m, Array.from({ length: 9 }, (_, i) => { const p = corps(0.3 + i * 0.05, v, 0.03); return [p[0], p[1], p[2], 0.013 + 0.006 * sin(i * 2)] }), MAT.BRONZE, [30, 25, 24], 4)
  for (const x of [-0.72, 0.72]) {
    for (const s of [-1, 1]) for (const q of [-1, 1]) tors(m, R, [x + q * 0.13, -0.05, s * 0.4], [x, 0.36, s * 0.32], 0.034, { seg: 5 })
    tors(m, R, [x, 0.36, -0.62], [x + 0.03, 0.36, 0.62], 0.05, { seg: 6 })
  }
  // le pot de poix et son pinceau
  tourner(m, 1.25, 0, -0.62, [[0.02, 0], [0.12, 0.03], [0.14, 0.14], [0.1, 0.2], [0.12, 0.23]], 12, MAT.BRONZE, () => [66, 52, 44])
  fil(m, [[1.24, 0.12, -0.62, 0.014], [1.33, 0.42, -0.58, 0.012]], MAT.BOIS, C.boisClair, 5)
}
function auSec(a: Atelier, x: number, z: number, b: number, k = 1.05): void {
  const { m } = a
  a.dans(x, sol(a, x, z) + 0.3, z, b, () => {
    barque(m, true)
    // la grève descend : des tins de bois rattrapent la pente sous chaque rondin
    for (const d of [-0.8, 0.7]) {
      tube(m, [[-0.78, -0.27, d], [0.78, -0.27, d]], 0.07, MAT.BOIS, C.bois, 7)
      for (const s of [-0.55, 0.55]) m.boite(s, -0.95, d, 0.24, 0.63, 0.2, MAT.BOIS, P.boisGris, true)
    }
    for (const s of [-1, 1]) tube(m, [[s * 0.85, -0.3, 0], [s * 0.42, 0.15, 0]], 0.035, MAT.BOIS, C.bois, 5)
  }, k)
}

/** la tournée du docker : à bord on prend, à terre on range */
function tournee(a: Atelier, n: number, tours: ['caisse' | 'amphore' | 'sac', number, number, number][], terre: [number, number, number][], y: number): Pas[] {
  const e = embarquement(n)
  const { REPOS } = GESTE
  const k = FLOTTE[n][0].e
  void a
  return tours.flatMap(([c, x, z, l]): Pas[] => [
    [e.bord - 0.55 * k, e.z, 0, 3, REPOS, null, c, 0],
    [e.bord - 0.08, e.z, 0, 0, REPOS, null, c, e.y + 0.08],
    ...terre.map(([x, z, h]): Pas => [x, z, 0, 0, REPOS, null, c, h]),
    [x, z, l, 2, REPOS, null, null, y],
    ...[...terre].reverse().map(([x, z, h]): Pas => [x, z, 0, 0, REPOS, null, null, h]),
    [e.bord - 0.08, e.z, 0, 0, REPOS, null, null, e.y + 0.08],
  ])
}

/**
 * La cabane du premier pêcheur. Elle regarde la mer, mais c'est par la terre qu'on arrive :
 * le chaume se relève en sourcil sur une seconde porte, et tout ce qui sent la marée pend là.
 */
function cabane(a: Atelier): void {
  const { m } = a
  const R = alea(9501)
  const [w, d, h] = [3, 2.2, 1.55]
  const F = 3.0 // le faîte
  m.boite(0, 0, 0, w + 0.2, 0.16, d + 0.3, MAT.BOIS, P.boisGris, true)
  // le noir du dedans, creusé là où s'ouvre la porte de terre
  m.boite(0, 0.16, 0.36, w - 0.06, h - 0.16, d - 0.78, MAT.UNI, C.noir)
  for (const [x, l] of [[-1.03, 0.88], [0.98, 0.98]]) m.boite(x, 0.16, -0.7, l, h - 0.16, 0.76, MAT.UNI, C.noir)
  // du bordé de vieille barque, cloué à clin : chaque virure recouvre la suivante et garde un
  // reste de sa peinture ; couché, le bois file d'un poteau à l'autre au lieu de se hacher
  const mur = (x0: number, x1: number, y0: number, y1: number, z: number) => {
    const nb = Math.max(1, Math.round((y1 - y0) / 0.165))
    const H = (y1 - y0) / nb
    for (let i = 0; i < nb; i++) {
      const coupe = x1 - x0 > 1.3 ? x0 + (x1 - x0) * (0.3 + R() * 0.4) : x1
      for (const [p, q] of coupe < x1 ? [[x0, coupe], [coupe, x1]] : [[x0, x1]]) {
        const s = R()
        const t: Teinte = s < 0.16 ? [104, 126, 130] : s < 0.24 ? [148, 88, 64] : meler(meler(P.boisGris, [204, 184, 150], 0.5), C.boisClair, R() * 0.5)
        const [e, g, b] = [0.03 + R() * 0.012, 0.86 + R() * 0.28, (R() - 0.5) * 0.02]
        const [u, v] = [y0 + i * H - 0.012, y0 + (i + 1) * H + 0.004]
        m.quad([p + 0.004, u + b, z + e], [q - 0.004, u - b, z + e], [q - 0.004, v, z + 0.004], [p + 0.004, v, z + 0.004], MAT.BOIS, nuancer(t, g), i * 1.7 + R())
        m.quad([p, u + b, z - 0.01], [q, u - b, z - 0.01], [q, u - b, z + e], [p, u + b, z + e], MAT.UNI, nuancer(C.bois, 0.42))
      }
    }
  }
  for (let i = 0; i < 4; i++) a.dans(0, 0, 0, (i * PI) / 2, () => {
    const [l, p] = i % 2 ? [d, w] : [w, d]
    if (i === 0) {
      mur(-l / 2, -0.35, 0.12, h, p / 2)
      mur(0.4, l / 2, 0.12, h, p / 2)
      mur(-0.35, 0.4, 1.32, h, p / 2)
    } else if (i === 2) {
      mur(-l / 2, -0.95, 0.1, h, p / 2)
      mur(-0.95, -0.4, 0.1, h + 0.34, p / 2)
      mur(0.46, 1.0, 0.1, h + 0.34, p / 2)
      mur(1.0, l / 2, 0.1, h, p / 2)
      mur(-0.4, 0.46, 1.5, h + 0.72, p / 2)
    } else {
      mur(-l / 2, l / 2, 0.12, h, p / 2)
      a.dans(0, 0, p / 2 + 0.005, 0, () => pignon(m, R, l, h, F - 0.06, P.boisGris, h - 0.02))
      tors(m, R, [0, h - 0.1, p / 2 + 0.05], [0.02, F - 0.05, p / 2 + 0.05], 0.05, { seg: 6 })
    }
    for (const y of [0.4, 1.25]) tors(m, R, [-l / 2, y, p / 2 + 0.04], [i === 0 ? -0.38 : i === 2 ? -0.42 : l / 2, y + 0.03, p / 2 + 0.04], 0.034, { seg: 5, bouts: false })
    tors(m, R, [l / 2, -0.05, p / 2], [l / 2, h + 0.1, p / 2], 0.075, { seg: 7, ecorce: 0.5 })
  })
  a.dans(-0.35, 0.16, d / 2 + 0.03, -0.9, () => mur(0, 0.72, 0, 1.16, 0))
  // le toit : la pente de mer descend droit ; celle de terre se soulève au-dessus de la porte
  const debord = 0.36
  const K = w / 2 + debord
  for (const s of [1, -1]) {
    const S = (u: number, v: number): V3 => {
      const x = s * (-K + 2 * K * u)
      const sourcil = s < 0 ? 0.62 * doux(1.15, 0.25, Math.abs(x + 0.03)) * (1 - v) ** 1.4 : 0
      const y0 = s > 0 ? 1.24 : 1.22
      return [x, y0 + (F + 0.05 - y0) * v + sourcil - 0.05 * sin(u * PI) * v, s * (d / 2 + 0.4) * (1 - v)]
    }
    chaumer(a, R, S, { ep: 0.2, perches: s > 0 ? [0.34, 0.7] : [0.62], mousse: s > 0 ? 0.2 : 0.55 })
    for (let i = 0; i < 7; i++) {
      const u = 0.06 + i * 0.147
      const [p, q] = [S(u, -0.02), S(u, 0.96)]
      tors(m, R, [p[0], p[1] - 0.045, p[2]], [q[0], q[1] - 0.045, q[2]], 0.036, { seg: 5, jeu: 0.012 })
    }
  }
  tors(m, R, [-K - 0.12, F + 0.0, 0], [K + 0.12, F + 0.02, 0], 0.065, { seg: 7 })
  faitage(a, R, [-K - 0.04, F + 0.22, 0], [K + 0.04, F + 0.22, 0], 0.14, { bois: 4, pente: 1.1 })
  // côté mer, l'auvent de peaux
  for (const x of [-1.35, 1.35]) tors(m, R, [x, 0, d / 2 + 1.05], [x, 1.32, d / 2 + 1], 0.042, { seg: 6 })
  const X = [-1.42, -0.95, -0.2, 0.3, 0.98, 1.42]
  const u = (x: number, j: number): V3 => [x + (j % 2) * 0.05 * sin(x * 9), 1.62 - j * 0.105 - 0.06 * Math.abs(sin(x * 2.1)) * (j > 0 && j < 3 ? 1 : 0) - (j > 3 ? 0.16 + 0.07 * sin(x * 7) : 0), d / 2 + 0.02 + Math.min(j, 3) * 0.35 + (j > 3 ? 0.06 : 0)]
  for (let i = 0; i < 5; i++) {
    const c = nuancer([150, 116, 80], 0.86 + ((i * 3) % 5) * 0.06)
    for (let j = 0; j < 4; j++) for (const [p, q] of [[X[i], (X[i] + X[i + 1]) / 2], [(X[i] + X[i + 1]) / 2, X[i + 1]]]) m.quad(u(p, j + 1), u(q, j + 1), u(q, j), u(p, j), MAT.TISSU, c)
  }
  tors(m, R, [-1.5, 1.27, d / 2 + 1.03], [1.5, 1.29, d / 2 + 1.03], 0.034, { seg: 6 })
  avirons(m, -1.3, 0, d / 2 + 0.42, 3, 1.6)
  nasse(m, 1.05, 0, d / 2 + 0.45, 1.2)
  for (let i = 0; i < 5; i++) m.sphere(0.65 + i * 0.13, 1.18 - (i % 2) * 0.12, d / 2 + 0.07, 0.05, MAT.UNI, C.argile, 6)

  // CÔTÉ TERRE
  a.dans(0, 0, -d / 2, PI, () => {
    porteHabitee(a, R, 0.03, 0.14, 0.03, 0.82, 1.34, { creux: 0.66, feu: true, ouvert: 1.15 })
    m.boite(0.03, 0, 0.42, 1.3, 0.09, 0.6, MAT.BOIS, P.boisGris, true)
    lucarne(a, R, 1.0, 0.72, 0.05, 0.42, 0.32, 1.0)
    // l'enseigne : un thon taillé dans une planche de bordé, pendu à deux bouts de filin
    tors(m, R, [-1.98, -0.1, 1.1], [-1.92, 2.35, 1.12], 0.055, { seg: 6 })
    brelage(m, [-1.93, 2.08, 1.12], [0, 1, 0], 0.062, 4)
    a.dans(-1.38, 1.79, 1.13, 0.12, () => {
      tors(m, R, [-0.72, 0.28, 0], [0.42, 0.31, 0.01], 0.032, { seg: 5 })
      const T: [number, number][] = [[-0.36, 0], [-0.2, 0.09], [0.02, 0.125], [0.2, 0.05], [0.27, 0.03], [0.4, 0.13], [0.35, 0], [0.4, -0.13], [0.27, -0.03], [0.2, -0.05], [0.02, -0.115], [-0.2, -0.085]]
      for (const s of [1, -1]) {
        const c = m.sommet([0, 0, 0.018 * s], [0, 0, s], [120, 146, 152], 0, 0, MAT.BOIS)
        for (const [x, y] of T) m.sommet([x, y, 0.018 * s], [0, 0, s], y > 0.02 ? [84, 108, 118] : [176, 160, 130], x, y, MAT.BOIS)
        for (let i = 0; i < T.length; i++) { const [p, q] = [c + 1 + i, c + 1 + ((i + 1) % T.length)]; s > 0 ? m.idx.push(c, q, p) : m.idx.push(c, p, q) }
      }
      m.sphere(-0.24, 0.025, 0.02, 0.022, MAT.UNI, C.noir, 6)
      for (const x of [-0.18, 0.2]) m.poutre([x, 0.05, 0], [x, 0.29, 0], 0.008, MAT.CHAUME, CORDE, 4)
    }, 1.25)
    // le filet qui sèche sur la paroi, ses flotteurs, ses pierres ; les nasses empilées
    filet(m, (p, q) => [0.62 + p * 1.0 + 0.02 * sin(q * 9), 0.34 + q * 0.95 - 0.12 * sin(p * PI) * (1 - q * 0.6), 0.13 + 0.05 * sin(p * 7 + q * 3)], 9, 8, [186, 164, 122], { flotteurs: true, r: 0.007 })
    nasse(m, -0.98, 0.02, 0.5, 0.5, 1.15)
    nasse(m, -1.38, 0.02, 0.42, 1.2, 1.0)
    nasse(m, -1.12, 0.36, 0.44, 0.2, 0.9)
    avirons(m, -1.62, 0, 0.34, 3, 1.85)
    // une guirlande de poissons fendus, à l'ombre du chaume
    m.poutre([-1.45, 1.36, 0.36], [-0.5, 1.4, 0.36], 0.01, MAT.CHAUME, CORDE, 4)
    for (let i = 0; i < 7; i++) poisson(m, [-1.36 + i * 0.13, 1.33, 0.36], 0.3 * (R() - 0.5), 0.2, true)
    banc(a, R, 1.15, 0, 0.62, 1.05, 0.05)
    jarre(m, 1.72, 0, 0.36, 1.1)
    paniers(m, 0.72, 0, 0.98, 1.05)
    glene(m, -0.55, 0.02, 0.85, 0.24, 0.2)
  })
  peauTendue(a, R, 2.45, 0, -0.35, 1.9, 0.85, [172, 138, 98])
  bucher(a, R, -1.86, 0, -0.1, 1.2, 5, -PI / 2, 0.4)
}

/** niveau 1 : une grève, un ponton de guingois, des barques tirées au sec */
function hameau(a: Atelier): void {
  const { m } = a
  ponton(a, 0, 1.25, -3.3, 5.1, 0)
  for (let i = 0; i < 3; i++) m.poutre([-0.55, 0.02 + i * 0.09, -3.75 + i * 0.16], [0.55, 0.04 + i * 0.09, -3.72 + i * 0.16], 0.085, MAT.BOIS, C.bois, 7)
  bitte(m, -0.62, 3.6, false)
  bitte(m, 0.62, 4.4, false)
  posee(m, 0.66, 0.79, -0.55, 2.3)
  posee(m, -0.62, 0.86, 3.6, 0.4)
  // les barques au sec, calées sur des rondins
  auSec(a, -3.9, -4.2, 0.35)
  auSec(a, -6, -4.9, 0.7)
  // la cabane : planches de récupération, chaume, auvent de peaux ; une porte à la mer, une porte à la terre
  a.dans(4.5, 0.02, -6.1, -0.18, () => cabane(a))
  sechoirAPoisson(a, 1.75, 0, -5.45, 1.7)
  a.feuDeCamp(-0.35, -6.4, 0.8)
  sechoir(a, -2.55, 0, -6.6)
  a.caisse(2.25, -4.62, 0.44, 0.3)
  paniers(m, 1.1, 0, -4.98, 1.1)
  paniers(m, 1.68, 0, -5, 1)
  // bois flotté et galets de la laisse de mer
  for (let i = 0; i < 44; i++) {
    const [x, z] = [-7 + m.rnd() * 14, -3.9 + m.rnd() * 1.2]
    if (Math.abs(x) < 0.9) continue
    m.sphere(x, sol(a, x, z) + 0.01, z, 0.05 + m.rnd() * 0.1, MAT.ENDUIT, nuancer(C.pierre, 0.7 + m.rnd() * 0.5), 7, 0.04 + m.rnd() * 0.05)
  }
  m.poutre([3.1, sol(a, 3.1, -3.4) + 0.05, -3.4], [4.2, sol(a, 4.2, -3.1) + 0.02, -3.1], 0.09, MAT.BOIS, P.boisGris, 7, 0.05)
  glene(m, 0.25, Q, 3.3, 0.19, 0.3)
  tasDeFilet(m, -0.05, Q - 0.02, 1.2, 0.42)
  ancre(m, 0.95, sol(a, 0.95, -3.5), -3.5, 0.5, 0.95)
  ancre(m, 2.6, sol(a, 2.6, -3.7) - 0.04, -3.7, 1.9, 0.9, true)

  const { REPOS } = GESTE
  const aller: [number, number, number][] = [[0.05, 2.2, Q], [0, -3.15, Q], [0.2, -4.05, 0]]
  const course = (x0: number, z0: number, l0: number, x: number, z: number, l: number): Pas[] => [
    [x0, z0, l0, 3.5, REPOS, null, 'caisse', Q],
    ...aller.map(([x, z, h]): Pas => [x, z, 0, 0, REPOS, null, 'caisse', h]),
    [x, z, l, 3, REPOS, null],
    ...[...aller].reverse().map(([x, z, h]): Pas => [x, z, 0, 0, REPOS, null, null, h]),
  ]
  a.tache(
    ...course(-0.3, 3.05, -PI / 2, 1.6, -4.45, PI),
    ...course(0.3, 4.7, PI / 2, 2.2, -3.95, PI).slice(0, -3),
    // la pêche rangée, il reprend ses filets
    [0.4, -4.4, 0, 0],
    [-2.2, -6.05, PI, 14, 0.45, null, null],
    [0.2, -4.05, 0, 0],
    [0, -3.15, 0, 0, REPOS, null, null, Q],
    [0.05, 2.2, 0, 0, REPOS, null, null, Q],
  )
}

/** niveau 2 : un vrai débarcadère, un magasin à pans de bois et le premier navire rond */
function bourg(a: Atelier): void {
  const { m } = a
  m.boite(1, -1.4, -4, 11.2, 1.45, 2.8, MAT.MOELLON, C.pierre)
  m.boite(3.9, -2.4, -1, 5.6, 2.45, 3.4, MAT.MOELLON, C.pierre)
  // le couronnement du mur de quai
  for (let i = 0; i < 9; i++) m.boite(1.42 + i * 0.62, -0.02, 0.62, 0.6, 0.09, 0.3, MAT.PIERRE, nuancer(C.pierreClaire, 0.85 + m.rnd() * 0.2))
  ponton(a, 0, 1.9, -2.9, 9.3, 0.7)
  ponton(a, 2.65, 3.4, 7.55, 9.3, 0.7)
  m.boite(1.25, 0, -0.1, 0.5, 0.2, 1.4, MAT.BOIS, C.bois)
  m.boite(0, 0, -3.15, 1.8, 0.2, 0.5, MAT.BOIS, C.bois)
  for (const [x, z] of [[-0.72, 2.6], [-0.72, 8.3], [0.95, 2.2], [4, 9.1]]) bitte(m, x, z, false)
  // la perche à feu, au bout du débarcadère
  m.poutre([4.1, -3, 7.8], [4.1, 3.3, 7.8], 0.085, MAT.BOIS, C.bois, 8, 0.06)
  for (const s of [-1, 1]) m.poutre([4.1, 2.7, 7.8], [4.1 + s * 0.32, 3.3, 7.8], 0.03, MAT.BOIS, C.boisSombre, 5)
  m.tour(4.1, 3.3, 7.8, [[0.12, 0], [0.32, 0.3], [0.28, 0.3], [0.1, 0.12]], 10, MAT.BRONZE, C.bronze)
  a.flamme(4.1, 3.5, 7.8, 0.6, 3)
  a.dans(4, 0.05, -2.4, 0.2, () => {
    const [w, d, h] = [3.6, 3, 1.9]
    m.boite(0, 0, 0, w + 0.14, 0.45, d + 0.14, MAT.MOELLON, C.pierre)
    a.maison(w, d, h, { toit: MAT.TUILE, t: P.creme, fen: [1.2], volet: P.bleu, pente: 1.15, bande: null, soub: false })
    const R = alea(9551)
    const t: Teinte = [212, 188, 150]
    a.dans(0, 0, d / 2, 0, () => panDeBois(a, R, w, 0.45, h, { t, poteaux: [-0.68, 0.68], echarpes: [[-1.65, -0.8]], baies: [[0, 0, 1.0, 1.56], [1.2, h * 0.42 - 0.08, 0.72, 0.74]], trous: [[-1.3, 0.72, 0.2, 0.16]] }))
    for (const i of [1, 2, 3]) a.dans(0, 0, 0, (i * PI) / 2, () => {
      const l = i % 2 ? d : w
      a.dans(0, 0, (i % 2 ? w : d) / 2, 0, () => panDeBois(a, R, l, 0.45, h, { t, cornieres: i === 2, comble: i % 2 ? 1.15 : undefined, traverses: [1.18], poteaux: i % 2 ? [0.03] : [-0.62, 0.6], echarpes: [[-l / 2 + 0.15, i % 2 ? -0.12 : -0.72], [l / 2 - 0.15, i % 2 ? 0.14 : 0.72]], trous: i === 2 ? [[0.05, 1.5, 0.3, 0.16], [1.2, 0.72, 0.26, 0.14]] : i === 1 ? [[-0.8, 0.8, 0.28, 0.2]] : [[0.7, 1.45, 0.26, 0.18]] }))
    })
    // le dos du magasin est la façade que voit la route : jour, filet, nasses, jarres contre le mur
    a.dans(0, 0, -d / 2 - 0.08, PI, () => {
      lucarne(a, R, -1.18, 1.02, 0.04, 0.5, 0.42, 0.9)
      filet(m, (p, q) => [0.5 + p * 1.15, 0.5 + q * 1.15 - 0.14 * sin(p * PI) * (1 - q * 0.6), 0.16 + 0.05 * sin(p * 7 + q * 3)], 10, 9, [186, 164, 122], { flotteurs: true, r: 0.007 })
      nasse(m, 1.45, 0, 0.52, 0.4, 1.1)
      banc(a, R, -0.25, 0, 0.4, 1.0, 0.04)
      jarre(m, -1.05, 0, 0.36, 1.1)
      jarre(m, -1.42, 0, 0.34, 0.9)
      glene(m, 0.75, 0.0, 0.55, 0.24, 0.2)
    })
    // la potence du grenier, sa porte haute et son crochet
    a.dans(0, 0, 0, PI / 2, () => {
      a.porte(0, h + 0.12, w / 2, 0.55, 0.62)
      m.poutre([0, h + 0.98, w / 2 - 0.3], [0, h + 0.98, w / 2 + 0.75], 0.05, MAT.BOIS, C.boisSombre, 6)
      m.poutre([0, h + 0.95, w / 2 + 0.66], [0, h - 0.35, w / 2 + 0.66], 0.012, MAT.UNI, C.chaume, 4)
      sac(m, 0, h - 0.75, w / 2 + 0.66)
    })
    avirons(m, -1.6, 0, d / 2 + 0.42, 3, 1.75)
  })
  a.dans(0, 0.05, 0, 0, () => {
    a.caisse(2.5, -0.62, 0.5, 0.1)
    a.caisse(3.05, -0.6, 0.44, -0.15)
    a.caisse(2.6, -0.62, 0.38, 0.4, 0.5)
    ratelier(m, 5.75, 0, -0.05, 4, 3, 1.15)
    for (const [x, z] of [[1.05, -4.7], [1.4, -4.8], [1.25, -4.45]]) sac(m, x, 0, z, 1.1)
    a.etal(-2.2 + 5.1, -4.6, 0, P.bleu)
  })
  sechoir(a, -2.6, 0.05, -4.55)
  sechoirAPoisson(a, -5.7, sol(a, -5.7, -5.4), -5.4, 1.5)
  auSec(a, -6.1, -3.9, 0.2, 1.1)
  a.dans(5.45, 0.05, -5.05, -0.14, () => coqueRetournee(a, alea(9557)))
  glene(m, 0.55, Q, 6.8, 0.2)
  glene(m, 3.2, Q, 8.7, 0.22)
  paniers(m, 0.6, Q, 3.9, 1.1)
  nasse(m, 2.3, Q, 8.2, 1.1)
  tasDeFilet(m, 1.6, Q, 8.8, 0.38)
  lingots(m, 1.85, 0.05, -1.95, 0.1, 3)
  ballot(m, 2.3, 0.05, 0.2, 0.55, 0.4, 0.42, 0.3)
  cedres(m, -3.2, sol(a, -3.2, -6.3) - 0.03, -6.3, 0.1, 2.6, 2)
  ancre(m, -1.5, 0.05, -3.2, 0.3)
  ancre(m, -2.1, 0.05, -3.05, -0.2, 0.9)
  posee(m, 4.1, 0.83, 9.1, 0.5)
  posee(m, 0.99, 0.8, 5.05, 4)
  a.drapeau(0.98, 0.35, 9.25, 2.1, P.bleu)

  const { REPOS } = GESTE
  const y = 0.05
  const e = embarquement(2)
  const terre: [number, number, number][] = [[-0.6, e.z, Q], [0, e.z - 0.5, Q], [0, -0.1, Q], [1, -0.1, Q], [1.65, 0.25, y]]
  const quai: [number, number, number][] = [[-0.6, e.z, Q], [0, e.z - 0.5, Q], [0, -2.75, Q], [0, -3.5, y]]
  a.tache(
    ...tournee(a, 2, [['caisse', 2.8, 0.2, PI], ['amphore', 4.55, 0.3, PI / 2]], terre, y),
    // la cargaison à terre, il ravaude
    [e.bord - 0.47, e.z, 0, 3, REPOS, null, 'sac', 0],
    [e.bord - 0.08, e.z, 0, 0, REPOS, null, 'sac', e.y + 0.08],
    ...quai.map(([x, z, h]): Pas => [x, z, 0, 0, REPOS, null, 'sac', h]),
    [0.85, -3.95, PI, 2, REPOS, null, null, y],
    [-2.25, -3.92, PI, 14, 0.45, null, null, y],
    ...[...quai].reverse().map(([x, z, h]): Pas => [x, z, 0, 0, REPOS, null, null, h]),
    [e.bord - 0.08, e.z, 0, 0, REPOS, null, null, e.y + 0.08],
  )
}

/** ce que les niveaux 3 et 4 ont en commun : quais appareillés, môle, jetée, grue */
function quais(a: Atelier, n: number): void {
  const { m } = a
  const [x0, x1] = n >= 4 ? [-7.5, 9.7] : [-7.5, 7.5]
  const t = n >= 4 ? hex('#c3b495') : nuancer(C.pierreClaire, 0.96)
  const bloc = (x: number, z: number, w: number, d: number) => m.boite(x, -4, z, w, 4 + Q, d, MAT.PIERRE, t)
  bloc((x0 + x1) / 2, 0.2, x1 - x0, 7.2)
  bloc(-6.2, 7.5, 2.8, 8.6)
  bloc(2.6, 6.6, 2.2, 6.4)
  // le dallage : de grandes pierres que les traîneaux ont désassorties ; rien sous les édifices, qui ont leur propre sol
  const bati = (x: number, z: number) => (n >= 4 ? (Math.abs(x - 1.45) < 3.2 && Math.abs(z - 0.25) < 1.75) || (Math.abs(x + 4.35) < 2.5 && Math.abs(z + 0.45) < 1.28) : Math.abs(x - 1.6) < 3 && Math.abs(z - 0.4) < 1.4)
  const pave = { t: hex('#cbbd9c'), non: bati }
  dallage(m, x0 + 0.03, -3.36, n >= 4 ? 4.66 : x1 - 0.03, 3.46, Q, pave)
  dallage(m, 1.84, 3.46, 3.36, 9.46, Q, pave)
  dallage(m, -7.24, 3.46, -5.14, 8.88, Q, pave)
  // l'eau des seaux et des embruns reste où la pierre s'est creusée
  for (const [x, z, u, v] of [[-3.05, 2.75, 0.62, 0.3], [0.75, 2.75, 0.4, 0.2], [2.75, 5, 0.3, 0.55], [2.2, 7.4, 0.24, 0.42], [-5.7, 6.7, 0.42, 0.66], [-0.4, -2.75, 0.75, 0.3], [-3.4, -2.6, 0.5, 0.26]]) flaque(m, x, Q + 0.021, z, u, v)
  // la ligne d'algues, et les margelles usées au bord de l'eau
  const margelle = (ax: number, az: number, bx: number, bz: number) => {
    const l = Math.hypot(bx - ax, bz - az)
    const nb = Math.round(l / 0.85)
    const b = Math.atan2(bx - ax, bz - az)
    for (let i = 0; i < nb; i++) {
      const u = (i + 0.5) / nb
      m.dans(ax + (bx - ax) * u, 0, az + (bz - az) * u, b, () => m.boite(0, Q - 0.2, 0, 0.34, 0.215 + m.rnd() * 0.012, l / nb - 0.02, MAT.PIERRE, nuancer(C.pierre, 0.9 + m.rnd() * 0.25), true))
    }
    m.dans((ax + bx) / 2, 0, (az + bz) / 2, b, () => m.boite(0, Y_EAU - 0.6, 0, 0.315, 0.7, l, MAT.UNI, [58, 64, 42]))
  }
  margelle(-4.8, 3.65, 1.5, 3.65)
  if (n < 4) margelle(3.7, 3.65, 7.5, 3.65)
  margelle(1.65, 3.8, 1.65, 9.8)
  margelle(3.55, 3.8, 3.55, 9.8)
  margelle(1.5, 9.65, 3.7, 9.65)
  margelle(-4.95, 3.8, -4.95, 8.9)
  // l'accès côté terre
  for (let i = 0; i < 2; i++) m.boite(0, -0.6, -3.65 - i * 0.4, 6, 0.75 - i * 0.18, 0.5, MAT.PIERRE, C.pierre)
  // la houle peigne les algues tout le long du quai, et les moules s'y accrochent en grappes
  algues(m, -4.75, 1.5, Y_EAU, 3.815)
  algues(m, 1.5, 3.7, Y_EAU, 9.812)
  if (n < 4) algues(m, 3.7, 7.5, Y_EAU, 3.815)
  for (const [x, z, l, b] of [[1.485, 6.8, 6, -PI / 2], [3.715, 6.8, 5.9, PI / 2], [-4.785, 6.35, 5.1, PI / 2], [-7.615, 7.5, 7.6, -PI / 2], [-7.515, 0.6, 5, -PI / 2]]) a.dans(x, 0, z, b, () => algues(m, -l / 2, l / 2, Y_EAU, 0))
  // sous l'eau, le sable et le coquillage montent à l'assaut du mur ; sans eux, son pied trancherait en noir sur le fond clair
  for (const [x, z, l, b] of [[-7.512, -0.1, 6.6, -PI / 2], [-7.612, 7.5, 8.6, -PI / 2], [x1 + 0.012, 0.2, 7.2, PI / 2]]) a.dans(x, 0, z, b, () => {
    const o = m.n
    for (const [h, t] of [[Y_EAU - 0.12, [92, 92, 62]], [Y_EAU - 0.5, [168, 150, 112]], [-4, SABLE_NOYE]] as [number, Teinte][]) for (const s of [-1, 1]) m.sommet([(s * l) / 2, h, 0], [0, 0.96, 0.28], t, 0, 0, MAT.UNI)
    for (const j of [0, 2]) m.idx.push(o + j, o + j + 2, o + j + 3, o + j, o + j + 3, o + j + 1)
  })
  // les anneaux de bronze et l'escalier qui descend à l'eau
  for (const [x, z, b] of [[-3, 3.82, 0], [0.6, 3.82, 0], [1.48, 5.6, -PI / 2], [3.72, 8.4, PI / 2], [-4.79, 6.4, PI / 2]]) a.dans(x, -0.12, z, b, () => anneau(m))
  for (let i = 0; i < 5; i++) m.boite(-4.35 + i * 0.3, -2, 4.05, 0.31, 2.2 - i * 0.24, 0.55, MAT.PIERRE, nuancer(C.pierre, 0.95 - i * 0.05))
  // l'enrochement, là où la houle frappe le môle
  for (let i = 0; i < 38; i++) {
    const z = 3.4 + m.rnd() * 10.4
    const r = 0.28 + m.rnd() * 0.34
    m.sphere(-7.75 - m.rnd() * 0.75, -0.95 + m.rnd() * 0.55, z, r, MAT.ROCHE, nuancer(C.pierreSombre, 0.75 + m.rnd() * 0.45), 6, r * 0.72)
  }
  m.boite(-7.42, Q, 5.9, 0.34, 0.55, 4.6, MAT.PIERRE, C.pierreClaire)
  m.boite(-7.42, Q + 0.55, 5.9, 0.42, 0.08, 4.6, MAT.PIERRE, C.pierre, true)
  for (const [x, z] of [[-4, 3.4], [-1.9, 3.4], [1.75, 9.3], [3.45, 9.3], n >= 4 ? [3.5, 3.7] : [5.5, 3.4]]) bitte(m, x, z, true)
  // le pied de la grue ; ce qui tourne est posé par la scène
  a.dans(2.6, Q, 7.65, 0, () => {
    m.tour(0, 0, 0, [[0.56, 0], [0.54, 0.12], [0, 0.12]], 16, MAT.PIERRE, C.pierre)
    m.tour(0, 0.12, 0, [[0.24, 0], [0.22, 0.2], [0.16, 0.24]], 12, MAT.BRONZE, C.bronze)
    for (const [u, v] of [[-0.45, -0.45], [0.75, -0.4], [0.75, 0.4]]) m.poutre([u, 0, v], [u * 0.2, 1.62, v * 0.2], 0.06, MAT.BOIS, C.boisSombre, 6)
    m.tour(0, 1.52, 0, [[0.17, 0], [0.22, 0.03], [0.22, 0.13], [0.17, 0.16]], 12, MAT.BOIS, C.bois)
    // la poulie de renvoi, et le brin que tient le grutier
    m.poutre([-0.04, 0.3, 0.42], [0.04, 0.3, 0.42], 0.1, MAT.BOIS, C.boisSombre, 12)
    m.poutre([0, 0.4, 0.2], [0, 0.39, 0.42], 0.013, MAT.UNI, C.chaume, 4)
    m.poutre([0, 0.36, 0.5], [0, 0.78, 0.77], 0.014, MAT.UNI, C.chaume, 4)
    m.poutre([0, 0.78, 0.77], [-0.12, 0.05, 0.8], 0.014, MAT.UNI, C.chaume, 4)
  })
  const D = Q + 0.02
  glene(m, 2.3, D, 8.5, 0.18)
  a.caisse(3.1, 5.55, 0.5, 0.1, Q)
  a.caisse(3.15, 5.55, 0.4, 0.5, Q + 0.5)
  a.caisse(3.1, 6.1, 0.42, -0.1, Q)
  glene(m, 1.98, D, 4.7, 0.2, 0.4)
  glene(m, -2.6, D, 3.28, 0.19, 0.35)
  // ce que les navires ont apporté : cuivre de Chypre en peaux de bœuf, laine, cèdre du Liban, huile
  lingots(m, 3.02, D, 4.75, 1.5, 5)
  ballot(m, 3.12, D, 4.05, 0.56, 0.4, 0.44, 0.2)
  ballot(m, 3.08, D + 0.37, 4.08, 0.5, 0.34, 0.4, 0.5, P.rose)
  ballot(m, 0.92, D, 2.32, 0.56, 0.4, 0.42, 0.15, P.ocre)
  ballot(m, 1.46, D, 2.3, 0.5, 0.38, 0.4, -0.25)
  ballot(m, 1.16, D + 0.37, 2.3, 0.52, 0.34, 0.4, 0.1, P.sable)
  lingots(m, -2.95, D, 2.02, 0.12, 4)
  // sur le môle, à l'abri du parapet, l'attirail de ceux qui vont au large
  for (const [x, z, b] of [[-6.95, 6.45, 0.2], [-6.9, 6.95, -0.3]]) nasse(m, x, D, z, b)
  nasse(m, -6.93, D + 0.33, 6.7, 1.5)
  glene(m, -6.8, D, 7.6, 0.3, 0.5)
  tasDeFilet(m, -6.75, D, 5.65, 0.42)
  for (const [z, b] of [[8.3, 1.7], [8.62, 1.5]]) ancre(m, -6.95, D, z, b, 1.05)
  sechoir(a, -5.6, Q, 2.35)
  posee(m, -4, Q + 0.5, 3.4, 0.7)
  posee(m, 1.75, Q + 0.5, 9.3, 1.4)
  posee(m, -7.4, Q + 0.63, 5.2, 4.4)
  posee(m, -7.4, Q + 0.63, 6, 5)

  a.dans(0, Q, 0, 0, () => {
    // ce que les dockers ont déjà rangé
    a.caisse(0, 2.2, 0.5, 0.1)
    a.caisse(-0.6, 2.25, 0.46, -0.2)
    a.caisse(-0.25, 2.2, 0.42, 0.4, 0.5)
    for (let i = 0; i < 8; i++) jarre(m, 2.55 + (i % 4) * 0.3, 0.02, 2.15 + Math.floor(i / 4) * 0.3, 1.15)
    for (const [x, z] of [[3.95, 2.3], [4.25, 2.2], [4.1, 2.55]]) sac(m, x, 0, z, 1.15)
    paniers(m, -4.1, 0, 2.55, 1.05)
  })

  const { TIRER, REPOS } = GESTE
  const e = embarquement(n)
  a.tache(...tournee(a, n, [['caisse', 0, 2.85, PI], ['amphore', 3, 3.15, PI], ['sac', 4, 3.05, PI]], [[1.8, e.z, Q], [2.05, 3.55, Q]], Q))
  // le grutier hale un tour complet, porte une caisse à l'entrepôt, puis ravaude
  a.tache(
    [2.8, 8.75, PI, TOUR_DE_GRUE, TIRER, null, null, Q],
    [2.5, 9, 0, 0, REPOS, null, null, Q],
    [1.85, 8.6, 0, 0, REPOS, null, null, Q],
    [1.85, 6.4, 0, 0, REPOS, null, null, Q],
    [2.5, 5.55, PI / 2, 2.5, REPOS, null, 'caisse', Q],
    [2.1, 3.5, 0, 0, REPOS, null, 'caisse', Q],
    [1.4, 2.75, PI, 2.5, REPOS, null, null, Q],
    [1, 3.2, 0, 0, REPOS, null, null, Q],
    [-3.2, 3.05, 0, 0, REPOS, null, null, Q],
    [-5.3, 2.9, PI, 13, 0.45, null, null, Q],
    [-3.2, 3.05, 0, 0, REPOS, null, null, Q],
    [2.05, 3.55, 0, 0, REPOS, null, null, Q],
    [1.85, 6.4, 0, 0, REPOS, null, null, Q],
    [1.85, 8.6, 0, 0, REPOS, null, null, Q],
    [2.5, 9, 0, 0, REPOS, null, null, Q],
  )
}

/** niveau 3 : le port de pierre, son entrepôt à lanterneau et la tour à feu */
function cite(a: Atelier): void {
  const { m } = a
  quais(a, 3)
  a.dans(1.6, Q, 0.4, 0, () => {
    const [w, d, h] = [6, 2.8, 2.25]
    m.boite(0, 0, 0, w + 0.12, 0.3, d + 0.12, MAT.PIERRE, C.pierre)
    a.maison(w, d, h, { t: P.creme, fen: [-2, 2], volet: P.bleu, bande: P.rouge, pente: 0.75, haut: true, soub: false })
    // le lanterneau : un étage de loggia par où l'air sèche les grains
    a.dans(0, h + 0.25, 0, 0, () => {
      a.murs(2.5, 1.7, 0, 1.55, { mur: MAT.ENDUIT, t: P.ocre, bande: null, porte: null, fen: [-0.7, 0, 0.7], volet: null, haut: true })
      m.boite(0, 1.45, 0, 2.6, 0.12, 1.8, MAT.PIERRE, C.pierreClaire, true)
      a.toiture(0, 1.57, 0, 2.5, 1.7, 0.5, MAT.TUILE, C.toit, P.ocre, MAT.ENDUIT, 0.28)
    })
    for (let i = 0; i < 13; i++) m.boite(-2.76 + i * 0.46, h - 0.2, d / 2 + 0.03, 0.2, 0.2, 0.05, MAT.ENDUIT, i % 2 ? P.bleu : P.rouge)
  })
  // du côté de la terre : la porte charretière close, et le quotidien adossé
  a.dans(1.6, Q, -1, PI, () => {
    portail(a, 1.24, 1.74, false)
    for (const s of [-1, 1]) contrefort(m, s * 2.74, 0, 0, 1.85, 0.42, 0.44)
    auventToile(m, -2, 1.86, 0.03, 1.3, 1, P.rouge, 0.36)
    ratelier(m, -2, 0, 0.5, 3, 2)
    avirons(m, 1.95, 0, 0.46, 4)
    tasDeFilet(m, 1.7, 0, 1.15, 0.4)
    paniers(m, 2.35, 0, 0.9, 1.1)
  })
  parvis(a, 3)
  // la halle aux poissons, sous sa toile
  a.dans(0, Q, 0, 0, () => {
    a.etal(5.75, 1.3, -0.5, C.bleu)
    a.caisse(6.6, 3, 0.5, 0.4)
    paniers(m, 6.05, 0, 3, 1.15)
    paniers(m, 6.9, 0, 2.45, 1)
    a.brasero(-2.7, 2.2)
    a.tonneau(-3.3, 1.5)
    a.tonneau(-3.85, 1.35)
    a.charrette(-3.6, -0.6, 1.35, true)
  })
  // la tour à feu, au bout du môle
  a.dans(-6.2, Q, 10.6, 0, () => {
    m.boite(0, 0, 0, 2.2, 0.35, 2.2, MAT.PIERRE, C.pierre)
    m.tour(0, 0.35, 0, [[1.3, 0], [1.12, 3.1]], 4, MAT.PIERRE, C.pierreClaire, true)
    a.dans(0, 0, 0, PI / 4, () => {
      a.porte(0, 0.35, 0.9, 0.62, 1.4)
      a.fenetre(0, 2.25, 0.82, 0.3, 0.42, null)
      m.boite(0, 3.42, 0, 2, 0.16, 2, MAT.PIERRE, C.pierre, true)
      for (const x of [-0.82, 0.82]) for (const z of [-0.82, 0.82]) m.boite(x, 3.58, z, 0.2, 1.45, 0.2, MAT.BOIS, C.bois)
      for (let i = 0; i < 4; i++) a.dans(0, 0, 0, (i * PI) / 2, () => {
        m.boite(0, 4.05, 0.84, 1.6, 0.07, 0.07, MAT.BOIS, C.boisSombre, true)
        for (let u = -3; u <= 3; u++) m.boite(u * 0.22, 3.58, 0.84, 0.045, 0.48, 0.045, MAT.BOIS, C.boisSombre)
      })
      a.brasero(0, 0, 3.58, 1.05)
      m.pavillon(0, 5.03, 0, 1.8, 1.8, 0.75, MAT.TUILE, C.toit, 0.28)
      m.sphere(0, 5.85, 0, 0.09, MAT.BRONZE, C.or, 8)
    })
  })
  a.drapeau(7.1, Q, 3.2, 2.9, P.bleu)
  a.drapeau(-4.95, Q, -3, 2.9, P.rouge)
}

/** un fût lisse, son tore et son chapiteau : pour les rangées qu'on ne voit pas de près */
const fut = (m: Maillage, x: number, y: number, z: number, h: number, r: number) => m.tour(x, y, z, [[r * 1.5, 0], [r * 1.5, 0.07], [r * 1.1, 0.12], [r * 0.9, h - 0.18], [r * 1.5, h - 0.09], [r * 1.55, h]], 14, MAT.MARBRE, P.marbre)

const rang = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n)
/**
 * Un pan de tuiles, de l'égout au faîte : `p(x, v, h)`, x le long de l'égout, v
 * vers le haut, h au-dessus du voligeage. Ses rangs sont des peaux aux sommets
 * partagés, coupées court : quand un boulet l'éventre, la casse n'a rien à
 * retailler hors de la brèche.
 */
function pan(m: Maillage, w: number, long: number, p: (x: number, v: number, h: number) => V3, t: Teinte, chevrons = true): void {
  const n = Math.max(2, Math.round(long / 0.42))
  const travees = rang(Math.max(2, Math.round(w / 0.49))).map((u) => (u - 0.5) * w)
  nappe(m, rang(n).map((v) => travees.map((x) => p(x, v, 0.12))), MAT.TUILE, t)
  nappe(m, rang(n).map((v) => travees.map((x) => p(-x, v, 0))), MAT.BOIS, C.boisSombre)
  nappe(m, [0, 0.12].map((h) => travees.map((x) => p(x, 0, h))), MAT.UNI, nuancer(t, 0.85))
  for (const s of [-1, 1]) nappe(m, [0, 0.12].map((h) => rang(n).map((v) => p((s * w) / 2, s > 0 ? v : 1 - v, h))), MAT.UNI, nuancer(t, 0.85))
  const nb = Math.round(w / 0.26)
  for (let i = 0; i <= nb; i++) {
    const x = -w / 2 + (i * w) / nb
    const c = nuancer(t, 0.8 + m.rnd() * 0.35)
    // le couvre-joint : un demi-rond, sa tuile d'égout un peu plus large que les autres
    nappe(m, rang(n).map((v) => [-1, -0.55, 0.55, 1].map((e, k): V3 => p(x + e * (v ? 0.055 : 0.064), v - (v ? 0 : 0.012), k % 3 ? 0.182 : 0.115))), MAT.UNI, (_, j) => nuancer(c, j % 2 ? 0.94 : 1.03))
    if (chevrons && i % 3 === 1) tube(m, rang(n - 1).map((v) => p(x, v - 0.02, -0.035)), 0.036, MAT.BOIS, C.boisSombre, 4)
  }
}
/** un portique adossé, peint à fresque : on y change la monnaie et l'on y pèse */
function stoa(a: Atelier): void {
  const { m } = a
  const [w, h] = [4.6, 2.05]
  for (let i = 0; i < 2; i++) m.boite(0, 0, 0.1, w + 0.4 - i * 0.24, 0.09 + i * 0.09, 2.6 - i * 0.24, MAT.MARBRE, P.marbre)
  m.boite(0, 0.18, -1, w, 2.75, 0.22, MAT.PIERRE, C.pierreClaire)
  for (const s of [-1, 1]) m.boite(s * (w / 2 - 0.1), 0.18, -0.35, 0.2, 2.1, 1.1, MAT.PIERRE, C.pierreClaire)
  m.boite(0, 0.18, -0.87, w - 0.4, 0.75, 0.03, MAT.ENDUIT, P.rouge)
  m.boite(0, 0.93, -0.87, w - 0.4, 1.35, 0.03, MAT.ENDUIT, P.creme)
  // la fresque : une file de navires sur les vagues
  for (let j = 0; j < 2; j++) for (let i = 0; i < 24; i++) m.poutre([-w / 2 + 0.3 + i * 0.167, 1.12 + j * 0.09 + (i % 2) * 0.06, -0.855], [-w / 2 + 0.467 + i * 0.167, 1.18 + j * 0.09 - (i % 2) * 0.06, -0.855], 0.018, MAT.ENDUIT, j ? P.bleu : nuancer(P.bleu, 1.3), 3)
  for (let i = 0; i < 4; i++) {
    const x = -1.55 + i * 1.03
    m.quad([x - 0.3, 1.26, -0.84], [x + 0.26, 1.26, -0.84], [x + 0.4, 1.42, -0.84], [x - 0.42, 1.44, -0.84], MAT.ENDUIT, C.boisSombre)
    m.quad([x - 0.2, 1.55, -0.84], [x + 0.18, 1.55, -0.84], [x + 0.22, 1.95, -0.84], [x - 0.24, 1.95, -0.84], MAT.ENDUIT, P.rouge)
  }
  for (let i = 0; i < 5; i++) fut(m, -w / 2 + 0.15 + i * ((w - 0.3) / 4), 0.18, 1.05, h, 0.13)
  m.boite(0, 0.18 + h, 1.05, w + 0.1, 0.26, 0.32, MAT.MARBRE, P.marbre, true)
  for (let i = 0; i <= 10; i++) glyphes(m, -w / 2 + 0.05 + (i * (w - 0.1)) / 10, h + 0.24, 1.22, 0.16, 0.17)
  pan(m, w + 0.3, 2.54, (x, v, e) => [x, mix(2.5, 2.95, v) + e, mix(1.35, -1.15, v)], C.toit)
  // le comptoir du changeur, sa balance
  m.boite(1.1, 0.18, 0.1, 1.2, 0.62, 0.42, MAT.BOIS, C.bois)
  m.boite(1.1, 0.8, 0.1, 1.32, 0.05, 0.52, MAT.MARBRE, P.marbre, true)
  m.poutre([1.1, 0.85, 0.1], [1.1, 1.25, 0.1], 0.014, MAT.BRONZE, C.bronze, 6)
  m.poutre([0.88, 1.24, 0.1], [1.32, 1.2, 0.1], 0.011, MAT.BRONZE, C.bronze, 5)
  for (const [x, y] of [[0.88, 1.02], [1.32, 0.98]]) {
    m.poutre([x, y, 0.1], [x, y + 0.22, 0.1], 0.004, MAT.UNI, C.noir, 3)
    m.tour(x, y - 0.02, 0.1, [[0.02, 0], [0.09, 0.03], [0, 0.025]], 10, MAT.BRONZE, C.or)
  }
}

/** niveau 4 : le port de légende. Loges à bateaux, halle aux amphores, stoa et grand phare */
function arsenal(a: Atelier): void {
  const { m } = a
  quais(a, 4)
  // ── la halle aux amphores
  a.dans(1.45, Q, 0.2, 0, () => {
    const [w, d, h] = [5.9, 3, 2.35]
    for (let i = 0; i < 2; i++) m.boite(0, 0, 0.05, w + 0.6 - i * 0.3, 0.1 + i * 0.09, d + 0.55 - i * 0.3, MAT.MARBRE, P.marbre)
    const bandes: [number, Teinte][] = [[0.95, P.rouge], [1.02, C.creme], [1.08, P.bleu]]
    // la halle traverse : de la route, par la porte et les grilles, on voit la mer briller derrière les jarres
    const baies: Baie[] = [[0, 0.19, 1.5, 1.95], [-1.86, 1.15, 0.5, 0.66], [1.86, 1.15, 0.5, 0.66]]
    a.mur(-w / 2, w / 2, 0.19, h, -d / 2 + 0.2, baies, MAT.ENDUIT, P.ocre, bandes, 0.01)
    a.dans(0, 0, -d / 2, PI, () => dosDeHalle(a, w, h, baies))
    for (const s of [-1, 1]) m.boite(s * (w / 2 - 0.1), 0.19, -0.2, 0.2, h - 0.19, d - 0.5, MAT.PIERRE, C.pierreClaire)
    for (let i = 0; i < 6; i++) a.colonne(-w / 2 + 0.25 + i * ((w - 0.5) / 5), d / 2 - 0.2, 0.19, h - 0.19, 0.16)
    m.boite(0, h, 0, w + 0.1, 0.34, d + 0.1, MAT.MARBRE, P.marbre, true)
    for (let i = 0; i <= 14; i++) glyphes(m, -w / 2 + (i * w) / 14, h + 0.12, d / 2 + 0.05, 0.18, 0.21)
    // dedans, les rangées d'amphores sur trois gradins
    for (let g = 0; g < 3; g++) {
      // les gradins s'écartent devant la porte : une charrette passe
      for (const s of [-1, 1]) m.boite(s * 1.76, 0.19, -0.88 + g * 0.4, 1.76, 0.62 - g * 0.24, 0.4, MAT.BOIS, nuancer(C.bois, 0.88 + g * 0.08))
      for (let i = 0; i < 12; i++) if ((i * 7 + g * 3) % 11 && Math.abs(i - 5.5) > 1.6) jarre(m, -w / 2 + 0.6 + i * 0.425 + (i < 6 ? 0.06 : 0.02), 0.8 - g * 0.24, -0.88 + g * 0.4, 1.25)
    }
    a.toiture(0, h + 0.34, 0, w, d, 0.62, MAT.TUILE, C.toit, P.creme, MAT.ENDUIT, 0.38)
    // l'attique, à fenêtres hautes, et ses acrotères dorés
    a.dans(0, h + 0.62, 0, 0, () => {
      a.murs(3.4, 1.7, 0, 1.45, { mur: MAT.ENDUIT, t: P.ocre, bande: null, porte: null, fen: [-1.15, -0.4, 0.4, 1.15], volet: null, haut: true })
      m.boite(0, 1.35, 0, 3.6, 0.16, 1.9, MAT.MARBRE, P.marbre, true)
      a.toiture(0, 1.51, 0, 3.4, 1.7, 0.48, MAT.TUILE, C.toit, P.ocre, MAT.ENDUIT, 0.3)
      for (const s of [-1, 1]) {
        m.tour(s * 1.95, 2.15, 0, [[0.09, 0], [0.16, 0.16], [0.07, 0.34], [0, 0.5]], 9, MAT.BRONZE, C.or)
        for (const b of [-1, 1]) m.poutre([s * 1.95, 2.3, 0], [s * 1.95 + b * 0.22, 2.55, 0], 0.035, MAT.BRONZE, C.or, 5, 0.01)
      }
    })
  })
  // ── la stoa des changeurs
  a.dans(-4.35, Q, -0.55, 0, () => stoa(a))
  a.dans(-4.35, Q, -1.66, PI, () => dosDeStoa(a))
  a.statue(-6.75, 4.6, Q, 2, true)
  a.brasero(-1.75, 2.35, Q)
  // ── les loges : deux nefs de pierre où la flotte hiverne
  const X = [5.95, 8.25]
  for (const x of X) {
    a.dans(x, Q, -0.05, -PI / 2, () => a.toiture(0, 2.45, 0, 6.5, 2.3, 0.85, MAT.TUILE, C.toit, P.creme, MAT.ENDUIT, 0.16))
    m.boite(x, Q + 2.28, 3.15, 2.3, 0.2, 0.3, MAT.MARBRE, P.marbre, true)
    // le tympan peint : un bouclier d'or sur champ bleu
    a.dans(x, Q + 2.48, 3.23, 0, () => {
      m.quad([-0.92, 0.02, 0], [0.92, 0.02, 0], [0, 0.7, 0], [0, 0.7, 0], MAT.ENDUIT, nuancer(P.bleu, 0.9))
      m.poutre([0, 0.24, 0], [0, 0.24, 0.07], 0.18, MAT.BRONZE, C.or, 16, 0.15)
    })
    // la cale : un plan de pierre et des traverses graissées, jusque sous l'eau
    const [h0, h1, z0, z1, l] = [Q - 0.04, Q - 1.75, 3.78, 6.1, 1]
    const pente = C.pierre
    m.quad([x - l, h1, z1], [x + l, h1, z1], [x + l, h0, z0], [x - l, h0, z0], MAT.PIERRE, pente)
    m.quad([x + l, -4, z1], [x + l, -4, z0], [x + l, h0, z0], [x + l, h1, z1], MAT.PIERRE, pente)
    m.quad([x - l, -4, z0], [x - l, -4, z1], [x - l, h1, z1], [x - l, h0, z0], MAT.PIERRE, pente)
    for (let i = 0; i < 9; i++) {
      const u = i / 8
      m.boite(x, Q - 0.1 - u * 1.3, 3.92 + u * 1.76, 1.75, 0.13, 0.17, MAT.BOIS, nuancer(C.bois, 0.7 + m.rnd() * 0.3), true)
    }
    for (const s of [-1, 1]) m.poutre([x + s * 0.6, Q + 0.02, 3.8], [x + s * 0.6, Q - 1.56, 5.95], 0.06, MAT.BOIS, C.boisSombre, 6)
    for (const s of [-1, 1]) m.boite(x + s * 0.42, Q, -0.1, 0.13, 0.17, 6.2, MAT.BOIS, C.bois)
  }
  // une coque au sec sous la première nef ; la loge voisine attend celle qui mouille au môle
  a.dans(X[0], Q + 0.44, 0.05, 0, () => triere(m, true), 0.53)
  avirons(m, X[1] - 0.6, Q, -2.72, 5, 2)
  m.boite(7.1, Q, -3.2, 4.6, 2.45, 0.2, MAT.PIERRE, C.pierreClaire)
  for (const x of [4.8, 7.1, 9.4]) {
    m.boite(x, Q + 2.28, -0.05, 0.3, 0.2, 6.5, MAT.PIERRE, C.pierreClaire, true)
    fut(m, x, Q, 3.1, 2.28, 0.14)
    for (let i = 1; i < 5; i++) {
      m.boite(x, Q, 3.1 - i * 1.5, 0.24, 2.28, 0.24, MAT.PIERRE, C.pierreClaire)
      m.boite(x, Q + 2.14, 3.1 - i * 1.5, 0.34, 0.12, 0.34, MAT.PIERRE, C.pierre, true)
    }
  }
  a.dans(7.1, Q, -3.3, PI, () => dosDesLoges(a))
  parvis(a, 4)
  // ── le phare : trois corps, le feu, et le dieu qui le garde
  a.dans(-6.2, Q, 11, 0, () => {
    m.boite(0, -4, 0, 4.2, 4, 4.2, MAT.PIERRE, C.pierreClaire)
    m.boite(0, 0, 0, 3.6, 0.3, 3.6, MAT.PIERRE, C.pierre)
    a.dans(0, 0.3, 0, PI / 4, () => m.tour(0, 0, 0, [[1.95, 0], [1.68, 3.7]], 4, MAT.PIERRE, C.pierreClaire, true))
    // les chaînes d'angle : sans elles, une tour aussi haute se fendrait à la première secousse
    for (let i = 0; i < 9; i++) for (const [s, e] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const [y, r, g] = [0.3 + i * 0.41, 1.379 - (i + 0.5) * 0.0212, (i + (s > 0 ? 1 : 0) + (e > 0 ? 1 : 0)) % 2]
      m.boite(s * (r - (g ? 0.24 : 0.14) + 0.03), y, e * (r - (g ? 0.14 : 0.24) + 0.03), g ? 0.48 : 0.28, 0.404, g ? 0.28 : 0.48, MAT.PIERRE, nuancer(P.marbre, 0.9 + m.rnd() * 0.1))
    }
    m.boite(0, 2.33, 0, 2.6, 0.09, 2.6, MAT.MARBRE, P.marbre, true)
    m.boite(0, 4, 0, 2.75, 0.2, 2.75, MAT.MARBRE, P.marbre, true)
    m.boite(0, 4.2, 0, 2.95, 0.1, 2.95, MAT.MARBRE, P.marbre, true)
    for (let i = 0; i < 4; i++) a.dans(0, 0, 0, (i * PI) / 2, () => {
      for (const y of [1.5, 2.75]) grille(m, 0, y, 1.36 - y * 0.05, 0.32, 0.46)
      for (let u = -3; u <= 3; u++) m.boite(u * 0.42, 4.3, 1.38, 0.24, 0.34, 0.16, MAT.PIERRE, C.pierreClaire)
      m.sphere(1.3, 4.72, 1.3, 0.13, MAT.BRONZE, C.or, 9)
      // un bandeau de vagues, bleu sur marbre, et les dauphins qui les suivent
      m.boite(0, 3.66, 1.18, 2.36, 0.26, 0.06, MAT.ENDUIT, C.creme, true)
      vagues(m, -1.14, 1.14, 3.69, 1.215, 0.19, P.bleu)
      if (i) for (const s of [-1, 1]) dauphin(m, s * 0.62, 2.95, 1.26, 0.46, -s, C.or)
    })
    a.porte(0, 0.3, 1.4, 0.82, 1.75, P.bleu)
    for (let i = 0; i < 2; i++) m.boite(0, 0, 1.95 + i * 0.28, 1.3, 0.24 - i * 0.11, 0.3, MAT.PIERRE, C.pierreClaire)
    m.tour(0, 4.3, 0, [[1.08, 0], [0.9, 2.5]], 8, MAT.PIERRE, hex('#cfc0a0'), true)
    m.tour(0, 6.8, 0, [[0.92, 0], [1.14, 0.1], [1.14, 0.22], [0, 0.22]], 16, MAT.MARBRE, P.marbre)
    for (let i = 0; i < 8; i++) m.tour(cos(i * 0.785) * 0.82, 7.02, sin(i * 0.785) * 0.82, [[0.11, 0], [0.11, 0.06], [0.08, 0.1], [0.07, 1.2], [0.12, 1.27], [0.12, 1.35]], 10, MAT.MARBRE, P.marbre)
    m.tour(0, 7.02, 0, [[0.2, 0], [0.42, 0.3], [0.46, 0.42], [0.38, 0.38]], 12, MAT.BRONZE, C.bronze)
    a.flamme(0, 7.35, 0, 0.95, 5)
    m.tour(0, 8.37, 0, [[0.98, 0], [1.04, 0.1], [0.98, 0.2], [0, 0.2]], 16, MAT.MARBRE, P.marbre)
    m.galbe(0, 8.57, 0, [[0.92, 0], [0.7, 0.34], [0.3, 0.58], [0.1, 0.66]], 16, MAT.BRONZE, meler(C.bronze, C.or, 0.3), 1, 2)
    // le trident
    m.poutre([0, 9.1, 0], [0, 10.35, 0], 0.045, MAT.BRONZE, C.or, 7, 0.03)
    m.poutre([-0.26, 9.95, 0], [0.26, 9.95, 0], 0.032, MAT.BRONZE, C.or, 6)
    for (const s of [-1, 0, 1]) m.poutre([s * 0.25, 9.93, 0], [s * 0.27, 10.45 + (s ? 0 : 0.15), 0], 0.04, MAT.BRONZE, C.or, 6, 0.006)
  })
  for (const [x, z, t] of [[4.6, -3.15, P.rouge], [-7.1, -3, P.bleu], [-1.75, -3.15, P.rouge]] as [number, number, Teinte][]) a.drapeau(x, Q, z, 3.6, t)
}

// ── Le port vu de la terre ───────────────────────────────────────────────────
// C'est par là qu'on arrive. Ces façades se dressent dans un repère tourné vers la route : +Z vient à la rencontre du joueur.

/** un vantail de la porte charretière, charnière à l'origine, planches des deux côtés */
function vantail(a: Atelier, w: number, h: number, t: Teinte): void {
  const { m } = a
  a.planches(0, w, 0, h, 0.022, t, 0.14)
  a.dans(w, 0, 0, PI, () => a.planches(0, w, 0, h, 0.022, t, 0.14))
  for (const x of [0.02, w - 0.02]) m.boite(x, 0, 0, 0.045, h, 0.06, MAT.BOIS, nuancer(t, 0.7))
  for (const e of [-1, 1]) {
    for (const k of [0.12, 0.5, 0.86]) {
      m.boite(w / 2, h * k, e * 0.042, w * 0.98, 0.1, 0.03, MAT.BOIS, nuancer(t, 0.78), true)
      for (let i = 0; i < 4; i++) tourne(m, w * (0.14 + i * 0.24), h * k + 0.05, e * 0.058, [[0.022, -0.017], [0.022, 0.017]], 5, MAT.BRONZE, C.bronze)
    }
    tube(m, [[0.07, h * 0.17, e * 0.05], [w - 0.07, h * 0.5, e * 0.05]], 0.035, MAT.BOIS, nuancer(t, 0.74), 4)
  }
}
/** la porte charretière et son porche : deux colonnes rouges, un pignon bleu où bondissent les dauphins du dieu */
function portail(a: Atelier, w: number, h: number, ouvert: boolean): void {
  const { m } = a
  const [b, x, z] = [0.19, w / 2 + 0.3, 0.98]
  const y = b + h + 0.2
  // les piédroits, le linteau, et le seuil que les roues ont creusé
  for (const s of [-1, 1]) m.boite(s * (w / 2 + 0.13), 0, 0.08, 0.26, b + h, 0.2, MAT.PIERRE, nuancer(P.marbre, 0.95))
  m.boite(0, b + h, 0.09, w + 0.62, 0.24, 0.24, MAT.PIERRE, P.marbre, true)
  m.boite(0, 0, 0.44, w + 0.2, 0.1, 0.5, MAT.PIERRE, nuancer(C.pierreClaire, 0.92))
  const t = nuancer(P.bleu, 0.92)
  if (ouvert) {
    a.dans(w / 2, b - 0.06, 0.2, -1.36, () => vantail(a, w / 2 - 0.02, h, t))
    a.dans(-w / 2, b - 0.06, 0.2, -1.92, () => vantail(a, w / 2 - 0.02, h, t))
  } else {
    m.boite(0, b, -0.06, w, h, 0.05, MAT.UNI, C.noir)
    a.dans(-w / 2, b, 0.03, 0, () => vantail(a, w / 2 - 0.01, h, t))
    a.dans(w / 2, b, 0.03, PI, () => vantail(a, w / 2 - 0.01, h, t))
    for (const s of [-1, 1]) a.dans(s * 0.12, b + h * 0.5, 0.05, 0, () => anneau(m, 0.075))
  }
  for (const s of [-1, 1]) {
    m.boite(s * x, 0, z, 0.46, 0.13, 0.46, MAT.PIERRE, C.pierreClaire)
    // des fûts lisses et peints, à la vieille mode du pays ; le pied est plus sombre : la boue s'y voit moins
    const [f, c] = [y - 0.13, nuancer(P.rouge, 1.12)]
    tourne(m, s * x, 0.13, z, [[0.168, 0], [0.163, 0.42], [0.17, 0.43], [0.17, 0.47], [0.16, 0.48], [0.152, f * 0.5], [0.135, f - 0.26], [0.15, f - 0.24], [0.15, f - 0.2], [0.21, f - 0.1], [0.2, f - 0.07]], 18, MAT.ENDUIT, (j) => (j < 2 ? nuancer(P.bleu, 0.62) : j < 4 || j === 7 || j === 8 ? C.or : j > 8 ? P.creme : c))
    m.boite(s * x, y - 0.07, z, 0.44, 0.07, 0.44, MAT.MARBRE, P.marbre, true)
    m.boite(s * x, y, z / 2, 0.26, 0.2, z, MAT.MARBRE, nuancer(P.marbre, 0.95), true)
  }
  m.boite(0, y, z, 2 * x + 0.44, 0.22, 0.32, MAT.MARBRE, P.marbre, true)
  for (let i = 0; i <= 6; i++) glyphes(m, -x + (i * x) / 3, y + 0.02, z + 0.16, 0.15, 0.17)
  // deux pans et leur faîtière ; le champ bleu du tympan entre ses rampants de marbre
  const [l, y0, y1] = [x + 0.36, y + 0.15, y + 0.82]
  for (const s of [-1, 1]) pan(m, 2.3, 1.55, (u, v, e) => [s * l * (1 - v), mix(y0, y1, v) + e, 0.13 - s * u], C.toit, false)
  tube(m, rang(5).map((u): V3 => [0, y1 + 0.12, -1.02 + u * 2.32]), 0.085, MAT.UNI, (u) => nuancer(C.toit, 0.9 + (Math.round(u * 5) % 2) * 0.14), 7)
  m.quad([-l + 0.2, y0 + 0.07, 1.17], [l - 0.2, y0 + 0.07, 1.17], [0, y1 - 0.02, 1.17], [0, y1 - 0.02, 1.17], MAT.ENDUIT, nuancer(P.bleu, 0.86))
  for (const s of [-1, 1]) {
    const v = (u: number) => (s > 0 ? 1 - u : u)
    nappe(m, [-0.1, 0.03].map((h) => rang(3).map((u): V3 => [s * l * (1 - v(u)), mix(y0, y1, v(u)) + h, 1.285])), MAT.MARBRE, P.marbre)
  }
  // le tympan
  const g = 1.185
  trident(m, 0, y + 0.27, g, 0.5)
  for (const s of [-1, 1]) dauphin(m, s * 0.44, y + 0.35, g, 0.54, -s, C.or)
  tourne(m, 0, y + 0.97, g + 0.04, [[0.09, 0], [0.13, 0.06], [0.06, 0.14], [0.1, 0.22], [0.05, 0.34], [0, 0.44]], 9, MAT.BRONZE, C.or)
  lanterne(a, 0, y - 0.32, 0.34, 1.5)
}
/** le soubassement de grandes pierres, l'enduit chaulé et le bandeau de vagues qui courent d'un bout à l'autre d'un mur de `w`, en contournant `non` */
function parure(a: Atelier, w: number, y0: number, y1: number, t: Teinte, baies: Baie[], non: number, ep = 0.024): void {
  const { m } = a
  const u = m.usure
  m.usure = 0.42
  // d'un seul tenant jusqu'au toit : la plinthe, le champ, et la bande claire où court la frise
  a.mur(-w / 2, w / 2, y0 + 0.62, y1 - 0.05, 0.026, baies, MAT.ENDUIT, C.creme, [[y0 + 0.92, P.rouge], [y0 + 0.95, C.creme], [y1 - 0.34, t]], ep)
  // le retour du haut lui donne son épaisseur : éventré, ce n'est qu'un enduit, pas un second mur
  if (!baies.length) m.quad([-w / 2, y1 - 0.05, 0.026], [w / 2, y1 - 0.05, 0.026], [w / 2, y1 - 0.05, 0], [-w / 2, y1 - 0.05, 0], MAT.ENDUIT, C.creme)
  m.usure = u
  for (const s of [-1, 1]) {
    const l = w / 2 - non
    if (l < 0.2) continue
    const nb = Math.max(1, Math.round(l / 0.7))
    for (let i = 0; i < nb; i++) for (let j = 0; j < 2; j++) {
      const q = l / nb
      m.boite(s * (non + (i + 0.5) * q), y0 + j * 0.31, 0.03, q - 0.012, 0.305, 0.1 - j * 0.03 + m.rnd() * 0.02, MAT.PIERRE, nuancer(C.pierre, 0.84 + m.rnd() * 0.24), j > 0)
    }
    const c = s * (non + l / 2)
    m.boite(c, y1 - 0.36, 0.035, l, 0.06, 0.12, MAT.PIERRE, P.marbre, true)
    vagues(m, c - l / 2 + 0.02, c + l / 2 - 0.02, y1 - 0.275, 0.034, 0.19, P.bleu)
  }
}
/** le dos de la halle : la grand-porte ouverte sur la mer, l'auvent aux amphores, le banc des porteurs */
function dosDeHalle(a: Atelier, w: number, h: number, baies: Baie[]): void {
  const { m } = a
  portail(a, 1.5, 1.95, true)
  parure(a, w, 0.19, h, P.creme, baies, 1.02, 0.226)
  for (const [x, y, u, v] of baies.slice(1)) grille(m, x, y, 0.03, u, v, 0.14)
  for (const s of [-1, 1]) contrefort(m, s * 2.7, 0, 0, 2.05, 0.44, 0.48)
  auventToile(m, -1.98, 2, 0.05, 1.42, 1.16, P.rouge, 0.42)
  ratelier(m, -1.98, 0.02, 0.62, 4, 2)
  pithos(m, -1.4, 0.02, 1.42, 0.82)
  // le banc, les paniers du matin, les avirons contre le contrefort et le filet qu'on a laissé choir
  m.boite(1.86, 0.4, 0.42, 1, 0.07, 0.36, MAT.PIERRE, C.pierreClaire, true)
  for (const s of [-0.36, 0.36]) m.boite(1.86 + s, 0, 0.4, 0.16, 0.4, 0.3, MAT.PIERRE, C.pierre)
  paniers(m, 1.62, 0.47, 0.42, 0.92)
  jarre(m, 2.1, 0.47, 0.42, 0.85)
  avirons(m, 2.5, 0.02, 0.86, 3, 2.1)
  tasDeFilet(m, 1.7, 0.02, 1.2, 0.42)
  glene(m, 2.5, 0.02, 1.35, 0.2, 0.3)
}
/** le dos de la stoa : quatre contreforts, le grand filet pendu à ses chevilles, les nasses, le lierre au coin de la mer */
function dosDeStoa(a: Atelier): void {
  const { m } = a
  parure(a, 4.6, 0.18, 2.72, nuancer(P.ocre, 1.08), [], 0)
  m.boite(0, 2.72, 0.06, 4.66, 0.09, 0.16, MAT.MARBRE, P.marbre, true)
  for (const x of [-2.06, -0.72, 0.72, 2.06]) contrefort(m, x, 0, 0, 2.3, 0.36, 0.46)
  for (const x of [-1.39, 1.39]) grille(m, x, 1.32, 0.03, 0.46, 0.62)
  for (const x of [-0.44, 0, 0.44]) tube(m, [[x, 2.16, 0.02], [x, 2.2, 0.16]], 0.022, MAT.BOIS, C.boisSombre, 5)
  // il pend en guirlande d'une cheville à l'autre, et traîne sur la dalle
  filet(m, (u, v) => [-0.5 + u, 2.17 - v * 1.8 - 0.16 * Math.abs(sin(u * PI * 2.2 + 0.2)) * (1 - v * 0.7), 0.1 + 0.07 * sin(u * 11) * v + 0.1 * sin(v * PI) + v * v * 0.2], 14, 16, hex('#a5683f'), { lest: true, flotteurs: true, r: 0.007 })
  for (const [x, y, z, b] of [[-1.6, 0.02, 0.5, 0.1], [-1.14, 0.02, 0.52, -0.15], [-1.36, 0.35, 0.46, 1.4]]) nasse(m, x, y, z, b)
  paniers(m, -1.75, 0.02, 1, 1.05)
  for (const [x, b] of [[1.08, -0.1], [1.42, 0.12], [1.74, -0.05]]) ancre(m, x, 0.02, 0.32, b, 1.05)
  glene(m, 1.3, 0.02, 0.86, 0.24, 0.4)
  // le flanc tourné vers la grève : on le voit de loin quand on longe la mer
  a.dans(2.31, 0, -0.71, PI / 2, () => {
    parure(a, 1.3, 0.18, 2.26, nuancer(P.ocre, 1.08), [], 0)
    grille(m, 0.12, 1.12, 0.03, 0.42, 0.5)
    tube(m, [[-0.4, 1.62, 0.02], [-0.4, 1.66, 0.14]], 0.02, MAT.BOIS, C.boisSombre, 5)
    for (let i = 0; i < 3; i++) tube(m, pendre([-0.44 - i * 0.02, 1.66, 0.06 + i * 0.03], [-0.36 + i * 0.02, 1.66, 0.06 + i * 0.03], 0.42 + i * 0.05, 8), 0.018, MAT.UNI, nuancer(C.chaume, 0.76 + i * 0.08), 4)
  })
  lierre(m, 0.04, [[2.26, 0.9, 0.3, 0.55], [2.16, 1.75, 0.46, 0.55], [1.9, 2.4, 0.6, 0.34], [1.2, 2.66, 0.6, 0.2], [0.42, 2.74, 0.44, 0.12]], [[2.36, 1.9], [2.1, 2.3]])
}
/** le dos des loges : trois contreforts au pied dans l'herbe, l'éperon pris à l'ennemi, le mât de rechange */
function dosDesLoges(a: Atelier): void {
  const { m } = a
  parure(a, 4.6, -0.05, 2.45, P.creme, [], 0)
  for (const x of [-2.14, 0, 2.14]) contrefort(m, x, -0.45, 0, 2.5, 0.44, 0.52)
  for (const x of [-1.07, 1.07]) {
    grille(m, x, 1.24, 0.03, 0.72, 0.46)
    // au pignon, le bouclier d'or des équipages, entre deux dauphins
    disque(m, [x, 2.84, 0.05], [0, 0, 1], 0.21, MAT.BRONZE, C.bronze, 16)
    disque(m, [x, 2.84, 0.065], [0, 0, 1], 0.15, MAT.ENDUIT, P.bleu, 14)
    disque(m, [x, 2.84, 0.08], [0, 0, 1], 0.06, MAT.BRONZE, C.or, 8)
    for (const s of [-1, 1]) dauphin(m, x + s * 0.42, 2.66, 0.05, 0.36, -s, C.or)
  }
  // l'éperon de bronze, cloué en trophée
  tube(m, [[0, 1.72, 0.2], [0, 1.68, 0.5], [0, 1.64, 0.72]], (u) => 0.14 - u * 0.05, MAT.BRONZE, C.bronze, 9)
  for (const y of [1.56, 1.65, 1.74]) m.boite(0, y, 0.76, 0.26, 0.04, 0.34, MAT.BRONZE, nuancer(C.bronze, 1.15), true)
  // le mât de rechange sur ses corbeaux, et ses cordes
  for (const x of [-1.8, -0.4]) m.boite(x, 0.72, 0.2, 0.12, 0.12, 0.4, MAT.BOIS, C.boisSombre, true)
  tube(m, [[-2.05, 0.92, 0.3], [-1, 0.93, 0.3], [-0.24, 0.92, 0.3]], (u) => 0.085 - u * 0.025, MAT.BOIS, PIN, 8)
  for (const x of [-1.7, -0.6]) tube(m, pendre([x - 0.12, 0.98, 0.32], [x + 0.12, 0.98, 0.32], 0.24, 7), 0.018, MAT.UNI, C.chaume, 4)
}
/** devant le port, la terre battue où l'on charge les ânes et où l'on ravaude en se racontant la mer */
function parvis(a: Atelier, n: number): void {
  const { m } = a
  const s = (x: number, z: number) => sol(a, x, z)
  a.dans(-5.5, s(-5.5, -5.1), -5.1, 0.16, () => claieAFilet(m, 2.4, 1.55, hex('#a5683f')))
  auSec(a, -3.1, -6.2, 1.75, 1.12)
  tasDeFilet(m, -4.35, s(-4.35, -5.5), -5.5, 0.46)
  // et sur la grève, au bout du quai, celle qui repart à l'aube
  auSec(a, -10.5, -3.7, 0.42, 1.12)
  nasse(m, -9.3, s(-9.3, -4) + 0.01, -4, 0.7)
  nasse(m, -9.05, s(-9.05, -3.55) + 0.01, -3.55, -0.4)
  glene(m, -9.5, s(-9.5, -3.2) + 0.01, -3.2, 0.2, 0.6)
  // les ancres de pierre qu'on voue au dieu au retour d'une mauvaise mer
  for (const [x, b, k] of [[-3.5, 0.15, 1.2], [-4, -0.2, 1.05], [-4.45, 0.1, 1.3]]) ancre(m, x, s(x, -3.75) - 0.05, -3.75, b + PI, k)
  a.dans(0, s(-1.5, -5), 0, 0, () => a.charrette(-1.35, -5.05, 1.25, false))
  a.dans(-1.35, s(-1.5, -5) + 0.56, -5.05, 1.25, () => { for (let i = 0; i < 6; i++) jarre(m, -0.2 + (i % 2) * 0.36, 0, -0.5 + Math.floor(i / 2) * 0.42, 1.1) })
  if (n < 4) return void cedres(m, 5, s(5, -4.5) - 0.03, -4.5, 0.05, 2.6, 3)
  cedres(m, 5.7, s(5.7, -4.6) - 0.03, -4.6, 0.04, 2.5, 3)
  glene(m, 4.05, s(4.05, -4.3), -4.3, 0.26, 0.5)
}
