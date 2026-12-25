import type { Allure } from '../game/allure'
import * as A from './armurerie'
import { assombrir, AZUR, B, baudrier, BOUC, CUIR, DEFENSES, fourreau, lame, lance, MD, MG, NOIR, OS_G, ROUGE, SOMBRE } from './armurerie'
import { caillou } from './cite/decombres'
import { C, hex, MAT, Maillage, OS, PAS, type Teinte } from './maillage'
import { lisse, mix, type V3 } from './maths'
import * as G from './personnages'

/*
 * L'ATTIRAIL DE GUERRE. Les corps, les casques et les cuirasses viennent du tailleur (personnages.ts) ; ici on les
 * arme. Chaque arme a son os propre, car un bouclier qui se lève ne suit pas le
 * bras qui le porte : il se présente de face. Voir `armer` dans animation.ts.
 */
export { OS_G } from './armurerie'

/** gestes de guerre : la partie entière dit lequel, la fraction où il en est */
export const COMBAT = { ESTOC: 4, TAILLE: 5, ARC: 6, TOUCHE: 7, GARDE: 8, FRONDE: 9, POUSSER: 10, ABRI: 11, GRIMPER: 12, ACCLAMER: 13, HAUT: 14, PARADE: 15, REVERS: 16, BAS: 17, ESQUIVE: 18, JET: 40, GENOU: 41, HACHE: 42 } as const

const nu = (al: Partial<Allure>): Maillage =>
  G.habiller({ silhouette: 'tunique', carrure: 'moyenne', coiffure: 'rase', barbe: 'courte', parure: 'aucune', peau: '#b98357', poil: '#3b281b', tunique: '#ffffff', cape: null, ...al }, G.visageDe(al))
/** une troupe se taille à la finesse de la mêlée : on en voit cent à la fois */
const troupe = (f: () => Maillage, finesse: G.Finesse = 1) => () => G.incarner(G.avecFinesse(finesse, f))

/** la tunique blouse au-dessus de la ceinture et crèverait la cuirasse : on la serre dessous */
function cuirasse(al: Partial<Allure>): Maillage {
  const m = nu({ silhouette: 'armure', ...al })
  const b = m.tampon()
  const f = new Float32Array(b.buffer)
  for (let i = 0; i < m.n; i++) {
    const y = f[i * 8 + 1]
    if (b[i * PAS + 28] !== MAT.TEINTE || b[i * PAS + 29] !== OS.ETOFFE || y < 0.7) continue
    const k = 1 - 0.17 * lisse(0.7, 0.73, y)
    f[i * 8] *= k
    f[i * 8 + 2] *= k
    if (y > 0.93) f[i * 8 + 1] -= 0.012
  }
  // au loin, les lambrequins ne sont plus qu'une jupe d'un seul tenant : sans eux, l'homme changeait de couleur en s'éloignant
  if (!G.nb(0, 1, 1, 1)) {
    m.os = OS.ETOFFE
    G.nappe(m, 14, 2, (u, w) => {
      const a = u * Math.PI * 2
      return [Math.sin(a) * (0.151 + 0.021 * w), 0.676 - 0.13 * w, Math.cos(a) * (0.118 + 0.019 * w)]
    }, { mat: MAT.TEINTE, boucle: true, trame: () => [G.TRAME.CUIR], t: (u, w) => assombrir([128, 82, 50], (Math.round(u * 14) % 2 ? 0.8 : 1.12) * (w > 0.9 ? 1.25 : 1)) })
    m.os = 0
  }
  return m
}
/** un guerrier cuirassé, dont on change le bronze pour une autre matière (voir TRAME) et le cuir des lambrequins pour une autre peau */
function arme(al: Partial<Allure>, trame: typeof G.TRAME.CUIR | typeof G.TRAME.LIN, t: Teinte, franges: Teinte): Maillage {
  const m = cuirasse(al)
  const b = m.tampon()
  const f = new Float32Array(b.buffer)
  for (let i = 0; i < m.n; i++) {
    const o = i * PAS
    const os = b[o + 29]
    // les jambières restent de bronze, et les boutons
    const [de, vers]: [Teinte, Teinte] | [null, null] = b[o + 28] === MAT.BRONZE && os === OS.TRONC && b[o + 17] < 165 ? [C.bronze, t] : b[o + 19] === G.TRAME.CUIR ? [[128, 82, 50], franges] : [null, null]
    if (!de) continue
    if (b[o + 28] === MAT.BRONZE) {
      b[o + 28] = MAT.TEINTE
      f[i * 8 + 5] *= 15
      f[i * 8 + 6] *= 5
    }
    if (os === OS.TRONC) b[o + 19] = trame
    // la sueur et la poussière montent du bas
    const k = (b[o + 16] / de[0]) * (0.8 + 0.25 * lisse(0.66, 0.92, f[i * 8 + 1]) - 0.1 * Math.abs(Math.sin(f[i * 8] * 61 + f[i * 8 + 1] * 37)))
    for (let q = 0; q < 3; q++) b[o + 16 + q] = Math.min(255, vers[q] * k)
  }
  return m
}

/** inscrit une valeur 0..1 dans les sommets posés par `f`, que le shader relit */
function marquer(m: Maillage, v: number, f: () => void): void {
  const de = m.n
  f()
  const b = m.tampon()
  for (let i = de; i < m.n; i++) b[i * PAS + 19] = Math.round(v * 255)
}

