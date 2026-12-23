/** un nombre comme on l'écrit en français : 3.3 → « 3,3 » */
export const dec = (n: number, chiffres = 1): string => n.toFixed(chiffres).replace('.', ',')

/** le français met une espace devant « ! » et dans les guillemets : elle ne doit pas s'ouvrir en bout de ligne */
export const lie = (texte: string) => texte.replace(/ ([!?:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0')
