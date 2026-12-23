import { C, MAT, type Maillage, type Teinte } from '../maillage'
import { lisse, mix, type V3 } from '../maths'
import { courbe, nappe, TRAME, tube } from '../personnages'
import { meler, nuancer, P, type Atelier } from './commun'
import { ceramique, corbeille } from './mobilier'

/*
 * ═══════════════════════════ LES GENS DE MÉTIER ═══════════════════════════
 *
 * Le marché vend ; ceux-ci fabriquent, dehors, parce que la maison est sombre et
 * que la rue est à tout le monde. Quatre échoppes, posées sur la terre battue des
 * bords et jamais sur le pavé : on les voit de l'autre côté de la place, on les
 * contourne, elles n'enferment personne.
 *
 * Chacune tient dans un rectangle et regarde +Z. Le gros œuvre arrête le passant
 * et se voit de loin ; le menu part dans `Atelier.fin`.
 */

const { PI, abs, cos, floor, max, round, sin, sqrt } = Math
const TAU = PI * 2
/** guède, garance, gaude, pourpre du pauvre, laine écrue, vert de deux bains */
const TEINTURES: Teinte[] = [[70, 98, 130], [164, 70, 50], [208, 164, 78], [112, 68, 96], [226, 212, 182], [112, 126, 80]]

