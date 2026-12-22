import type { MeteoId, SaisonId } from '../game/saisons'
import { borne, lisse, mix, mix3, mul, norm, type V3 } from './maths'
import type { Ambiance } from './moteur'

/*
 * L'heure, la saison et le temps qu'il fait, traduits en lumière. Les phases
 * sont celles de Terrain.tsx : aube jusqu'à 0,08, jour jusqu'à 0,55, crépuscule
 * jusqu'à 0,68, puis la nuit.
 */
type Cle = { p: number; el: number; lum: V3; zen: V3; hor: V3; nuit: number }
const CLES: Cle[] = [
  { p: 0, el: 3, lum: [2.8, 1.55, 0.8], zen: [0.1, 0.17, 0.38], hor: [0.76, 0.46, 0.33], nuit: 0.45 },
  { p: 0.08, el: 12, lum: [5, 2.95, 1.3], zen: [0.13, 0.25, 0.46], hor: [0.94, 0.64, 0.4], nuit: 0 },
  { p: 0.2, el: 33, lum: [4.7, 3.6, 2.3], zen: [0.075, 0.21, 0.49], hor: [0.55, 0.6, 0.62], nuit: 0 },
  { p: 0.34, el: 43, lum: [4.7, 3.8, 2.6], zen: [0.06, 0.195, 0.5], hor: [0.46, 0.56, 0.66], nuit: 0 },
  { p: 0.47, el: 21, lum: [5.1, 3.35, 1.62], zen: [0.11, 0.22, 0.43], hor: [0.86, 0.66, 0.45], nuit: 0 },
  { p: 0.58, el: 9, lum: [5, 2.7, 1.05], zen: [0.14, 0.19, 0.35], hor: [1.02, 0.58, 0.3], nuit: 0.06 },
  { p: 0.64, el: 3, lum: [2.6, 1.25, 0.56], zen: [0.08, 0.115, 0.29], hor: [0.78, 0.37, 0.23], nuit: 0.55 },
  { p: 0.69, el: -3, lum: [0.12, 0.12, 0.2], zen: [0.022, 0.036, 0.11], hor: [0.2, 0.12, 0.16], nuit: 0.95 },
  { p: 0.75, el: -9, lum: [0.3, 0.42, 0.72], zen: [0.007, 0.016, 0.05], hor: [0.028, 0.05, 0.105], nuit: 1 },
  { p: 0.94, el: -9, lum: [0.3, 0.42, 0.72], zen: [0.007, 0.016, 0.05], hor: [0.028, 0.05, 0.105], nuit: 1 },
  { p: 1, el: 3, lum: [2.8, 1.55, 0.8], zen: [0.1, 0.17, 0.38], hor: [0.76, 0.46, 0.33], nuit: 0.45 },
]

const HERBE: Record<SaisonId, [V3, V3]> = {
  printemps: [[0.1, 0.185, 0.026], [0.22, 0.285, 0.05]],
  ete: [[0.15, 0.185, 0.04], [0.34, 0.29, 0.095]],
  automne: [[0.16, 0.13, 0.04], [0.29, 0.2, 0.075]],
  hiver: [[0.115, 0.125, 0.06], [0.2, 0.185, 0.1]],
}

