import { C, MAT, type Teinte } from '../maillage'
import { fronton, tourCarree, PI, cos, sin, type Batir } from './commun'

export const agora: Batir = (a, n) => {
  const { m } = a
  if (n === 1) {
    a.feuDeCamp(0, 0.8, 1.2)
    for (let i = 0; i < 6; i++) {
      const t = i * 1.05 + 0.4
      a.dans(cos(t) * 2.1, 0, 0.8 + sin(t) * 2.1, -t, () => m.poutre([0, 0.18, -0.6], [0, 0.18, 0.6], 0.2, MAT.BOIS, C.bois, 8))
    }
    a.etal(-4.2, -1.4, 0.4, C.rouge)
    a.etal(4, -1.8, -0.4, C.bleu)
    a.tente(-1, -4.2, 0.1, 1.9, 2.4)
  } else {
    // la stoa au fond, le bouleutérion à l'est
    a.dans(n >= 3 ? -3.2 : -1.6, 0, -3.1, 0, () => a.portique(n >= 3 ? 8 : 6.4, 2.7, n >= 3 ? 2.7 : 2.3, n >= 3 ? 8 : 5, n === 2))
    if (n >= 3)
      a.dans(4.8, 0, -2.9, 0, () => {
        m.boite(0, 0, 0, 5.6, 0.3, 4.6, MAT.PIERRE, C.pierreClaire)
        m.boite(0, 0.3, 0.1, 5.2, 0.3, 4.3, MAT.PIERRE, C.pierreClaire)
        m.boite(0, 0.6, -0.5, 4.2, 2.9, 2.8, MAT.ENDUIT, C.stuc)
        a.porte(0, 0.6, 0.9, 0.95, 2, C.bronze)
        for (const x of [-1.95, -0.7, 0.7, 1.95]) a.colonne(x, 1.75, 0.6, 2.9, 0.2)
        fronton(a, 0, 3.5, 0, 4.7, 4.1, 1.15)
      })
    a.etal(-5.2, 2.6, 0.25, C.rouge)
    a.etal(-2.9, 3.1, 0.05, C.bleu)
    if (n >= 3) {
      a.etal(3.4, 3.2, -0.15, C.or)
      a.etal(5.7, 2.5, -0.35, C.rouge)
    }
    if (n >= 4) {
      // le bassin et la déesse
      m.tour(0, 0, 1.6, [[1.75, 0], [1.75, 0.42], [1.55, 0.42], [1.5, 0.22], [0, 0.22]], 24, MAT.MARBRE, C.marbre)
      m.tour(0, 0.3, 1.6, [[1.52, 0], [0, 0.005]], 24, MAT.BRONZE, [54, 96, 118])
      a.statue(0, 1.6, 0.2, 3.2)
      for (const s of [-1, 1]) a.brasero(s * 2.7, 1.4, 0, 1.05)
    } else {
      m.tour(0, 0, 1.8, [[0.8, 0], [0.8, 0.6], [0.62, 0.6], [0.6, 0.3], [0, 0.3]], 14, MAT.MOELLON, C.pierre)
      for (const s of [-0.75, 0.75]) m.poutre([s, 0, 1.8], [s, 1.7, 1.8], 0.06, MAT.BOIS, C.bois)
      m.poutre([-0.95, 1.65, 1.8], [0.95, 1.65, 1.8], 0.07, MAT.BOIS, C.bois)
      a.brasero(2.4, 1.6)
    }
  }
  for (let i = 0; i < 4 + n * 2; i++) a.amphore(-6.6 + m.rnd() * 1.4, -0.6 + m.rnd() * 1.6, 0.9 + m.rnd() * 0.4)
  a.caisse(6.4, 0.6)
  a.caisse(6.9, 1.1, 0.45, 0.7)
}