/** une laize qui sèche : elle pèse sur sa perche, se tord un peu, et le vent la gonfle par le bas */
function laize(m: Maillage, x: number, y: number, z: number, w: number, h: number, t: Teinte, g: number): void {
  const pli = (u: number, v: number) => sin(u * w * 15 + g + 0.7 * sin(u * 5 + g) + v * 0.6)
  nappe(m, 10, 7, (u, v) => {
    // le premier rang passe par-dessus la perche
    if (v === 0) return [x + (u - 0.5) * w, y - 0.03, z - 0.045]
    const q = (v - 1 / 7) / (6 / 7)
    return [x + (u - 0.5) * w * (1 - 0.07 * sin(q * PI)), y + 0.035 - h * q + 0.02 * q * sin(u * 7 + g), z + 0.03 + (0.008 + 0.05 * q) * pli(u, q)]
  }, { mat: MAT.TISSU, envers: true, uv: [w * 0.7, h * 0.6], trame: (_, v) => [round(105 * v * v)], t: (u, v) => nuancer(t, (0.84 + 0.2 * pli(u, v)) * (v > 0.95 ? 0.78 : 1) * (0.96 + 0.08 * lisse(0.4, 1, v))) })
}
/** la cuve de terre, son bain, et les coulures sur la lèvre */
function cuve(m: Maillage, x: number, z: number, k: number, bain: Teinte): void {
  m.galbe(x, 0, z, [[0.2 * k, 0], [0.33 * k, 0.12 * k], [0.39 * k, 0.34 * k], [0.355 * k, 0.5 * k], [0.4 * k, 0.55 * k], [0.4 * k, 0.61 * k], [0.34 * k, 0.61 * k], [0.33 * k, 0.5 * k]], 16, MAT.ENDUIT, nuancer(P.terre, 0.95), 1, 2)
  m.tour(x, 0.545 * k, z, [[0.345 * k, 0], [0, 0.002]], 20, MAT.BRONZE, bain)
  m.tour(x, 0.3 * k, z, [[0.388 * k, 0], [0.402 * k, 0.014], [0.39 * k, 0.03]], 20, MAT.UNI, nuancer(P.terre, 0.72))
}
/** le teinturier : trois cuves, et la rue entière sait de quelle couleur sera la semaine. 3 × 1,6 */
export function teinturier(a: Atelier): void {
  const { m } = a
  a.apart(811, (R) => {
    for (const z of [-0.3, -0.85]) {
      const h = z < -0.5 ? 2.5 : 2.28
      for (const x of [-1.35, 1.35]) {
        m.poutre([x, -0.1, z], [x + (R() - 0.5) * 0.05, h + 0.08, z], 0.048, MAT.BOIS, nuancer(C.bois, 0.85 + R() * 0.3), 7, 0.038)
        m.poutre([x, h - 0.5, z], [x - Math.sign(x) * 0.34, h - 0.03, z], 0.024, MAT.BOIS, C.boisSombre, 5)
      }
      m.poutre([-1.55, h, z], [1.55, h + 0.03, z], 0.036, MAT.BOIS, C.boisClair, 7)
    }
    for (const x of [-1.35, 1.35]) m.poutre([x, 2.05, -0.95], [x, 2.05, -0.2], 0.028, MAT.BOIS, C.boisSombre, 5)
    // au fond la semaine passée ; devant ce qui goutte encore, avec un jour entre les laizes
    ;[[-0.98, 0.62, 1.95, 4], [-0.3, 0.6, 1.72, 0], [0.38, 0.62, 1.9, 2], [1.02, 0.5, 1.66, 5]].forEach(([x, w, h, c], i) => laize(m, x, 2.5, -0.85, w, h, nuancer(TEINTURES[c], 0.94), i * 2.3))
    ;[[-0.82, 0.66, 1.42, 1], [0.12, 0.46, 1.2, 3], [0.94, 0.62, 1.5, 0]].forEach(([x, w, h, c], i) => laize(m, x, 2.28, -0.3, w, h, TEINTURES[c], i * 1.7 + 1))
    cuve(m, -0.92, 0.42, 1, [96, 26, 20])
    cuve(m, 0.02, 0.5, 0.92, [22, 34, 66])
    cuve(m, 0.9, 0.4, 0.98, [150, 96, 20])
    m.poutre([0.02, 0.4, 0.5], [0.42, 1.2, 0.28], 0.018, MAT.BOIS, C.boisClair, 6)
  })
  a.fin(({ m: f }) => ceramique(f, 1.38, 0, 0.42, 0.42, 'hydrie', TRAME.FRUSTE, 6, 1, 14))
  a.fin(({ m: f }) => {
    const R = f.rnd
    const BAINS: [number, number, number, Teinte][] = [[-0.92, 0.42, 1, [118, 36, 26]], [0.02, 0.5, 0.92, [36, 52, 88]], [0.9, 0.4, 0.98, [186, 128, 36]]]
    for (const [x, z, k, t] of BAINS) {
      // ce qui a débordé, et le bout d'étoffe qui trempe encore
      for (let i = 0; i < 13; i++) {
        const b = i * 2.4 + R()
        const l = (0.06 + R() * 0.2) * k
        const e = (h: number, w: number): V3 => { const r = (h > 0.5 ? 0.403 : mix(0.394, 0.362, max(0, (h - 0.34) / 0.16))) * k + 0.003; return [x + sin(b + w) * r, h * k, z + cos(b + w) * r] }
        f.quad(e(0.61 - l, -0.012), e(0.61 - l, 0.012), e(0.61, 0.03 + R() * 0.03), e(0.61, -0.03 - R() * 0.03), MAT.UNI, nuancer(t, 0.8 + R() * 0.3))
      }
      nappe(f, 6, 6, (u, v) => {
        const b = -0.35 + x * 0.3 + (u - 0.5) * 0.42
        const r = v < 0.34 ? mix(0.26, 0.41, v / 0.34) : 0.415 + 0.012 * sin(u * 14)
        return [x + sin(b) * r * k, (v < 0.34 ? mix(0.55, 0.635, v / 0.34) : 0.635 - (v - 0.34) * 0.5) * k, z + cos(b) * r * k]
      }, { mat: MAT.TEINTE, envers: true, uv: [0.06, 0.09], trame: () => [TRAME.SEULE], t: (u, v) => nuancer(t, (0.9 + 0.2 * sin(u * 14)) * (v < 0.2 ? 0.6 : 1)) })
    }
    // les écheveaux du matin, sur une perche basse ; les coquilles de murex qui ont donné le pourpre
    f.poutre([1.35, 1.12, -0.75], [1.35, 1.16, 0.05], 0.014, MAT.BOIS, C.boisClair, 5)
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) tube(f, [[1.35 + (j - 1) * 0.012, 1.15, -0.62 + i * 0.13], [1.36, 1.02, -0.62 + i * 0.13 + (j - 1) * 0.02], [1.35, 0.84 - j * 0.01, -0.62 + i * 0.13 + (j - 1) * 0.014]], (u) => 0.013 + 0.005 * sin(u * PI), 5, 6, MAT.TEINTE, nuancer(TEINTURES[(i * 2 + 1) % 6], 0.82 + j * 0.12), 1, [0, 0, 1], () => [TRAME.SEULE], [0.01, 0.03])
    for (let i = 0; i < 26; i++) {
      const [b, r] = [i * 2.4, 0.2 * sqrt(i / 26)]
      const [x, y, z] = [-1.36 + sin(b) * r, 0.06 * (1 - r / 0.2), 0.12 + cos(b) * r]
      f.poutre([x, y + 0.012, z], [x + sin(b * 1.7) * 0.05, y + 0.024, z + cos(b * 1.7) * 0.05], 0.019, MAT.UNI, nuancer([198, 178, 156], 0.72 + R() * 0.4), 6, 0.003)
    }
  }, true)
}