/** corselet de lin encollé, à lambrequins : le fantassin troyen reste clair */
function lin(): Maillage {
  return arme({}, G.TRAME.LIN, hex('#c2b391'), hex('#bcab84'))
}
/** demi-hauteur de l'arc : la même dans `armer`, qui tire la corde */
const ARC = 0.43
function arc(m: Maillage, e = 0): void {
  const [x, y, z] = MG
  m.os = OS_G.ARC
  // double courbure : le bois revient vers la corde aux deux bouts
  const p = Array.from({ length: 11 }, (_, i): V3 => {
    const u = i / 5 - 1
    return [x, y + u * ARC, z + 0.02 - 0.15 * Math.abs(u) ** 1.7 + (Math.abs(u) > 0.9 ? 0.05 : 0)]
  })
  for (let i = 0; i < 10; i++) m.poutre(p[i], p[i + 1], 0.021 - Math.abs(i - 4.5) * 0.0021, MAT.BOIS, i > 3 && i < 6 ? CUIR : C.boisClair, 6)
  m.os = OS_G.CORDE
  const c: V3 = [x, y, z - 0.09]
  m.poutre([x, y - ARC + 0.01, z - 0.08], c, 0.005, MAT.UNI, C.creme, 4)
  m.poutre(c, [x, y + ARC - 0.01, z - 0.08], 0.005, MAT.UNI, C.creme, 4)
  m.os = OS_G.TRAIT
  trait(m, 0, 0.62)
  m.os = 0
  // le carquois : le cuir cousu, son fond et sa gueule de bronze, les empennages qui dépassent, chacun de travers
  const [bas, haut]: V3[] = [[-0.08, 0.6, -0.125 - e], [0.075, 0.95, -0.135 - e]]
  const au = (k: number): V3 => [0, 1, 2].map((q) => bas[q] + (haut[q] - bas[q]) * k) as V3
  G.tube(m, [au(0), au(0.5), au(1)], (u) => 0.033 + 0.008 * u, G.nb(6, 9, 10, 14), G.nb(2, 4, 6, 8), MAT.UNI, (u, w) => assombrir(CUIR, Math.abs(u - 0.5) < 0.06 ? 0.6 : 0.95 + 0.1 * Math.sin(w * 12)))
  for (const [k, r] of [[0.02, 0.036], [0.62, 0.041], [0.97, 0.0455]]) m.poutre(au(k), au(k + 0.045), r, MAT.BRONZE, SOMBRE, G.nb(5, 9, 9, 12))
  for (let i = 0; i < G.nb(3, 7, 7, 9); i++) {
    const [x1, z1] = [0.07 + Math.sin(i * 2.4) * 0.021, -0.135 - e + Math.cos(i * 2.4) * 0.021]
    const l = 0.075 + 0.02 * Math.sin(i * 5)
    m.poutre([x1, 0.935, z1], [x1 + l * 0.42, 0.935 + l * 1.05, z1 + (z1 + 0.135 + e) * 0.6], 0.003, MAT.UNI, i % 3 ? C.creme : hex('#a5493a'), 4, 0.012)
  }
  baudrier(m, CUIR, e)
}
function trait(m: Maillage, z0: number, z1: number, k = 1): void {
  m.poutre([0, 0, z0], [0, 0, z1 - 0.05], 0.006 * k, MAT.BOIS, C.boisClair, 4)
  m.poutre([0, 0, z1 - 0.06], [0, 0, z1 + 0.02], 0.015 * k, MAT.BRONZE, SOMBRE, 4, 0.001)
  for (const a of [0, 2.1, 4.2]) {
    const [c, s] = [Math.cos(a) * 0.026, Math.sin(a) * 0.026]
    m.quad([0, 0, z0 + 0.02], [0, 0, z0 + 0.13], [c, s, z0 + 0.1], [c, s, z0], MAT.UNI, C.creme)
  }
}

/** ôte d'un modèle ce qui n'y a pas sa place : tout le monde n'a pas de quoi se payer des jambières */
function oter(m: Maillage, mat: number, ...os: number[]): Maillage {
  const b = m.tampon()
  const garde = (i: number) => b[i * PAS + 28] !== mat || !os.includes(b[i * PAS + 29])
  const l = m.idx
  m.idx = []
  for (let i = 0; i < l.length; i += 3) if (garde(l[i])) m.idx.push(l[i], l[i + 1], l[i + 2])
  return m
}
/** une cape par-dessus la cuirasse : le bout des épaulières, dans le dos, se couche dessous au lieu de la crever */
function draper(m: Maillage, o: G.Cape): Maillage {
  const b = m.tampon()
  const f = new Float32Array(b.buffer, b.byteOffset, m.n * 8)
  for (let i = 0; i < m.n; i++) {
    const [x, y, z] = [f[i * 8], f[i * 8 + 1], f[i * 8 + 2]]
    if (b[i * PAS + 29] !== OS.TRONC || z > -0.03 || y < 0.84) continue
    const k = lisse(0.97, 0.915, y)
    f[i * 8 + 2] = Math.max(z, -0.93 * mix(0.095, 0.108, k) * Math.sqrt(Math.max(0.1, 1 - (x / mix(0.164, 0.194, k)) ** 2)) + 0.014)
  }
  G.chlamyde(m, o, 1.1)
  return m
}
const sansJambieres = (m: Maillage) => oter(m, MAT.BRONZE, OS.CUISSE_G, OS.CUISSE_D)
/** le bonnet à pointe rabattue */
function phrygien(m: Maillage, mat: number, t: Teinte): void {
  m.os = OS.TETE
  G.nappe(m, G.nb(10, 18, 24, 36), G.nb(6, 9, 12, 18), (u, w) => {
    const a = u * Math.PI * 2
    const r = Math.cos(Math.min(1, w) * 1.5) ** 0.75
    const avance = Math.max(0, w - 0.55) * 0.16
    return [Math.sin(a) * 0.078 * r, 1.142 - 0.03 * (1 - w) * (0.5 - 0.5 * Math.cos(a)) + w * 0.115 - avance * 0.35, -0.008 + Math.cos(a) * (Math.cos(a) < 0 ? 0.104 : 0.088) * r + avance]
  }, { mat, boucle: true, t: (u, w) => assombrir(t, w < 0.12 ? 0.55 : 0.85 + 0.15 * Math.sin(u * 25 + w * 6)) })
  // la pointe retombe sur le front
  G.tube(m, [[0, 1.19, -0.012], [0, 1.246, 0.016], [0, 1.263, 0.062], [0, 1.243, 0.103], [0, 1.212, 0.116]], (u) => 0.058 - 0.045 * Math.min(1, u * 1.15), G.nb(5, 7, 9, 12), G.nb(3, 5, 7, 10), mat, (u, w) => assombrir(t, 0.82 + 0.16 * Math.sin(u * 20 + w * 9)))
  for (const s of [-1, 1]) m.poutre([s * 0.074, 1.13, 0.012], [s * 0.062, 1.05, 0.026], 0.012, mat, t, 5, 0.008)
  m.os = 0
}