/** fronton : larmier, tympan peint, toit de tuiles, acrotères dorés - façade à +Z */
export const temple: Batir = (a, n) => {
  const { m } = a
  if (n === 1) {
    // un autel en plein air sous un auvent
    m.boite(0, 0, 0, 5, 0.3, 4, MAT.MOELLON, C.pierre)
    m.boite(0, 0.3, 0.3, 1.6, 0.9, 0.9, MAT.PIERRE, C.pierreClaire)
    a.flamme(0, 1.2, 0.3, 0.9, 2)
    a.fumee(0, 2.2, 0.3, 0.8)
    m.tour(0, 0.3, -1.3, [[0.35, 0], [0.24, 1.4], [0.3, 1.6], [0.16, 1.75], [0.2, 2.1], [0, 2.3]], 9, MAT.BOIS, C.boisClair)
    for (const s of [-1, 1]) {
      a.colonne(s * 2, -1.3, 0.3, 2.4, 0.16, MAT.BOIS, C.bois)
      a.colonne(s * 2, 1.4, 0.3, 2.4, 0.16, MAT.BOIS, C.bois)
    }
    m.toit(0, 2.7, 0, 4.6, 3.2, 0.9, MAT.CHAUME, C.chaume, C.boisClair, MAT.BOIS)
  } else {
    const L = [0, 0, 7, 9.4, 11.2][n]
    const W = [0, 0, 5, 6.4, 7.4][n]
    const H = [0, 0, 3, 3.9, 4.7][n]
    const nf = [0, 0, 4, 6, 6][n]
    const nc = [0, 0, 0, 8, 9][n]
    // la façade à fronton s'ouvre au sud, le long côté file vers le nord
    const y0 = 0.32 * 3
    for (let i = 0; i < 3; i++) m.boite(0, i * 0.32, 0, W + 2.2 - i * 0.6, 0.32, L + 2.2 - i * 0.6, n >= 3 ? MAT.MARBRE : MAT.PIERRE, n >= 3 ? C.marbre : C.pierreClaire)
    m.boite(0, 0, L / 2 + 1.35, 2.4, 0.64, 0.9, MAT.PIERRE, C.pierreClaire)
    m.boite(0, 0, L / 2 + 1.8, 2.4, 0.32, 0.9, MAT.PIERRE, C.pierreClaire)
    const cw = n >= 3 ? W - 2.3 : W - 0.5
    const cl = n >= 3 ? L - 2.6 : L - 2
    m.boite(0, y0, n >= 3 ? 0 : -0.8, cw, H, cl, n >= 3 ? MAT.MARBRE : MAT.ENDUIT, C.stuc)
    a.porte(0, y0, (n >= 3 ? 0 : -0.8) + cl / 2, 1.3, H * 0.72, C.bronze)
    const r = H * 0.075
    const zc = L / 2 - 0.35
    const xc = W / 2 - 0.35
    for (let i = 0; i < nf; i++) {
      const x = -xc + (2 * xc * i) / (nf - 1)
      a.colonne(x, zc, y0, H, r)
      if (nc) a.colonne(x, -zc, y0, H, r)
    }
    for (let i = 1; i < nc - 1; i++) for (const s of [-1, 1]) a.colonne(s * xc, -zc + (2 * zc * i) / (nc - 1), y0, H, r)
    fronton(a, 0, y0 + H, 0, W, L, W * 0.21, n >= 3)
    m.boite(0, 0, L / 2 + 4, 2, 0.95, 1.05, MAT.MARBRE, C.marbre)
    m.boite(0, 0.95, L / 2 + 4, 2.2, 0.14, 1.25, MAT.MARBRE, C.marbre)
    a.flamme(0, 1.08, L / 2 + 4, 0.95, 2.2)
    a.fumee(0, 2, L / 2 + 4, 0.8)
    for (const s of [-1, 1]) a.brasero(s * (W / 2 + 0.6), L / 2 + 2.6, 0, 1.25)
    if (n >= 4) {
      a.statue(-W / 2 - 1.5, L / 2 + 1.4, 0, 3.4, true)
      a.statue(W / 2 + 1.5, L / 2 + 1.4, 0, 3.4, true)
      a.brasero(-1.9, L / 2 + 4.1, 0, 1.1)
      a.brasero(1.9, L / 2 + 4.1, 0, 1.1)
    }
  }
  const zf = n === 1 ? 2.6 : [0, 0, 7, 9.4, 11.2][n] / 2 + 5.2
  a.poste(-1, zf, PI, 0.35)
  a.poste(1.1, zf + 0.2, PI + 0.3, 0.35)
}

