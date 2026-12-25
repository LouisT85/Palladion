import { beforeAll, describe, expect, it } from 'vitest'
import { creerBataille, GEO_VILLAGE, tickBataille } from '../game/combat'
import { DEPLACEMENT_LU, SQUELETTE } from './animation'
import { Bataille } from './bataille'
import { FIL } from './codes'
import { MODELES } from './engins'
import { FILES } from './expedition/scene'
import { File12 } from './file'
import { traduire, type Programme } from './glsl'
import { anonyme, CARRURE, grisonne, habitant, identite, PARURE, QUI, quiPorte, reconnaitre, signer, troupe } from './individus'
import { MAT, OS, PAS, type Maillage } from './maillage'
import { lisser } from './personnages'
import { FS_GENS, VS_GENS, VS_SCENE } from './shaders'

/*
 * QUI EST QUI. L'identité d'un homme voyage au-dessus du vert de sa teinte, en flottants de 32 bits, sous la main du
 * dieu qui bénit, dans le modèle proche comme dans le lointain. On vérifie qu'elle arrive entière, et que ce que le
 * shader en tire ne décolle rien.
 */
const TOUS = Array.from({ length: 1023 }, (_, i) => i + 1)
const BLEU = [0.17, 0.33, 0.6]
const v3 = (v: readonly number[]) => `vec3(${v.map((x) => x.toFixed(4)).join(',')})`
const corps = traduire(`vec4 iCol, aMat;
const vec3 S0=${v3(SQUELETTE.epaule)}, E0=${v3(SQUELETTE.coude)}, M0=${v3(SQUELETTE.main)};
${QUI}${CARRURE}${PARURE}`)
const deformer = (q: number, os: number, p: number[], n = [0, 0, 1]): number[] => {
  corps.ecrire('iCol', [...signer(BLEU, q), 1])
  return corps.appeler('carrure', os, p[0] < 0 ? -1 : 1, p, n)[1] as number[]
}
const parer = (q: number, os: number, mat: number, c: number[], t = BLEU, fil = 0): [number[], number[]] => {
  corps.ecrire('iCol', [...signer(t, q), 1])
  corps.ecrire('aMat', [mat, os, fil, 0])
  return corps.appeler('parer', c, t).slice(1) as [number[], number[]]
}
const ecart = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]))

describe('qui il est', () => {
  it('tient en flottants, sous la bénédiction comme sans elle', () => {
    const f = new File12()
    for (const q of TOUS) {
      f.vider()
      f.mettre(0, 0, 0, 0, [signer(BLEU, q)[0] + 12, ...signer(BLEU, q).slice(1)])
      expect(Math.floor(f.d[5] * 0.25)).toBe(q)
      expect(Math.abs((f.d[5] % 4) - BLEU[1])).toBeLessThan(5e-4)
      expect(Math.abs((f.d[4] % 4) - BLEU[0])).toBeLessThan(1e-5)
    }
    expect(quiPorte(signer(signer(BLEU, 700), 3))).toBe(3)
  })

  it('une garde sans noms a des hommes tous différents, et qui grandit sous nos yeux n’a pas de cheveux gris', () => {
    expect(new Set(troupe(BLEU, 48, 0.31).map(quiPorte)).size).toBe(48)
    expect(anonyme(3, 0.31)).toBe(quiPorte(troupe(BLEU, 48, 0.31)[3]))
    for (const q of TOUS) expect(grisonne(identite(q / 1024, true))).toBe(false)
    expect(TOUS.filter(grisonne).length).toBeGreaterThan(80)
    // des noms voisins ont des empreintes voisines
    for (const de of [0, 9960, 123456, 4e9]) expect(new Set(Array.from({ length: 40 }, (_, i) => habitant(de + i))).size).toBe(40)
  })

  it('le hasard de ses gestes ne tient qu’à lui : ni sa taille ni un dieu n’y changent rien', () => {
    const P: Programme = traduire(DEPLACEMENT_LU.replace(/^[\s\S]*?(?=float qui)/, 'vec4 iCol;\n').replace(/(float graine\(\)\{[^}]*\})[\s\S]*$/, '$1').replace(/^([\s\S]*?qui\(\)\{[^}]*\})[\s\S]*(float graine)/, '$1\n$2'))
    const lire = (c: number[]) => { P.ecrire('iCol', c); return P.appeler('graine')[0] as number }
    for (const q of [0, 1, 173, 1023]) {
      const [r, v, b] = signer(BLEU, q)
      const g = lire([r, v, b, 1.05])
      if (q) expect(lire([r + 12, v, b, 0.4])).toBe(g)
      expect(lire([r + 12, v, b, 0.4])).toBeCloseTo(g, 9)
    }
  })
})