// ── Les troupes : deux allures par métier, que l'on distingue de loin ──
const ROND = 0.262
/** le lancier au corselet de lin : casque ouvert, jambières */
function soldat(): Maillage {
  const m = lin()
  G.casque(m, { crin: null, ferme: false })
  A.cimier(m, ['bas', 'haut'])
  A.rondache(m, ROND, MAT.TEINTE, B, ['astre', 'dauphin', 'taureau'])
  lance(m)
  return m
}
/** le lancier venu comme il était : une tunique, un manteau court, le pilos */
function soldat2(): Maillage {
  const m = nu({ barbe: 'aucune', coiffure: 'long', poil: '#4a2f1f', peau: '#c1905f' })
  A.pilos(m, MAT.BRONZE, C.bronze)
  G.chlamyde(m, { t: hex('#8f7a58'), long: 0.46, galon: hex('#5b3a24') }, 1.02)
  fourreau(m)
  baudrier(m, CUIR, 0.006)
  A.rondache(m, ROND, MAT.TEINTE, B, ['dauphin', 'serpent', 'tourbillon'])
  lance(m, 1.56)
  return m
}
/** l'hoplite tout en bronze, derrière son corinthien baissé */
function veteran(): Maillage {
  const m = cuirasse({ barbe: 'longue', poil: '#5a4634', peau: '#a87548' })
  G.casque(m, { crin: null, corinthien: true })
  A.cimier(m, ['haut', 'travers'])
  fourreau(m, false, 0.018)
  baudrier(m, CUIR, 0.026)
  A.rondache(m, 0.272, MAT.TEINTE, B, ['astre', 'chouette', 'gorgone'])
  lance(m, 1.66)
  return m
}
/** l'hoplite au casque relevé, en spolas de cuir */
function veteran2(): Maillage {
  const m = arme({ barbe: 'courte', coiffure: 'court', poil: '#2c1e16', peau: '#b98357' }, G.TRAME.CUIR, hex('#54341f'), hex('#a88a60'))
  A.relever(m, () => {
    G.casque(m, { crin: null, corinthien: true })
    A.cimier(m, ['bas', 'travers'])
  })
  fourreau(m, false, 0.018)
  baudrier(m, SOMBRE, 0.026)
  A.rondache(m, 0.272, MAT.TEINTE, B, ['taureau', 'chouette', 'tourbillon'])
  lance(m, 1.66)
  return m
}
function archer(): Maillage {
  const m = nu({ barbe: 'aucune', coiffure: 'long' })
  phrygien(m, MAT.TEINTE, B)
  arc(m)
  return m
}
/** l'archer crétois : le pétase, et un corselet de peau */
function archer2(): Maillage {
  const m = sansJambieres(arme({ barbe: 'courte', coiffure: 'court', poil: '#1e1712', peau: '#a06c44' }, G.TRAME.CUIR, hex('#5d4029'), hex('#8a6a46')))
  A.petase(m, hex('#86683f'))
  arc(m, 0.022)
  return m
}
function fronde(m: Maillage): void {
  baudrier(m)
  m.sphere(-0.15, 0.68, 0.02, 0.06, MAT.UNI, CUIR, G.nb(5, 9, 9, 9), 0.07)
  m.os = OS_G.FRONDE
  const [x, y, z] = MD
  for (const s of [-1, 1]) m.poutre([x, y, z], [x + s * 0.012, y - 0.34, z], 0.005, MAT.UNI, C.creme, 4)
  m.sphere(x, y - 0.36, z, 0.03, MAT.UNI, C.pierreSombre, G.nb(4, 7, 7, 7))
  m.os = 0
}
function frondeur(): Maillage {
  const m = nu({ coiffure: 'boucles', parure: 'bandeau', barbe: 'aucune' })
  fronde(m)
  return m
}
/** le berger : un bonnet de feutre, et une peau de chèvre roulée au bras gauche en guise de bouclier */
function frondeur2(): Maillage {
  const m = nu({ coiffure: 'court', barbe: 'longue', poil: '#3b281b', peau: '#a87548' })
  A.pilos(m, MAT.UNI, hex('#8a6f4c'))
  const chevre = hex('#b5a383')
  const poil = (u: number, w: number) => assombrir(chevre, 0.62 + 0.4 * Math.abs(Math.sin(u * 23 + w * 9)))
  m.os = OS.HUMERUS_G
  G.tube(m, [[-0.176, 0.7, 0.003], [-0.187, 0.655, 0.022], [-0.199, 0.6, 0.046]], (u) => 0.047 - 0.008 * u, G.nb(6, 9, 12, 18), G.nb(3, 5, 7, 10), MAT.CHAUME, poil)
  m.os = OS_G.BRAS_G
  G.nappe(m, G.nb(4, 8, 10, 16), G.nb(3, 6, 8, 12), (u, w) => {
    const q = u * 2 - 1
    return [-0.222 - 0.02 * Math.sin(w * 2.4) - 0.006 * Math.sin(u * 14), 0.64 - 0.27 * w * (1 - 0.35 * Math.abs(Math.sin(u * 6 + 0.6)) * w), 0.026 + q * mix(0.05, 0.085, Math.min(1, w * 2)) - 0.02 * w]
  }, { mat: MAT.CHAUME, uv: [0.3, 0.4], t: poil })
  fronde(m)
  return m
}
/** le guerrier au casque de défenses, derrière son bouclier en huit */
function acheen(): Maillage {
  const m = arme({ barbe: 'longue', poil: '#241812', peau: '#a87548' }, G.TRAME.CUIR, hex('#46301f'), hex('#5a3a26'))
  A.casqueAcheen(m)
  A.huit(m, 1, MAT.TEINTE, B)
  lance(m, 1.7)
  return m
}
/** l'Achéen chevelu : sans cuirasse, une large ceinture de bronze, et une tour de cuir pour se cacher tout entier */
function acheen2(): Maillage {
  const m = nu({ barbe: 'courte', coiffure: 'long', poil: '#5a3620', peau: '#b98357' })
  A.pilos(m, MAT.BRONZE, hex('#9c6b34'))
  m.os = OS.TETE
  G.tube(m, [[0, 1.258, -0.02], [0, 1.292, -0.048], [0, 1.272, -0.106], [0, 1.17, -0.148], [0, 1.03, -0.156]], (u) => 0.009 + 0.02 * Math.sin(Math.min(1, u * 1.2) * Math.PI) ** 0.7, G.nb(4, 6, 8, 10), G.nb(6, 10, 14, 20), MAT.TEINTE, (u, w) => assombrir(B, 0.6 + 0.5 * Math.abs(Math.sin(u * 14 + w * 5))))
  m.os = OS.TRONC
  G.nappe(m, G.nb(12, 22, 30, 48), 4, (u, w) => {
    const a = u * Math.PI * 2
    const e = 0.004 * Math.sin(w * Math.PI) + (w < 0.1 || w > 0.9 ? 0.004 : 0)
    return [Math.sin(a) * (0.148 + e), 0.685 + w * 0.088, Math.cos(a) * ((Math.cos(a) > 0 ? 0.113 : 0.106) + e)]
  }, { mat: MAT.BRONZE, boucle: true, t: (u, w) => assombrir(C.bronze, w < 0.1 || w > 0.9 ? 1.3 : 1.12 + 0.12 * Math.sin(u * 140)) })
  fourreau(m, false, 0.012)
  baudrier(m, CUIR, 0.006)
  A.pavois(m, MAT.TEINTE, B)
  lance(m, 1.7)
  return m
}
function mercenaire(): Maillage {
  const m = cuirasse({ carrure: 'forte', barbe: 'longue', poil: '#241812' })
  G.casque(m, { t: hex('#8f6334'), crin: null, corinthien: true })
  A.cimier(m, ['haut', 'travers'])
  draper(m, { mat: MAT.TEINTE, t: assombrir(B, 0.55), long: 0.34, galon: null })
  fourreau(m, true, 0.026)
  A.rondache(m, 0.285, MAT.TEINTE, B, ['lambda', 'triskele', 'gorgone'])
  lame(m)
  return m
}
/** celui qui a fait toutes les guerres : cuir noir clouté, barbe au vent, pas de manteau */
function mercenaire2(): Maillage {
  const m = arme({ carrure: 'forte', barbe: 'longue', poil: '#1b1512', peau: '#9a6a44' }, G.TRAME.CUIR, hex('#33261d'), hex('#7a2a1e'))
  G.casque(m, { t: hex('#8a6a3c'), crin: null, ferme: false })
  A.cimier(m, ['bas', 'travers'])
  // les clous de bronze du corselet
  m.os = OS.TRONC
  if (G.nb(0, 1, 1, 1)) for (const y of [0.78, 0.835, 0.89]) for (const x of [-0.09, -0.045, 0, 0.045, 0.09]) m.clou(x, y, (0.126 + (y - 0.78) * 0.09) * Math.sqrt(1 - (x / 0.165) ** 2), 0.0075, MAT.BRONZE, C.bronze)
  fourreau(m, true, 0.026)
  baudrier(m, SOMBRE, 0.042)
  A.rondache(m, 0.285, MAT.TEINTE, B, ['lambda', 'triskele', 'serpent'])
  lame(m)
  return m
}
/** ce que porte un peltaste : le croissant, deux javelots de rechange derrière, un au poing */
function javelots(m: Maillage): void {
  baudrier(m)
  A.pelte(m)
  m.os = OS_G.BOUCLIER
  for (const s of [-0.03, 0.03]) {
    m.poutre([BOUC[0] + 0.04, 0.14, BOUC[2] + s], [BOUC[0] + 0.04, 1.2, BOUC[2] + s * 1.6], 0.009, MAT.BOIS, C.boisClair, 5)
    m.poutre([BOUC[0] + 0.04, 1.2, BOUC[2] + s * 1.6], [BOUC[0] + 0.04, 1.33, BOUC[2] + s * 1.7], 0.02, MAT.BRONZE, C.pierreClaire, 5, 0.002)
  }
  lance(m, 1.22)
}
/** le peltaste : ni casque ni cuirasse, un bonnet de renard dont la queue pend */
function peltaste(): Maillage {
  const m = nu({ coiffure: 'court', barbe: 'courte', peau: '#a87548' })
  const renard = hex('#8a5230')
  m.os = OS.TETE
  G.nappe(m, G.nb(9, 16, 20, 30), G.nb(4, 6, 8, 12), (u, w) => {
    const a = u * Math.PI * 2
    const r = Math.cos(w * 1.45) ** 0.7
    return [Math.sin(a) * 0.084 * r, 1.142 - 0.034 * (1 - w) * (0.5 - 0.5 * Math.cos(a)) + w * 0.108, -0.012 + Math.cos(a) * 0.094 * r - w * w * 0.05]
  }, { mat: MAT.CHAUME, boucle: true, uv: [0.4, 0.2], t: (u, w) => assombrir(renard, w < 0.18 ? 0.6 : 0.85 + 0.3 * Math.sin(u * 31 + w * 9)) })
  // le poil blanc du ventre, roulé en bourrelet
  G.tube(m, Array.from({ length: 13 }, (_, i): V3 => { const a = (i / 12) * Math.PI * 2; return [Math.sin(a) * 0.084, 1.14 - 0.034 * (0.5 - 0.5 * Math.cos(a)), -0.012 + Math.cos(a) * 0.095] }), (u) => 0.0135 + 0.002 * Math.sin(u * 70), G.nb(4, 6, 7, 9), G.nb(10, 20, 24, 36), MAT.CHAUME, (u) => assombrir(hex('#cbb390'), 0.8 + 0.2 * Math.sin(u * 90)))
  G.tube(m, [[0, 1.15, -0.1], [0.012, 1.08, -0.13], [0.02, 0.99, -0.135], [0.012, 0.9, -0.125]], (u) => 0.014 + 0.022 * Math.sin(u * 2.6), G.nb(4, 6, 8, 10), G.nb(3, 6, 8, 12), MAT.CHAUME, (_, w) => (w > 0.84 ? C.creme : assombrir(renard, 0.9 + 0.2 * Math.sin(w * 40))))
  m.os = 0
  javelots(m)
  return m
}
/** le Thrace : long manteau de laine rayée, bottes de faon */
function peltaste2(): Maillage {
  const m = nu({ coiffure: 'long', barbe: 'longue', poil: '#8a4a26', peau: '#c99a70' })
  phrygien(m, MAT.UNI, hex('#7a5636'))
  G.chlamyde(m, { t: hex('#b9a27c'), long: 0.27, galon: hex('#6b2a1e') }, 1.04)
  for (const s of [-1, 1]) {
    m.os = s > 0 ? OS.CUISSE_D : OS.CUISSE_G
    G.nappe(m, G.nb(6, 10, 14, 20), G.nb(3, 5, 6, 10), (u, w) => {
      const a = u * Math.PI * 2
      const y = 0.075 + 0.2 * w
      const r = 0.031 + 0.0165 * lisse(0.09, 0.2, y) + (w > 0.75 ? 0.007 : 0)
      return [s * (0.0695 + 0.003 * w) + Math.sin(a) * r * 0.94, y - (w < 0.99 && w > 0.75 ? 0.02 * Math.abs(Math.sin(a * 3)) : 0), -0.005 + Math.cos(a) * r - 0.004 * w]
    }, { mat: MAT.UNI, boucle: true, t: (u, w) => assombrir(hex('#8a6240'), w > 0.75 ? 1.2 : 0.85 + 0.12 * Math.sin(u * 40 + w * 30)) })
  }
  m.os = 0
  javelots(m)
  return m
}
/** la torche au poing : un bâton, une filasse poissée ; la flamme, elle, vient des étincelles */
function torche(vole: boolean): Maillage {
  const m = new Maillage(9)
  m.os = vole ? OS_G.VOL : OS_G.BRAS_D
  const [x, y, z] = MD
  const p = (l: number): V3 => (vole ? [0, 0, l - 0.3] : [x, y - l * 0.45, z + l * 0.89])
  m.poutre(p(-0.1), p(0.34), 0.017, MAT.BOIS, C.boisSombre, 6)
  m.poutre(p(0.3), p(0.46), 0.045, MAT.UNI, hex('#3a2415'), 7, 0.036)
  m.sphere(...p(0.42), 0.058, MAT.UNI, hex('#ff9a3c'), 7)
  m.os = 0
  return m
}
/**
 * Les flèches qui restent plantées : trois dans le bouclier, quatre dans le corps. Le modèle se dessine à la place
 * exacte de l'homme, avec ses gestes ; chacune ne paraît que si son bit est mis dans la teinte, comme un emblème (voir `absente` dans animation.ts).
 */