export const maisons: Batir = (a, n) => {
  const { m } = a
  if (n === 1) {
    a.tente(-3, -1, 0.3)
    a.tente(0.2, -2.6, -0.1, 1.7, 2.1, C.stucOcre)
    a.tente(3.2, -0.6, -0.4)
    a.feuDeCamp(0.2, 1.3)
    a.cloture([[-5, 2.5], [-5, -2.5]])
  } else if (n === 2) {
    for (const [x, z, r, w] of [[-3.8, -1.8, 0.35, 3.2], [0.7, -3, 0, 3.6], [4.3, -0.6, -0.5, 3], [-2.4, 2.6, 0.1, 2.9]])
      a.dans(x, 0, z, r, () => a.maison(w, 2.7, 1.8, { t: C.stucOcre, toit: MAT.CHAUME, pente: 1.4, fen: [w * 0.3], volet: null, cheminee: undefined }))
    a.fumee(0.7, 3.4, -3, 0.7)
    a.feuDeCamp(1.6, 1.8, 0.8)
  } else {
    const M: [number, number, number, number, number, Teinte][] = [
      [-5.2, -3, 0.2, 3.1, 2.7, C.stuc], [-0.5, -4.6, 0.05, 3.3, 2.7, C.stucRose], [4.6, -3.4, -0.2, 3, 2.7, C.stuc],
      [-5, 2.4, 0.12, 2.9, 2.5, C.stucOcre], [5.4, 2, -0.35, 2.8, 2.5, C.stuc],
    ]
    if (n >= 4) M.push([0.3, 4.2, 0.02, 3, 2.4, C.stucOcre])
    M.forEach(([x, z, r, w, d, t], i) =>
      a.dans(x, 0, z, r, () => {
        const etage = n >= 4 ? i % 2 === 1 || i === 0 : i === 1
        const h = etage ? 3.9 : 2.3
        a.maison(w, d, h, { t, fen: [w * 0.31, -w * 0.31], porte: i % 2 ? 0.1 : -0.1, volet: i % 3 ? C.bleu : C.vert, pente: 1.05, haut: true, cheminee: i % 2 ? w * 0.28 : undefined })
        if (etage) {
          for (const u of [-w * 0.28, w * 0.28]) a.fenetre(u, 2.75, d / 2, 0.46, 0.62, C.bleu)
          // balcon de bois
          m.boite(0, 2.35, d / 2 + 0.4, w * 0.85, 0.1, 0.85, MAT.BOIS, C.bois, true)
          m.boite(0, 2.95, d / 2 + 0.8, w * 0.85, 0.06, 0.06, MAT.BOIS, C.boisSombre)
          for (let k = 0; k <= 6; k++) m.boite(-w * 0.42 + (k * w * 0.84) / 6, 2.4, d / 2 + 0.8, 0.05, 0.56, 0.05, MAT.BOIS, C.bois)
          for (const s of [-1, 1]) m.poutre([s * w * 0.36, 1.75, d / 2], [s * w * 0.36, 2.35, d / 2 + 0.7], 0.05, MAT.BOIS, C.boisSombre, 5)
        }
      }),
    )
    // linge entre deux façades
    m.poutre([-2.6, 2.3, 0.6], [2.8, 2.3, 0.3], 0.012, MAT.UNI, C.creme, 3)
    ;[C.creme, C.rouge, C.creme, C.bleu, C.or].forEach((t, i) => {
      const x = -1.9 + i * 0.9
      m.panneau([[x, 1.5, 0.5], [x + 0.6, 1.5, 0.48], [x + 0.6, 2.29, 0.48], [x, 2.29, 0.5]], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 0, 1], MAT.TISSU, t, [200, 200, 0, 0])
    })
    m.tour(0.2, 0, 0.9, [[0.65, 0], [0.65, 0.55], [0.5, 0.55], [0.48, 0.3], [0, 0.3]], 12, MAT.MOELLON, C.pierre)
    if (n >= 4) a.brasero(-1.9, 1.4)
  }
  for (let i = 0; i < 3 + n * 2; i++) a.amphore(-1.8 + m.rnd() * 3.4, -0.9 + m.rnd() * 0.8, 0.8 + m.rnd() * 0.5)
}