describe('sa carrure', () => {
  it('laisse en place la main, le pied et ce qu’ils tiennent, et ne touche pas à qui n’est personne', () => {
    const p = [0.2, 0.5, 0.06]
    for (const q of TOUS) for (const os of [OS.BRAS_G, OS.BRAS_D, OS.PIED_G, OS.PIED_D, 12, 13, OS.OUTIL]) expect(deformer(q, os, p)).toEqual(p)
    for (const os of [OS.TRONC, OS.TETE, OS.HUMERUS_D, OS.CUISSE_D, OS.ETOFFE]) expect(deformer(0, os, p)).toEqual(p)
  })

  it('ne décolle ni l’épaule du tronc, ni la cheville du pied, ni la tête du cou', () => {
    const [x, y, z] = SQUELETTE.epaule
    for (const q of TOUS) {
      expect(ecart(deformer(q, OS.HUMERUS_D, [x, y, z]), deformer(q, OS.TRONC, [x, y, z]))).toBeLessThan(0.008)
      expect(ecart(deformer(q, OS.CUISSE_D, [0.09, 0.07, 0.03]), [0.09, 0.07, 0.03])).toBeLessThan(1e-6)
      expect(ecart(deformer(q, OS.TETE, [0.04, 1.045, 0]), deformer(q, OS.TRONC, [0.04, 1.045, 0]))).toBeLessThan(0.004)
      // le poignet est un raccord : la peau du bras y rejoint une main qui, elle, n'a pas bougé
      expect(ecart(deformer(q, OS.HUMERUS_D, [...SQUELETTE.main]), [...SQUELETTE.main])).toBeLessThan(1e-6)
    }
  })

  it('se voit : du plus fluet au plus fort, un sixième d’épaules et davantage de ventre', () => {
    const large = TOUS.map((q) => deformer(q, OS.TRONC, [0.14, 0.9, 0])[0])
    const ventre = TOUS.map((q) => deformer(q, OS.TRONC, [0, 0.75, 0.1])[2])
    expect(Math.max(...large) / Math.min(...large)).toBeGreaterThan(1.16)
    expect(Math.max(...ventre) / Math.min(...ventre)).toBeGreaterThan(1.25)
  })
})