export const PLANTEES = { bouclier: 3, corps: 4 } as const
function hampes(): Maillage {
  const m = new Maillage(19)
  const [bx, by, bz] = BOUC
  const planter = (i: number, os: number, [x, y, z]: V3, [dx, dy, dz]: V3) => {
    m.os = os
    m.marque = i
    {
      const n = Math.hypot(dx, dy, dz)
      const q = (l: number, e = 0): V3 => [x + (dx / n) * l + (e * dz) / n, y + (dy / n) * l + Math.abs(e) * 0.6, z + (dz / n) * l - (e * dx) / n]
      m.poutre(q(-0.02), q(0.5), 0.0085, MAT.BOIS, C.boisClair, 4)
      for (const e of [-0.034, 0.034]) m.quad(q(0.36), q(0.5), q(0.49, e), q(0.4, e), MAT.UNI, C.creme)
      m.poutre(q(0.34), q(0.5), 0.013, MAT.UNI, C.creme, 4, 0.006)
    }
  }
  planter(0, OS_G.FICHE_B, [bx - 0.05, by + 0.1, bz + 0.05], [-1, 0.34, 0.12])
  planter(1, OS_G.FICHE_B, [bx - 0.06, by - 0.07, bz - 0.06], [-1, 0.22, -0.2])
  planter(2, OS_G.FICHE_B, [bx - 0.05, by + 0.03, bz - 0.11], [-1, 0.42, -0.05])
  planter(3, OS_G.FICHE_C, [0.05, 0.86, 0.1], [0.15, 0.3, 1])
  planter(4, OS_G.FICHE_C, [-0.12, 0.88, 0.02], [-1, 0.32, 0.3])
  planter(5, OS_G.FICHE_C, [0.12, 0.8, 0.02], [1, 0.3, 0.25])
  planter(6, OS_G.FICHE_C, [-0.03, 0.87, -0.1], [-0.1, 0.35, -1])
  m.os = m.marque = 0
  return m
}
function pillard(): Maillage {
  const m = nu({ coiffure: 'long', barbe: 'courte', poil: '#2a1c14', peau: '#a06c44' })
  // une peau de bête en travers des épaules, pattes nouées sur la poitrine
  m.os = OS.TRONC
  G.nappe(m, 26, 7, (u, w) => {
    const a = u * Math.PI * 2
    const bas = 0.79 - 0.045 * Math.abs(Math.sin(a * 3.5)) - (Math.cos(a) < 0 ? 0.07 : 0)
    const y = bas + (0.972 - bas) * w
    const e = 0.03 * Math.sin(Math.min(1, w * 1.2) * Math.PI * 0.55) + 0.005 * Math.sin(a * 9)
    const k = 1 - 0.55 * Math.max(0, w - 0.62) / 0.38
    return [Math.sin(a) * (0.136 + e) * k, y, Math.cos(a) * (0.093 + e) * k - 0.004]
  }, { mat: MAT.CHAUME, boucle: true, uv: [0.9, 0.3], t: (u, w) => assombrir(hex('#6d4d30'), (w < 0.12 ? 0.55 : 0.8) + 0.3 * Math.abs(Math.sin(u * 31 + w * 4))) })
  for (const s of [-1, 1]) G.tube(m, [[s * 0.075, 0.95, 0.075], [s * 0.03, 0.89, 0.125], [-s * 0.02, 0.84, 0.128]], (u) => 0.02 - 0.01 * u, 6, 5, MAT.CHAUME, hex('#5b3f28'))
  m.os = 0
  baudrier(m)
  A.targe(m)
  lame(m, true)
  return m
}
/** le pillard de la montagne, sous une dépouille de loup */
function pillard2(): Maillage {
  const m = nu({ coiffure: 'rase', barbe: 'longue', carrure: 'forte', poil: '#1e1712', peau: '#a87548' })
  A.loup(m)
  baudrier(m)
  A.targe(m)
  lame(m, true)
  return m
}
/** les héros : la cape porte leur couleur, le bouclier celle de leur camp */
function heros(): Maillage {
  const m = cuirasse({ carrure: 'forte', coiffure: 'long', barbe: 'courte' })
  // un rien plus grand, pour ses cheveux longs
  A.relever(m, () => G.casque(m, { t: hex('#c99a4e'), crin: { mat: MAT.UNI, t: ROUGE, haut: 0.1 }, ferme: false }), 0, 1.05)
  draper(m, { mat: MAT.TEINTE, t: B, galon: null })
  fourreau(m, false, 0.026)
  bouclierHeros(m)
  lance(m, 1.72)
  return m
}
const bouclierHeros = (m: Maillage) => A.rondache(m, 0.285, MAT.UNI, AZUR, ['gorgone'], true)
function champion(): Maillage {
  const m = cuirasse({ carrure: 'forte', barbe: 'longue' })
  A.casqueAcheen(m, true)
  draper(m, { mat: MAT.TEINTE, t: B, galon: null })
  fourreau(m, false, 0.026)
  bouclierChampion(m)
  lance(m, 1.8)
  return m
}
const bouclierChampion = (m: Maillage) => A.huit(m, 1.14, MAT.UNI, ROUGE, true)