export const caserne: Batir = (a, n) => {
  const { m } = a
  if (n === 1) {
    a.tente(-2.4, -1.4, 0.2, 1.8, 2.2, C.rouge)
    a.tente(1.6, -1.8, -0.2, 1.8, 2.2, C.creme)
    a.feuDeCamp(-0.4, 1.5)
  } else {
    a.dans(-0.6, 0, -2.6, 0, () => a.maison(5 + n * 0.6, 3.3, 2.6, { mur: n >= 3 ? MAT.PIERRE : MAT.MOELLON, t: n >= 3 ? C.pierreClaire : C.pierre, toit: n >= 3 ? MAT.TUILE : MAT.CHAUME, fen: [-1.8, 1.8], volet: C.rouge, soub: false, haut: true, pente: 1.2 }))
    if (n >= 3) {
      for (const x of [-1.9, -0.6, 0.7]) a.colonne(x - 0.0, 0, 0, 2.3, 0.15)
      m.boite(-0.6, 2.3, -0.4, 3.4, 0.22, 1.1, MAT.MARBRE, C.marbre)
      a.dans(-4.9, 0, 0.8, 0, () => tourCarree(a, 1.9, 4.6, n >= 4 ? 'tuile' : 'creneau', C.rouge))
    }
  }
  // boucliers accrochés, mannequins d'exercice, râtelier
  for (let i = 0; i < 1 + n; i++) {
    const x = 1.8 + (i % 3) * 1.5
    const z = 2 + Math.floor(i / 3) * 1.6
    m.poutre([x, 0, z], [x, 1.5, z], 0.07, MAT.BOIS, C.bois)
    m.poutre([x - 0.45, 1.05, z], [x + 0.45, 1.05, z], 0.05, MAT.BOIS, C.bois)
    m.sphere(x, 0.95, z, 0.22, MAT.CHAUME, C.chaume, 7, 0.36)
    m.sphere(x, 1.5, z, 0.14, MAT.CHAUME, C.chaume, 7)
    m.poutre([x - 0.3, 0.9, z + 0.18], [x - 0.3, 0.9, z + 0.25], 0.28, MAT.BRONZE, i % 2 ? C.rouge : C.bronze, 14, 0.24)
  }
  for (let i = 0; i < 3 + n; i++) m.poutre([-3.4 + i * 0.35, 0, 1.6], [-3.3 + i * 0.35, 2, 1.1], 0.022, MAT.BOIS, C.bois, 5)
  m.poutre([-3.7, 1.3, 1.25], [-3.3 + (3 + n) * 0.35, 1.3, 1.25], 0.045, MAT.BOIS, C.boisSombre, 5)
  a.drapeau(3.6, 0, -0.6, 3.6 + n * 0.4, C.rouge)
  if (n >= 3) a.brasero(0.3, 1.3)
  if (n >= 4)
    a.dans(-2.2, 0, 3.9, 1.35, () => {
      // le char de guerre
      m.boite(0, 0.55, 0, 1, 0.1, 0.8, MAT.BOIS, C.bois)
      m.boite(0, 0.6, 0.38, 1, 0.65, 0.07, MAT.BRONZE, C.or)
      for (const s of [-1, 1]) {
        m.boite(s * 0.48, 0.6, 0.05, 0.06, 0.5, 0.7, MAT.BRONZE, C.rouge)
        for (let i = 0; i < 4; i++) {
          const t = (i * PI) / 4
          m.poutre([s * 0.66, 0.5 + sin(t) * 0.44, cos(t) * 0.44], [s * 0.66, 0.5 - sin(t) * 0.44, -cos(t) * 0.44], 0.025, MAT.BOIS, C.boisSombre, 4)
        }
        for (let i = 0; i < 14; i++) {
          const t = (i / 14) * 2 * PI
          const u = ((i + 1) / 14) * 2 * PI
          m.poutre([s * 0.66, 0.5 + sin(t) * 0.48, cos(t) * 0.48], [s * 0.66, 0.5 + sin(u) * 0.48, cos(u) * 0.48], 0.045, MAT.BRONZE, C.bronze, 4)
        }
      }
      m.poutre([0, 0.6, 0.4], [0, 0.75, 2.5], 0.05, MAT.BOIS, C.boisSombre, 5)
    })
}