describe('sa mine', () => {
  it('le camp se lit toujours : bleu, rouge et olive restent bleu, rouge et olive', () => {
    for (const q of TOUS) {
      const [b, r, o] = [BLEU, [0.66, 0.13, 0.09], [0.25, 0.44, 0.4]].map((t) => parer(q, OS.ETOFFE, MAT.TEINTE, [1, 1, 1, 0], t)[1])
      expect(b[2] / Math.max(b[0], b[1]), `bleu ${q}`).toBeGreaterThan(1.2)
      expect(r[0] / Math.max(r[1], r[2]), `rouge ${q}`).toBeGreaterThan(1.7)
      expect(o[1] / Math.max(o[0], 0.01), `olive ${q}`).toBeGreaterThan(1.05)
    }
  })

  it('un poil garde sa lisière et change de couleur ; celui du chef garde les deux, et le blanc reste blanc', () => {
    const clair = (c: number[]) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11
    const brun = [0.24, 0.16, 0.11]
    const m = { n: 1, tampon: () => o } as unknown as Maillage
    const o = new Uint8Array(PAS)
    const alpha = (teinte: number[], lisiere: number) => {
      o.set([lisiere, 0], 19)
      o[28] = MAT.UNI
      o[30] = FIL.POIL_V
      reconnaitre(m, 0, [teinte[0] * 255, teinte[1] * 255, teinte[2] * 255])
      return o[19] / 255
    }
    for (const q of [0, ...TOUS.slice(0, 200)]) {
      const [c] = parer(q, OS.TETE, MAT.UNI, [...brun, alpha(brun, 102)], BLEU, FIL.POIL_V)
      expect(c[3]).toBeCloseTo(0.4, 5)
      if (!q) expect(c.slice(0, 3)).toEqual(brun)
      else expect(clair(c), `${q}`).toBeGreaterThan(0.07)
    }
    const blanc = [0.8, 0.78, 0.74]
    for (const q of TOUS) expect(parer(q, OS.TETE, MAT.UNI, [...blanc, alpha(blanc, 0)], BLEU, FIL.POIL_V)[0]).toEqual([...blanc, 0])
  })

  it('un poids rangé dans l’alpha d’une machine n’est pas de la peau', () => {
    const c = [0.5, 0.4, 0.3, 1 / 255]
    const [peau] = parer(200, OS.TRONC, MAT.UNI, c, BLEU, FIL.CHAIR)
    const [bois] = parer(200, 16, MAT.UNI, c)
    const [nu] = parer(200, 16, MAT.UNI, [0.5, 0.4, 0.3, 0])
    expect(bois.slice(0, 3)).toEqual(nu.slice(0, 3))
    expect(peau.slice(0, 3)).not.toEqual(bois.slice(0, 3))
  })

  it('chaque soldat, de près et de loin, sait où sont sa peau et son poil ; une statue n’en a pas', () => {
    const l = new Map(MODELES.map(([k, f]) => [k, f]))
    for (const k of ['soldat', 'veteran', 'archer', 'frondeur', 'peltaste', 'acheen', 'mercenaire', 'pillard']) for (const s of ['', '~']) {
      const m = l.get(k + s)!()
      const compter = () => { const b = m.tampon(); let [peau, poil] = [0, 0]; for (let i = 0; i < m.n; i++) if (b[i * PAS + 28] === MAT.UNI) b[i * PAS + 30] === FIL.CHAIR ? peau++ : b[i * PAS + 30] && b[i * PAS + 19] & 15 && b[i * PAS + 29] === OS.TETE && poil++; return [peau, poil] }
      const [peau, poil] = compter()
      expect(peau, `${k}${s}, peau`).toBeGreaterThan(60)
      expect(poil, `${k}${s}, poil`).toBeGreaterThan(8)
      lisser(m)
      expect(compter()).toEqual([0, 0])
    }
  }, 60_000)

  it('ne coûte rien au point, ni à ce qui n’est pas quelqu’un', () => {
    expect(FS_GENS).not.toMatch(/\bparer\(|\bcarrure\(|\bqui\(/)
    expect(VS_SCENE).not.toMatch(/\bparer\(|\bcarrure\(/)
    expect(VS_GENS).toMatch(/parer\(c,t\)/)
  })
})

describe('dans la mêlée', () => {
  let vus: Map<string, Set<string>>
  const intrus = new Set<number>()
  beforeAll(() => {
    const files = Object.fromEntries(FILES.map((k) => [k, new File12()]))
    let [t, now] = [0, 0]
    // l'œil va et vient : chacun passe du modèle proche au lointain
    const bat = new Bataille({ files, foudroyer: () => {}, gerbe: () => {}, temps: () => t, chef: () => null, parle: () => null, oeil: () => (Math.floor(t) % 2 ? [0, 5, 0] : [900, 5, 900]) })
    for (let i = 0; i < 400; i++) bat.reconnaitre(2, 2)
    const { suivis } = bat as unknown as { suivis: Map<string, { teinte: number[]; f: { heros?: string } }> }
    const b = creerBataille({ attaquants: [{ enemy: 'pillard', count: 9 }, { enemy: 'guerrier', count: 9 }] as never, defenseurs: { lancier: 8, hoplite: 5, archer: 4 } as never, wallLevel: 2, now: 0, geo: GEO_VILLAGE, campJoueur: 'defense', wallHpTotal: 200, tours: 2, fronts: [{ nom: 'est', angle: 0, spawn: GEO_VILLAGE.spawn }] } as never)
    vus = new Map()
    for (let i = 0; i < 30 * 60; i++) {
      if (i % 8 === 0) tickBataille(b, { now, dt: 0.25, wallHp: 200, wallLevel: 2 } as never)
      now += 1000 / 30
      t += 1 / 30
      for (const f of Object.values(files)) f.vider()
      bat.image({ lastSeen: Math.floor(now / 250) * 250, battle: b, stats: {}, buildings: { remparts: { level: 2 } }, tours: 2 } as never, 1 / 30, now)
      const connus = new Set<number>()
      for (const [id, l] of suivis) {
        if (l.f.heros) continue
        const s = vus.get(id) ?? new Set<string>()
        vus.set(id, s.add(l.teinte.join()))
        connus.add(quiPorte(l.teinte))
      }
      for (const k of ['soldat', 'veteran', 'archer', 'acheen', 'pillard']) for (const s of ['', '~']) for (let j = 0; j < files[k + s].n; j++) { const q = quiPorte([0, files[k + s].d[j * 12 + 5]]); if (!connus.has(q)) intrus.add(q) }
    }
  }, 60_000)

  it('chacun est quelqu’un, et le reste jusqu’au bout', () => {
    expect(vus.size).toBeGreaterThan(25)
    for (const [id, s] of vus) expect(s.size, id).toBe(1)
    const l = [...vus.values()].map((s) => quiPorte([...s][0].split(',').map(Number)))
    expect(Math.min(...l)).toBeGreaterThan(0)
    expect(new Set(l).size).toBeGreaterThan(l.length * 0.9)
  })

  it('ce qui part au dessin, de près comme de loin, porte bien l’un d’eux', () => expect([...intrus]).toEqual([]))
})