/** une roue pleine de trois planches, cerclée ; `z` est l'essieu, relu par le shader */
const RAYON = 0.34
const essieu = (z: number) => (z + 4) / 6
function roue(m: Maillage, x: number, z: number, rais: boolean): void {
  m.os = OS_G.ROUE
  marquer(m, essieu(z), () => {
    const e = 0.035
    const n = 18
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2]
      m.poutre([x, RAYON + Math.sin(a) * (RAYON - 0.035), z + Math.cos(a) * (RAYON - 0.035)], [x, RAYON + Math.sin(b) * (RAYON - 0.035), z + Math.cos(b) * (RAYON - 0.035)], 0.035, MAT.BOIS, C.boisSombre, 6)
    }
    if (rais) for (let i = 0; i < 4; i++) m.poutre([x, RAYON, z], [x, RAYON + Math.sin(i * 1.571) * 0.3, z + Math.cos(i * 1.571) * 0.3], 0.018, MAT.BOIS, C.boisClair, 5)
    else {
      m.poutre([x - e, RAYON, z], [x + e, RAYON, z], RAYON - 0.03, MAT.BOIS, C.bois, 18)
      // deux traverses clouées tiennent les planches ensemble
      for (const s of [-1, 1]) for (const k of [-1, 1]) m.poutre([x + k * (e + 0.012), RAYON - 0.24, z + s * 0.12], [x + k * (e + 0.012), RAYON + 0.24, z + s * 0.12], 0.02, MAT.BOIS, C.boisSombre, 4)
    }
    m.poutre([x - 0.075, RAYON, z], [x + 0.075, RAYON, z], 0.055, MAT.BRONZE, SOMBRE, 8)
  })
  m.os = 0
}