export const redoute: Batir = (a, n) => {
  const { m } = a
  const h = 1.6 + n * 0.45
  const w = 6 + n * 0.7
  const mat = n >= 3 ? MAT.PIERRE : MAT.MOELLON
  const t = n >= 3 ? C.pierreClaire : C.pierre
  m.boite(0, 0, 0, w + 0.6, 0.5, 4.6, mat, C.pierreSombre)
  m.boite(0, 0, 0, w, h, 4, mat, t)
  for (let i = 0; i < Math.round(w / 1.1); i++)
    for (const s of [-1, 1]) m.boite(-w / 2 + 0.5 + i * 1.1, h, s * 1.85, 0.65, 0.5, 0.3, mat, t)
  // la rampe d'accès
  for (let i = 0; i < 9; i++) m.boite(w / 2 + 0.25 + i * 0.32, 0, -0.9, 0.34, h * (1 - (i + 0.5) / 9), 1.5, mat, t)
  // un scorpion par niveau, qui bat vers le dehors
  for (let i = 0; i < n; i++)
    a.dans(-w / 2 + (w * (i + 0.5)) / n, h, 0.3, (i - (n - 1) / 2) * 0.35, () => {
      for (const s of [-1, 1]) m.poutre([s * 0.4, 0, -0.4], [0, 0.75, 0], 0.06, MAT.BOIS, C.boisSombre, 5)
      m.poutre([0, 0, 0.7], [0, 0.75, 0], 0.06, MAT.BOIS, C.boisSombre, 5)
      m.poutre([0, 0.75, -0.95], [0, 0.95, 1], 0.08, MAT.BOIS, C.bois)
      m.poutre([0, 1, -0.6], [0, 1.08, 1.3], 0.025, MAT.BRONZE, C.bronze, 5, 0.01)
      for (const s of [-1, 1]) {
        m.poutre([0, 0.92, 0.75], [s * 0.95, 0.92, 0.35], 0.055, MAT.BOIS, C.boisClair, 5, 0.03)
        m.poutre([s * 0.95, 0.92, 0.35], [0, 0.9, -0.55], 0.01, MAT.UNI, C.creme, 3)
        m.cylindre(s * 0.18, 0.78, 0.72, 0.09, 0.34, 7, MAT.BRONZE, C.bronze)
      }
    })
  if (n >= 3) a.drapeau(-w / 2 + 0.3, h, -1.6, 2.6, C.rouge)
  if (n >= 4) for (const s of [-1, 1]) a.brasero(s * (w / 2 - 0.4), 1.2, h)
}