/** le vannier sous sa claie de roseaux : ce qu'il a fini pend devant, ce qu'il commence est entre ses pieds. 2,4 × 1,8 */
export function vannier(a: Atelier): void {
  const { m } = a
  const osier: Teinte = [176, 134, 80]
  const toit = (u: number, v: number): V3 => [-1.34 + u * 2.68 + 0.03 * sin(v * 31), 1.97 + v * 0.33 - (0.05 + 0.04 * abs(sin(u * PI * 3))) * sin(v * PI), 1.0 - v * 1.95]
  a.apart(812, (R) => {
    for (const x of [-1.1, 1.1]) for (const z of [-0.8, 0.8]) m.poutre([x, -0.1, z], [x + (R() - 0.5) * 0.06, z > 0 ? 1.95 : 2.24, z], 0.044, MAT.BOIS, nuancer(C.bois, 0.85 + R() * 0.3), 7, 0.036)
    for (const [z, h] of [[0.8, 1.93], [-0.8, 2.21]]) m.poutre([-1.3, h, z], [1.3, h + 0.02, z], 0.03, MAT.BOIS, C.boisSombre, 6)
    // le toit : une vieille voile, retournée et recousue ; le soleil passe au travers et dore les paniers
    for (let i = 0; i < 6; i++) nappe(m, 4, 8, (u, v) => toit((i + u) / 6, v), { mat: MAT.TISSU, uv: [0.28, 1.1], t: (u, v) => nuancer(i % 3 === 1 ? [206, 160, 96] : i === 4 ? [214, 190, 148] : [232, 216, 182], 0.93 + 0.07 * sin(u * PI) - 0.1 * lisse(0.8, 1, v)) })
    nappe(m, 26, 3, (u, w) => { const p = toit(u, 0); return [p[0], p[1] - w * (0.13 - 0.035 * abs(sin(u * PI * 6))), p[2] + 0.015 * w * sin(u * 40)] }, { mat: MAT.TISSU, envers: true, uv: [1.6, 0.05], trame: (_, w) => [round(w * 46)], t: (u, w) => nuancer(floor(u * 5.99) % 3 === 1 ? [206, 160, 96] : [232, 216, 182], w > 0.9 ? 0.72 : 0.92) })
    // la natte du fond, à deux bandes, qui coupe le vent
    const rang = [0, 0.18, 0.181, 0.25, 0.251, 0.7, 0.701, 0.77, 0.771, 1]
    nappe(m, 14, 9, (u, v) => [-1.02 + u * 1.5, 2.12 - rang[round(v * 9)] * 1.45, -0.79 + 0.014 * sin(u * 9)], { mat: MAT.TEINTE, envers: true, uv: [0.5, 0.5], trame: () => [TRAME.SEULE], t: (u, v) => nuancer(round(v * 9) === 2 || round(v * 9) === 3 || round(v * 9) === 6 || round(v * 9) === 7 ? [138, 74, 52] : [204, 176, 122], 0.92 + 0.08 * sin(u * 44)) })
    // les grandes pièces à terre
    corbeille(m, -0.78, 0, 0.52, 0.3, 0.44, osier, { anses: true })
    corbeille(m, -0.2, 0, 0.7, 0.23, 0.24, nuancer(osier, 1.08))
    corbeille(m, 0.86, 0, 0.5, 0.26, 0.62, nuancer(osier, 0.86), { evase: 0.84 })
    // les bottes d'osier, liées, debout contre le poteau
    for (let k = 0; k < 2; k++) for (let i = 0; i < 15; i++) {
      const [b, r] = [i * 2.4, 0.075 * sqrt(i / 15)]
      const [x, z] = [0.72 + k * 0.26, -0.66]
      m.poutre([x + sin(b) * r, 0, z + cos(b) * r], [x + sin(b) * r * 2.3 + 0.04, 1.35 + (i % 4) * 0.07, z + cos(b) * r * 2 - 0.05], 0.0085, MAT.BOIS, nuancer(k ? [150, 96, 58] : [188, 158, 92], 0.8 + R() * 0.35), 4, 0.004)
    }
  })
  a.fin(({ m: f }) => {
    const R = f.rnd
    // une pile de paniers emboîtés, ceux qui pendent, le couvercle, le tapis d'éclisses
    for (let i = 0; i < 4; i++) corbeille(f, 0.34, i * 0.085, 0.36, 0.2 - i * 0.004, 0.13, nuancer(osier, 0.85 + (i % 2) * 0.22), { evase: 0.8 })
    for (const [x, r, h] of [[-0.86, 0.15, 0.15], [-0.42, 0.12, 0.2], [0.06, 0.16, 0.12], [0.5, 0.11, 0.17]] as const) {
      const y = 1.6 - h - r * 0.3
      corbeille(f, x, y, 0.82, r, h, nuancer(osier, 0.84 + R() * 0.3), { evase: 0.66 })
      tube(f, [[x - r, y + h, 0.82], [x - r * 0.7, y + h + r * 1.1, 0.82], [x + r * 0.7, y + h + r * 1.1, 0.82], [x + r, y + h, 0.82]], () => 0.008, 5, 12, MAT.CHAUME, nuancer(osier, 0.8))
      f.poutre([x, y + h + r * 0.84, 0.82], [x, 1.95, 0.8], 0.004, MAT.CHAUME, P.chaume, 3)
    }
    f.boite(-0.3, 0.3, -0.34, 0.34, 0.05, 0.28, MAT.BOIS, C.bois, true)
    for (const s of [-1, 1]) for (const u of [-1, 1]) f.poutre([-0.3 + s * 0.13, 0.31, -0.34 + u * 0.1], [-0.3 + s * 0.17, 0, -0.34 + u * 0.13], 0.018, MAT.BOIS, C.boisSombre, 5)
  })
  a.fin(({ m: f }) => {
    const R = f.rnd
    // l'ouvrage en cours : un fond tressé, ses montants dressés, et le tabouret
    const [cx, cz] = [-0.3, 0.12]
    corbeille(f, cx, 0, cz, 0.19, 0.12, nuancer(osier, 1.12), { evase: 0.86 })
    for (let i = 0; i < 16; i++) { const b = (i / 16) * TAU; tube(f, [[cx + sin(b) * 0.18, 0.1, cz + cos(b) * 0.18], [cx + sin(b) * 0.2, 0.3, cz + cos(b) * 0.2], [cx + sin(b) * (0.26 + R() * 0.06), 0.5 + R() * 0.08, cz + cos(b) * 0.27]], (u) => 0.0055 - 0.003 * u, 4, 6, MAT.BOIS, nuancer(osier, 1.1)) }
    for (let i = 0; i < 26; i++) { const [x, z, b] = [(R() - 0.5) * 1.7, 0.1 + R() * 0.9, R() * 6]; f.poutre([x, 0.008, z], [x + cos(b) * 0.12, 0.012 + R() * 0.02, z + sin(b) * 0.12], 0.004, MAT.UNI, nuancer(osier, 0.8 + R() * 0.5), 3) }
  }, true)
}