/** bélier couvert ; l'origine est au pied du mur, devant l'affût, qui traîne derrière */
export function belier(): Maillage {
  const m = new Maillage(6)
  const L = 0.58
  for (const s of [-1, 1]) {
    m.poutre([s * L, RAYON, 0.15], [s * L, RAYON, -3.05], 0.06, MAT.BOIS, C.bois, 6)
    for (const z of [0, -1.45, -2.9]) {
      m.poutre([s * L, RAYON, z], [s * L, 1.42, z], 0.05, MAT.BOIS, C.bois, 6)
      m.poutre([s * L, 1.42, z], [0, 1.86, z], 0.042, MAT.BOIS, C.boisSombre, 6)
    }
    m.poutre([s * L, 1.42, 0.15], [s * L, 1.42, -3.05], 0.05, MAT.BOIS, C.bois, 6)
    for (const z of [-0.35, -2.55]) roue(m, s * 0.7, z, false)
  }
  for (const z of [-0.35, -2.55]) m.poutre([-0.78, RAYON, z], [0.78, RAYON, z], 0.035, MAT.BOIS, C.boisSombre, 6)
  // les barres où l'on pousse, une par rang de servants
  for (const z of [-0.42, -1.17, -1.92]) for (const s of [-1, 1]) m.poutre([s * 0.17, 0.74, z], [s * L, 0.74, z], 0.024, MAT.BOIS, C.boisClair, 5)
  m.poutre([0, 1.86, 0.2], [0, 1.86, -3.1], 0.05, MAT.BOIS, C.boisSombre, 6)
  // le toit : des peaux fraîches qui se chevauchent, contre le feu
  for (const s of [-1, 1])
    for (let j = 0; j < 3; j++) {
      // du bord vers le faîte, chaque rang couvre le haut du précédent
      const [x0, y0] = [[0.85, 1.27], [0.6, 1.5], [0.32, 1.74]][j]
      const [x1, y1] = [[0.5, 1.6], [0.24, 1.83], [0, 1.96]][j]
      for (let z = 0.3 + m.rnd() * 0.12; z > -3.1; ) {
        const long = Math.min(0.5 + m.rnd() * 0.4, z + 3.32)
        const n = 0.86 + m.rnd() * 0.26
        const t = hex(['#4a3b30', '#44382e', '#51443a'][Math.floor(m.rnd() * 3)]).map((v) => v * n) as unknown as Teinte
        const dessous = t.map((v) => v * 0.55) as unknown as Teinte
        // une peau n'a pas de bord droit : le bas pend plus ou moins selon la patte
        const bas = Array.from({ length: 5 }, (_, i) => (i % 2 ? 0.05 : 0) + m.rnd() * 0.05)
        const pt = (i: number, h: number, d: number): V3 => {
          const w = z + 0.04 - ((long + 0.08) * i) / 4
          const u = h - (h < 0.5 ? bas[i] * 1.6 : 0)
          const creux = Math.sin((i / 4) * Math.PI) * 0.018 * (1 - h)
          return [s * (x0 + (x1 - x0) * u) * d, y0 + (y1 - y0) * u - creux + 0.035 * j + (i < 2 ? 0.012 : 0) - (1 - d) * 1.4, w]
        }
        for (let i = 0; i < 4; i++) {
          // la normale suit l'ordre des coins : on le retourne d'un pan à l'autre
          const [g, d] = s > 0 ? [i, i + 1] : [i + 1, i]
          m.quad(pt(g, 0, 1), pt(d, 0, 1), pt(d, 1, 1), pt(g, 1, 1), MAT.UNI, t)
          m.quad(pt(d, 0, 0.98), pt(g, 0, 0.98), pt(g, 1, 0.98), pt(d, 1, 0.98), MAT.UNI, dessous)
        }
        z -= long
      }
    }
  m.os = OS_G.TETE
  for (const z of [-0.45, -2.3])
    for (const s of [-1, 1]) {
      const de = m.n
      m.poutre([s * 0.05, 1.8, z], [s * 0.13, 0.84, z], 0.016, MAT.UNI, C.stucOcre, 5)
      // la corde pend du faîte : seul son bas accompagne la poutre
      const f = new Float32Array(m.tampon().buffer)
      for (let i = de; i < m.n; i++) m.tampon()[i * PAS + 19] = f[i * 8 + 1] < 1.3 ? 255 : 0
    }
  marquer(m, 1, () => {
    m.poutre([0, 0.84, -3.0], [0, 0.84, 0.45], 0.115, MAT.BOIS, C.boisClair, 12, 0.13)
    for (const z of [-2.3, -0.45, 0.2]) m.poutre([0, 0.84, z - 0.05], [0, 0.84, z + 0.05], 0.14, MAT.UNI, C.stucOcre, 12)
    // la tête de bélier : col, front, mufle, et les cornes enroulées
    const F: Teinte = hex('#6f5233')
    m.poutre([0, 0.84, 0.4], [0, 0.85, 0.6], 0.145, MAT.BRONZE, F, 12, 0.15)
    m.poutre([0, 0.85, 0.6], [0, 0.82, 0.76], 0.15, MAT.BRONZE, F, 12, 0.115)
    m.poutre([0, 0.82, 0.76], [0, 0.79, 0.86], 0.115, MAT.BRONZE, F, 12, 0.085)
    for (const s of [-1, 1]) {
      let q: V3 = [s * 0.1, 0.95, 0.58]
      for (let i = 1; i <= 11; i++) {
        const a = 1.9 - i * 0.48
        const r = 0.125 - i * 0.006
        const p: V3 = [s * (0.12 + i * 0.008), 0.85 + Math.sin(a) * r, 0.56 - Math.cos(a) * r]
        m.poutre(q, p, 0.036 - i * 0.0021, MAT.BRONZE, SOMBRE, 7, 0.034 - i * 0.0021)
        q = p
      }
      m.sphere(s * 0.1, 0.88, 0.72, 0.016, MAT.UNI, NOIR, 6)
    }
  })
  m.os = 0
  return m
}

/** char léger ; l'origine est au poitrail des chevaux, la caisse suit à 1,5 */
export const CAISSE = -1.55
function char(): Maillage {
  const m = new Maillage(12)
  for (const [s, robe] of [[-1, hex('#6a4229')], [1, hex('#8c6a4a')]] as [number, Teinte][]) {
    const x = s * 0.27
    m.os = 0
    m.poutre([x, 0.78, -0.72], [x, 0.76, 0.02], 0.155, MAT.UNI, robe, 12, 0.15)
    m.sphere(x, 0.78, -0.72, 0.165, MAT.UNI, robe, 11)
    m.sphere(x, 0.77, 0.02, 0.155, MAT.UNI, robe, 11)
    m.poutre([x, 0.82, 0.05], [x, 1.16, 0.26], 0.105, MAT.UNI, robe, 10, 0.065)
    m.poutre([x, 1.2, 0.24], [x, 1.03, 0.5], 0.072, MAT.UNI, robe, 9, 0.042)
    for (const e of [-1, 1]) m.poutre([x + e * 0.035, 1.23, 0.22], [x + e * 0.042, 1.31, 0.22], 0.018, MAT.UNI, robe, 5, 0.004)
    for (let i = 0; i < 6; i++) m.boite(x, 0.92 + i * 0.055, -0.03 + i * 0.036, 0.025, 0.1, 0.06, MAT.UNI, NOIR)
    m.poutre([x, 0.86, -0.86], [x, 0.42, -0.98], 0.035, MAT.UNI, NOIR, 6, 0.015)
    m.tour(x, 0.62, -0.05, [[0.162, 0], [0.162, 0.05]], 12, MAT.TEINTE, B)
    for (const [z, o] of [[0.02, OS_G.JAMBE_G], [-0.7, OS_G.JAMBE_D]] as const)
      for (const e of [-1, 1]) {
        m.os = e * s > 0 ? o : o === OS_G.JAMBE_G ? OS_G.JAMBE_D : OS_G.JAMBE_G
        m.poutre([x + e * 0.075, 0.68, z], [x + e * 0.075, 0.34, z], 0.058, MAT.UNI, robe, 7, 0.03)
        m.poutre([x + e * 0.075, 0.34, z], [x + e * 0.075, 0.05, z], 0.029, MAT.UNI, robe, 6, 0.024)
        m.poutre([x + e * 0.075, 0.06, z], [x + e * 0.075, 0, z + 0.01], 0.034, MAT.UNI, NOIR, 6, 0.042)
      }
  }
  m.os = 0
  m.poutre([-0.4, 0.95, 0], [0.4, 0.95, 0], 0.028, MAT.BOIS, C.boisClair, 6)
  m.poutre([0, 0.95, 0], [0, 0.4, CAISSE + 0.35], 0.03, MAT.BOIS, C.bois, 6)
  m.boite(0, 0.38, CAISSE, 0.74, 0.05, 0.62, MAT.BOIS, C.boisClair, true)
  for (let i = 0; i <= 10; i++) {
    const a = -1.75 + i * 0.35
    const b = a + 0.35
    const p = (u: number, y: number): V3 => [Math.sin(u) * 0.37, y, CAISSE + Math.cos(u) * 0.31]
    if (i === 10) break
    m.quad(p(a, 0.42), p(b, 0.42), p(b, 0.84), p(a, 0.84), MAT.TEINTE, B)
    m.quad(p(b, 0.42), p(a, 0.42), p(a, 0.84), p(b, 0.84), MAT.UNI, CUIR)
    m.poutre(p(a, 0.85), p(b, 0.85), 0.022, MAT.BOIS, C.boisSombre, 5)
  }
  m.poutre([-0.55, RAYON, CAISSE], [0.55, RAYON, CAISSE], 0.03, MAT.BOIS, C.boisSombre, 6)
  for (const s of [-1, 1]) roue(m, s * 0.5, CAISSE, true)
  return m
}