export function ambianceDe(phase: number, saison: SaisonId, meteo: MeteoId): Ambiance {
  let i = 0
  while (i < CLES.length - 2 && phase >= CLES[i + 1].p) i++
  const a = CLES[i]
  const b = CLES[i + 1]
  const t = lisse(0, 1, borne((phase - a.p) / (b.p - a.p), 0, 1))
  const el = (mix(a.el, b.el, t) * (saison === 'hiver' ? 0.78 : 1) * Math.PI) / 180
  const nuit = mix(a.nuit, b.nuit, t)
  let lum = mix3(a.lum, b.lum, t)
  let zen = mix3(a.zen, b.zen, t)
  let hor = mix3(a.hor, b.hor, t)

  // le soleil passe par le sud : levant à droite de la carte, couchant à gauche
  const lune = phase > 0.68 && phase < 0.975
  const az = lune ? 2.35 : mix(0.35, 3.0, borne(phase / 0.66, 0, 1))
  const e = lune ? 0.72 : Math.max(el, 0.045)
  const astre = norm([Math.cos(az) * Math.cos(e), Math.sin(e), Math.sin(az) * Math.cos(e)])
  // la lune relaie le soleil quand plus rien n'éclaire : on éteint avant d'échanger
  lum = mul(lum, lune ? lisse(0.68, 0.74, phase) * lisse(0.975, 0.94, phase) : phase > 0.9 ? lisse(0.975, 1, phase) : lisse(0.68, 0.655, phase))

  const couvert = { clair: 0, canicule: 0, brume: 0.55, pluie: 0.85, orage: 1, neige: 0.75 }[meteo]
  const g = (hor[0] + hor[1] + hor[2]) / 3
  const gris: V3 = meteo === 'neige' ? [g * 0.74, g * 0.87, g * 1.02] : [g * 0.82, g * 0.87, g * 0.93]
  const noir = meteo === 'orage' ? 0.45 : meteo === 'pluie' ? 0.66 : 0.95
  hor = mix3(hor, mul(gris, noir), couvert * 0.92)
  zen = mix3(zen, mul(gris, noir * 0.62), couvert * 0.92)
  // sous les nuages, plus de miel : la lumière se diffuse et blanchit
  const blanc = (lum[0] + lum[1] + lum[2]) / 3
  lum = mix3(lum, [blanc, blanc, blanc * 1.03], couvert * 0.7)
  lum = mul(lum, 1 - couvert * (meteo === 'neige' ? 0.62 : 0.78))
  if (meteo === 'canicule') {
    hor = mix3(hor, [0.95, 0.82, 0.6], 0.4 * (1 - nuit))
    lum = mul(lum, 1.08)
  }

  const [hA, hB] = HERBE[saison]
  const neige = saison === 'hiver' ? (meteo === 'neige' ? 1 : 0.8) : meteo === 'neige' ? 0.7 : 0
  // soleil bas : l'ombre ne voit plus que le bleu du zénith, sinon herbe et pierre virent au même orange
  const bas = lune ? 0 : lisse(24, 8, (el * 180) / Math.PI) * (1 - couvert)
  const ambHaut = mix3(mix3(zen, hor, 0.42), [zen[0] * 1.5 + hor[0] * 0.1, zen[1] * 1.5 + hor[1] * 0.09, zen[2] * 1.12 + hor[2] * 0.05], bas)
  const rebond = neige > 0.3 ? 0.34 : 0.15
  const renvoi = rebond * (1 - bas * 0.6) // un sol rasé par la lumière en renvoie peu
  return {
    astre,
    lumiere: lum,
    zenith: zen,
    horizon: hor,
    ambHaut: mul(ambHaut, 1.45 + nuit * 0.1),
    ambBas: [
      ambHaut[0] * 0.68 + lum[0] * renvoi * 0.62,
      ambHaut[1] * 0.68 + lum[1] * renvoi * 0.53,
      ambHaut[2] * 0.68 + lum[2] * renvoi * 0.42,
    ],
    nuit,
    couvert,
    brume: { clair: 0.0019, canicule: 0.003, brume: 0.0105, pluie: 0.0042, orage: 0.0046, neige: 0.0046 }[meteo],
    neige,
    mouille: meteo === 'pluie' || meteo === 'orage' ? 1 : 0,
    sec: saison === 'ete' ? 1 : saison === 'automne' ? 0.75 : saison === 'hiver' ? 0.5 : 0.25,
    herbeA: hA,
    herbeB: hB,
    expo: mix(0.54, 1.12, nuit) * (1 + couvert * 0.18),
    chute: meteo === 'neige' ? 2 : meteo === 'pluie' || meteo === 'orage' ? 1 : 0,
    dor: lune ? 0 : lisse(30, 11, (el * 180) / Math.PI) * (1 - nuit) * (1 - couvert),
    vent: { clair: 1, canicule: 0.5, brume: 0.35, pluie: 1.7, orage: 2.8, neige: 1.2 }[meteo],
  }
}