/** une amphore couchée, la bouche vers +Z */
function couchee(m: Maillage, x: number, y: number, z: number, k: number, t: Teinte, l = 0, anses = false): void {
  const c = courbe([[0, 0.02, 0], [0.05, 0.045, 0.02], [0.2, 0.12, 0.16], [0.42, 0.185, 0.36], [0.58, 0.19, 0.5], [0.72, 0.12, 0.64], [0.8, 0.07, 0.7], [0.92, 0.065, 0.84], [0.96, 0.09, 0.87], [1, 0.085, 0.9]])
  m.dans(x, y, z, l, () => {
    if (anses) for (const s of [-1, 1]) tube(m, [[s * 0.07 * k, 0.2 * k, 0.38 * k], [s * 0.15 * k, 0.22 * k, 0.36 * k], [s * 0.17 * k, 0.21 * k, 0.24 * k], [s * 0.13 * k, 0.2 * k, 0.16 * k]], () => 0.016 * k, 5, 7, MAT.UNI, nuancer(t, 0.85))
    else nappe(m, 11, 10, (u, w) => {
      const b = u * TAU
      const [r, e] = c(w)
      return [cos(b) * r * k, 0.19 * k + sin(b) * r * k, (e - 0.45) * k]
    }, { mat: MAT.ENDUIT, boucle: true, uv: [0.9, 0.7], t: (u, w) => nuancer(t, (0.82 + 0.2 * sin(u * TAU)) * (abs(w - 0.6) < 0.05 ? 0.66 : 1)) })
    if (!anses) m.poutre([0, 0.19 * k, 0.4 * k], [0, 0.19 * k, 0.444 * k], 0.07 * k, MAT.UNI, C.noir, 9)
  })
}
/** le dépôt du potier : les jarres debout, les amphores couchées en pyramide sur leur paille. 3 × 1,5 */
export function jarres(a: Atelier): void {
  const { m } = a
  a.apart(813, (R) => {
    const terre = () => nuancer(meler(meler(P.terre, C.argile, R()), P.sable, 0.1 + R() * 0.2), 0.84 + R() * 0.24)
    // les grandes, à hauteur de poitrine : on y garde l'huile d'une année
    for (const [x, z, k] of [[-1.15, -0.2, 1.16], [-0.42, -0.34, 1.02], [-0.78, 0.42, 0.78]]) {
      const t = terre()
      m.galbe(x, 0, z, [[0.15 * k, 0], [0.33 * k, 0.28 * k], [0.41 * k, 0.6 * k], [0.34 * k, 0.9 * k], [0.21 * k, 1.04 * k], [0.275 * k, 1.1 * k], [0.28 * k, 1.15 * k], [0.2 * k, 1.13 * k], [0.18 * k, 1.0 * k]], 18, MAT.ENDUIT, t, 1, 2)
      m.tour(x, 1.03 * k, z, [[0.2 * k, 0], [0, 0.004]], 14, MAT.UNI, C.noir)
      // les cordons de terre rapportée : ils tiennent la panse à la cuisson, et le potier y laisse son pouce
      a.fin(({ m: f }) => { for (const [y, r] of [[0.34, 0.357], [0.6, 0.41], [0.84, 0.365]]) nappe(f, 27, 2, (u, v) => { const b = u * TAU; const q = r * k + (0.022 + 0.006 * sin(u * TAU * 9)) * sin(v * PI); return [x + sin(b) * q, (y - 0.028 + 0.056 * v) * k, z + cos(b) * q] }, { mat: MAT.ENDUIT, boucle: true, uv: [1, 0.04], t: (u) => nuancer(t, 0.76 + 0.16 * abs(sin(u * TAU * 9))) }) })
    }
    m.sphere(0.72, 0, 0, 0.95, MAT.CHAUME, nuancer(P.chaume, 0.95), 16, 0.1)
    for (const [i, j] of [[0, 0], [1, 0], [2, 0], [0.5, 1], [1.5, 1], [1, 2]]) {
      const o = [0.24 + i * 0.44, 0.05 + j * 0.355, 0.02 + (R() - 0.5) * 0.08, 1.1, terre(), (R() - 0.5) * 0.1] as const
      couchee(m, ...o)
      a.fin(({ m: f }) => couchee(f, ...o, true))
    }
    for (const s of [0, 1]) m.poutre([s ? 1.5 : -0.05, -0.1, 0.05], [s ? 1.53 : -0.08, 0.42, 0.05], 0.032, MAT.BOIS, C.boisSombre, 6)
  })
  a.fin(({ m: f }) => {
    ceramique(f, -0.2, 0, 0.62, 0.36, 'oenochoe', TRAME.ROUGE, 6, 1, 14)
    ceramique(f, 0.12, 0, 0.78, 0.3, 'cratere', TRAME.VASE, 6, 2, 16)
    ceramique(f, -0.42, 0, 0.8, 0.22, 'skyphos', TRAME.FRUSTE, 8, 0, 14)
  })
  a.fin(({ m: f }) => {
    const R = f.rnd
    for (let i = 0; i < 60; i++) { const [b, r] = [R() * TAU, 0.3 + R() * 0.75]; const [x, z] = [0.72 + sin(b) * r, cos(b) * r]; f.poutre([x, 0.03 + 0.06 * max(0, 1 - r), z], [x + (R() - 0.5) * 0.3, 0.05 + R() * 0.07, z + (R() - 0.5) * 0.3], 0.005, MAT.UNI, nuancer(P.chaume, 0.8 + R() * 0.5), 3) }
    // un tesson : on ne gagne pas à tous les coups
    for (let i = 0; i < 5; i++) f.dans(1.62 + R() * 0.2, 0.012, 0.5 + R() * 0.3, R() * 6, () => f.quad([-0.06, 0, 0.03], [0.05, 0.012, 0.05], [0.06, 0.02, -0.03], [-0.03, 0.006, -0.05], MAT.UNI, nuancer(C.argile, 0.8 + R() * 0.3)))
  }, true)
}

