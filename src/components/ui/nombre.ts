/** un nombre comme on l'écrit en français : 3.3 → « 3,3 » */
export const dec = (n: number, chiffres = 1): string => n.toFixed(chiffres).replace('.', ',')