/** le haut de l'échelle s'appuie au mur ; on l'enfonce dans le sol selon la hauteur voulue */
export const ECHELLE = { haut: 6.4, pente: 0.085 }
function echelle(): Maillage {
  const m = new Maillage(7)
  const { haut: h, pente } = ECHELLE
  for (const s of [-1, 1]) m.poutre([s * 0.21, 0, 0], [s * 0.19, h, h * pente], 0.032, MAT.BOIS, C.bois, 6, 0.026)
  for (let y = 0.2; y < h; y += 0.27) m.poutre([-0.23, y, y * pente], [0.23, y, y * pente], 0.02, MAT.BOIS, C.boisClair, 5)
  return m
}
/** fagots jetés dans la douve, liés en radeau ; le dessus est à zéro */
function fascine(): Maillage {
  const m = new Maillage(14)
  for (let i = 0; i < 9; i++) m.poutre([-0.52 + i * 0.13, -0.075 + m.rnd() * 0.02, -0.85 - m.rnd() * 0.1], [-0.52 + i * 0.13, -0.075 + m.rnd() * 0.02, 0.85 + m.rnd() * 0.1], 0.07, MAT.BOIS, i % 2 ? C.bois : C.boisSombre, 7)
  for (const z of [-0.55, 0.55]) m.poutre([-0.6, -0.02, z], [0.6, -0.02, z], 0.03, MAT.UNI, C.stucOcre, 5)
  return m
}
function etendard(acheen: boolean): Maillage {
  const m = new Maillage(15)
  const z = -0.18
  m.poutre([0, 0.45, z], [0, 2.32, z], 0.015, MAT.BOIS, C.boisSombre, 6)
  m.poutre([0, 2.32, z], [0, 2.44, z], 0.03, MAT.BRONZE, C.bronze, 6, 0.003)
  const [champ, signe] = acheen ? [ROUGE, DEFENSES] : [AZUR, C.or]
  const N = 6
  const [l, h] = [0.62, 0.42]
  const p = (i: number, v: number): V3 => [0, 2.26 - h * v - (acheen ? 0 : (i / N) * 0.05 * (1 - 2 * v)), z - (i / N) * l]
  const pan = (u0: number, u1: number, v0: number, v1: number, t: Teinte, x: number) => {
    const q = (u: number, v: number): V3 => { const a = p(u * N, v); return [x, a[1], a[2]] }
    const e = (u: number) => Math.round(u * 255)
    m.panneau([q(u0, v1), q(u1, v1), q(u1, v0), q(u0, v0)], [[0, 0], [0.2, 0], [0.2, 0.2], [0, 0.2]], [1, 0, 0], MAT.TISSU, t, [e(u0), e(u1), e(u1), e(u0)])
  }
  for (let i = 0; i < N; i++) {
    const [a, b] = [i / N, (i + 1) / N]
    // la flamme achéenne se fend en deux langues ; la troyenne est carrée, rayée d'or
    if (acheen && i >= 4) for (const s of [0, 1]) pan(a, b, s ? 0.5 + (i - 3) * 0.12 : 0, s ? 1 : 0.5 - (i - 3) * 0.12, champ, 0)
    else pan(a, b, 0, 1, champ, 0)
    for (const x of [-0.006, 0.006]) {
      if (!acheen) { pan(a, b, 0.06, 0.16, signe, x); pan(a, b, 0.84, 0.94, signe, x) }
    }
  }
  // l'emblème : un soleil à rais pour Troie, deux défenses en croissant pour l'Achéen
  const point = (u: number, v: number, x: number): [V3, number] => { const a = p(u * N, v); return [[x, a[1], a[2]], Math.round(u * 255)] }
  const facette = (q: [number, number][], t: Teinte) => {
    for (const x of [-0.008, 0.008]) {
      const s = q.map(([u, v]) => point(u, v, x))
      m.panneau([s[0][0], s[1][0], s[2][0], s[3][0]], [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]], [1, 0, 0], MAT.TISSU, t, [s[0][1], s[1][1], s[2][1], s[3][1]])
    }
  }
  const rond = (cu: number, cv: number, r: number, a: number): [number, number] => [cu + Math.cos(a) * r * (h / l), cv + Math.sin(a) * r]
  if (acheen)
    for (const s of [-1, 1])
      for (let i = 0; i < 8; i++) {
        const [a, b] = [i / 8, (i + 1) / 8].map((v) => Math.PI / 2 + s * (0.25 + v * 1.9))
        const e = (v: number) => 0.1 * (1 - v) + 0.008
        facette([rond(0.33, 0.45, 0.32, a), rond(0.33, 0.45, 0.32, b), rond(0.33, 0.45, 0.32 - e((i + 1) / 8), b), rond(0.33, 0.45, 0.32 - e(i / 8), a)], signe)
      }
  else
    for (let i = 0; i < 12; i++) {
      const [a, b] = [(i / 12) * Math.PI * 2, ((i + 1) / 12) * Math.PI * 2]
      facette([[0.48, 0.5], rond(0.48, 0.5, 0.13, a), rond(0.48, 0.5, 0.13, b), [0.48, 0.5]], C.or)
      facette([rond(0.48, 0.5, 0.16, a + 0.08), rond(0.48, 0.5, 0.16, b - 0.08), rond(0.48, 0.5, 0.28, (a + b) / 2), rond(0.48, 0.5, 0.28, (a + b) / 2)], C.creme)
    }
  return m
}
export function fleche(): Maillage {
  const m = new Maillage(4)
  m.os = OS_G.VOL
  trait(m, -0.62, 0, 1.5)
  // la traînée : deux rubans clairs qui s'effilent. La case de la phase dit leur longueur ; fichée, la flèche n'en a plus.
  for (const [a, b] of [[1, 0], [0, 1]]) {
    const e = 0.0085
    const c: Teinte = [226, 208, 170]
    m.panneau([[-a * e, -b * e, -0.58], [a * e, b * e, -0.58], [a * 0.002, b * 0.002, -0.58], [-a * 0.002, -b * 0.002, -0.58]], [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]], [0, 1, 0], MAT.UNI, c, [0, 0, 255, 255])
  }
  return m
}
/** le mannequin d'exercice : un pieu, un torse de paille ficelé, un vieux bouclier */
function mannequin(): Maillage {
  const m = new Maillage(17)
  m.poutre([0, -0.1, 0], [0, 1.16, 0], 0.05, MAT.BOIS, C.boisSombre, 8, 0.042)
  m.poutre([-0.3, 0.9, 0], [0.3, 0.9, 0], 0.03, MAT.BOIS, C.bois, 6)
  m.galbe(0, 0, 0, [[0.09, 0.5], [0.15, 0.58], [0.165, 0.78], [0.15, 0.94], [0.06, 1.01]], 14, MAT.CHAUME, C.chaume, 0.8)
  for (const y of [0.62, 0.8]) m.tour(0, y, 0, [[0.172, 0], [0.178, 0.015], [0.172, 0.03]], 14, MAT.UNI, CUIR, false, 0.8)
  m.sphere(0, 1.12, 0, 0.09, MAT.CHAUME, C.chaume, 10, 0.1)
  m.poutre([-0.17, 0.76, 0.13], [-0.17, 0.76, 0.165], 0.17, MAT.BOIS, C.boisClair, 16, 0.15)
  for (const s of [-1, 1]) m.poutre([s * 0.32, 0, 0], [0, 0.34, 0], 0.028, MAT.BOIS, C.bois, 6)
  return m
}
function gravat(): Maillage {
  const m = new Maillage(16)
  caillou(m, 0, 0, 0, 0.5, MAT.TEINTE, [200, 200, 200], 3)
  return m
}