/** le métier à pesons : la chaîne pend, le motif monte, et tout le quartier donne son avis. 1,7 × 0,9 */
export function metier(a: Atelier): void {
  const { m } = a
  a.apart(814, (R) => {
    const z = (y: number) => -0.06 - y * 0.13
    for (const s of [-1, 1]) {
      m.poutre([s * 0.74, -0.08, z(0)], [s * 0.73, 1.98, z(1.98)], 0.045, MAT.BOIS, nuancer(C.bois, 0.9 + R() * 0.2), 7, 0.036)
      m.poutre([s * 0.73, 1.5, z(1.5)], [s * 0.76, 0, -0.72], 0.03, MAT.BOIS, C.boisSombre, 6)
    }
    m.poutre([-0.92, 1.84, z(1.84) + 0.045], [0.92, 1.85, z(1.84) + 0.045], 0.044, MAT.BOIS, C.boisClair, 9)
    m.poutre([-0.8, 0.98, z(0.98) + 0.12], [0.8, 0.98, z(0.98) + 0.12], 0.018, MAT.BOIS, C.boisClair, 6)
    m.poutre([-0.8, 0.52, z(0.52) + 0.02], [0.8, 0.52, z(0.52) + 0.02], 0.026, MAT.BOIS, C.bois, 6)
    // la toile faite s'enroule en haut ; le motif se lit d'aussi loin que l'enseigne
    const FOND: Teinte = [150, 60, 46]
    nappe(m, 48, 20, (u, v) => { const y = 1.86 - v * 0.74; return [-0.62 + u * 1.24, y, z(y) + 0.085 + 0.004 * sin(u * 30)] }, {
      mat: MAT.TEINTE, envers: true, uv: [0.2, 0.12], trame: () => [TRAME.SEULE],
      t: (u, v) => {
        const [i, j] = [round(u * 48), round(v * 20)]
        if (j % 10 === 1 || j % 10 === 9) return [226, 208, 170]
        if (j % 10 === 0) return [40, 48, 74]
        const d = abs((i % 12) - 6) + abs((j % 10) - 5) * 1.5
        return d < 1.6 ? [226, 208, 170] : d < 3.2 ? [44, 62, 96] : d < 4.7 ? [212, 166, 82] : FOND
      },
    })
    // la chaîne : deux nappes de fils que la barre sépare
    for (let i = 0; i < 30; i++) {
      const x = -0.61 + (i * 1.22) / 29
      const y0 = i % 2 ? 0.2 : 0.24
      m.poutre([x, 1.12, z(1.12) + 0.085], [x + (R() - 0.5) * 0.02, y0, z(0) + (i % 2 ? 0.13 : 0.02)], 0.0032, MAT.UNI, nuancer([222, 208, 178], 0.86 + R() * 0.16), 3)
    }
  })
  a.fin(({ m: f }) => {
    const R = f.rnd
    for (let i = 0; i < 15; i++) {
      const [x, q] = [-0.6 + (i * 1.2) / 14, i % 2]
      f.galbe(x, (q ? 0.1 : 0.14) - 0.0, -0.06 + (q ? 0.13 : 0.02), [[0.032, 0], [0.034, 0.012], [0.017, 0.085], [0, 0.09]], 6, MAT.UNI, nuancer(C.argile, 0.75 + R() * 0.35), 1, 1)
    }
    // le panier de laine, les pelotes qui en sont sorties, le tabouret
    corbeille(f, 0.98, 0, 0.32, 0.19, 0.2, [172, 130, 78])
    for (let i = 0; i < 9; i++) {
      const [b, r] = [i * 2.4, i < 7 ? 0.11 * sqrt(i / 7) : 0.36 + i * 0.02]
      const [x, y, zz] = [0.98 + sin(b) * r, i < 7 ? 0.21 + 0.02 * (7 - i) * 0.4 : 0.05, 0.32 + cos(b) * r]
      nappe(f, 10, 7, (u, v) => { const [p, q] = [u * TAU, v * PI]; const k = 0.056 + 0.0022 * sin(p * 3 + v * 34); return [x + sin(q) * sin(p) * k, y - cos(q) * k, zz + sin(q) * cos(p) * k] }, { mat: MAT.UNI, boucle: true, t: (u, v) => nuancer(TEINTURES[i % 6], 0.86 + 0.18 * sin(u * TAU * 3 + v * 34)) })
    }
    f.boite(-0.12, 0.34, 0.62, 0.4, 0.05, 0.28, MAT.BOIS, C.bois, true)
    for (const s of [-1, 1]) for (const u of [-1, 1]) f.poutre([-0.12 + s * 0.15, 0.35, 0.62 + u * 0.1], [-0.12 + s * 0.19, 0, 0.62 + u * 0.13], 0.019, MAT.BOIS, C.boisSombre, 5)
    f.poutre([-0.3, 0.375, 0.66], [0.02, 0.378, 0.6], 0.008, MAT.BOIS, C.boisClair, 5)
    f.sphere(-0.16, 0.385, 0.635, 0.024, MAT.UNI, TEINTURES[1], 8, 0.02)
  }, true)
}