/** l'arme et le bouclier qu'un homme lâche en tombant : couchés pour l'une, dressé pour l'autre, l'os les fait basculer */
function tombe(f: (m: Maillage) => void, de: V3, couche: boolean, finesse: G.Finesse = 1): () => Maillage {
  return () => {
    const m = new Maillage(18)
    G.avecFinesse(finesse, () => f(m))
    const b = m.tampon()
    const v = new Float32Array(b.buffer, b.byteOffset, m.n * 8)
    const n = new Int8Array(b.buffer, b.byteOffset)
    for (let i = 0; i < m.n; i++) {
      const [x, y, z] = [v[i * 8] - de[0], v[i * 8 + 1] - de[1], v[i * 8 + 2] - de[2]]
      const o = i * PAS + 12
      const [a, c, d] = [n[o], n[o + 1], n[o + 2]]
      // la hampe court vers l'avant ; le bouclier regardait à gauche, il regarde devant
      v.set(couche ? [x, -z, y] : [z, y, -x], i * 8)
      n.set(couche ? [a, -d, c] : [d, c, -a], o)
      // un emblème reste au choix de la teinte : c'est ainsi que l'on reconnaît le bouclier du mort
      b[i * PAS + 29] = b[i * PAS + 29] === OS_G.FICHE_B ? OS_G.LACHE : OS_G.VOL
    }
    return m
  }
}
/** ce que chaque allure laisse par terre : son arme, son bouclier */
export const DEPOUILLES: Record<string, [string, string]> = {
  soldat: ['lanceT', 'rondT'], soldat2: ['lanceT', 'rondT'], veteran: ['lanceT', 'rondT'], veteran2: ['lanceT', 'rondT'], heros: ['lanceT', 'rondH'],
  acheen: ['lanceT', 'huitT'], acheen2: ['lanceT', 'tourT'], champion: ['lanceT', 'huitH'], mercenaire: ['epeeT', 'rondT'], mercenaire2: ['epeeT', 'rondT'],
  pillard: ['hacheT', 'targeT'], pillard2: ['hacheT', 'targeT'], peltaste: ['lanceT', 'pelteT'], peltaste2: ['lanceT', 'pelteT'],
}
const TOMBES: [string, () => Maillage][] = [
  ['lanceT', tombe((m) => lance(m), [MD[0], 0.8, MD[2]], true)],
  ['epeeT', tombe((m) => lame(m), MD, false)],
  ['hacheT', tombe((m) => lame(m, true), MD, false)],
  // celui-ci porte les neuf emblèmes à la fois : il se taille plus gros
  ['rondT', tombe((m) => A.rondache(m, 0.27, MAT.TEINTE, B, Object.keys(A.BLASONS)), BOUC, false, 0)],
  ['rondH', tombe((m) => bouclierHeros(m), BOUC, false)],
  ['huitT', tombe((m) => A.huit(m, 1, MAT.TEINTE, B), BOUC, false)],
  ['huitH', tombe((m) => bouclierChampion(m), BOUC, false)],
  ['tourT', tombe((m) => A.pavois(m, MAT.TEINTE, B), BOUC, false)],
  ['pelteT', tombe((m) => A.pelte(m), BOUC, false)],
  ['targeT', tombe((m) => A.targe(m), BOUC, false)],
]

const TROUPES: [string, () => Maillage][] = Object.entries({
  soldat, soldat2, veteran, veteran2, archer, archer2, frondeur, frondeur2, peltaste, peltaste2,
  acheen, acheen2, mercenaire, mercenaire2, pillard, pillard2, heros, champion,
})
/** au-delà, on prend le modèle simple, dont le nom finit par un tilde */
const LOIN = 21
export const selonDistance = (k: string, oeil: V3 | null, x: number, y: number, z: number): string =>
  oeil && (oeil[0] - x) ** 2 + (oeil[1] - y) ** 2 + (oeil[2] - z) ** 2 > LOIN * LOIN ? `${k}~` : k

/** tout ce que la bataille fait paraître : nom de file, modèle, ombre portée */
export const MODELES: [string, () => Maillage, boolean][] = [
  ...TROUPES.map(([k, f]): [string, () => Maillage, boolean] => [k, troupe(f, k === 'heros' || k === 'champion' ? 2 : 1), true]),
  ...TROUPES.map(([k, f]): [string, () => Maillage, boolean] => [`${k}~`, troupe(f, 0), true]),
  ...TOMBES.map(([k, f]): [string, () => Maillage, boolean] => [k, f, true]),
  ['char', char, true],
  ['belier', belier, true],
  ['echelle', echelle, true],
  ['fascine', fascine, false],
  ['etendardA', () => etendard(true), true],
  ['etendardT', () => etendard(false), true],
  ['fleche', fleche, false],
  ['torche', () => torche(false), false],
  ['torcheV', () => torche(true), false],
  ['hampes', hampes, false],
  ['gravat', gravat, true],
  ['mannequin', mannequin, true],
]
