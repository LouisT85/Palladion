/**
 * Un entier d'un shader de pixels tient sur 16 bits tant qu'on ne dit rien : c'est la norme, et les téléphones
 * la suivent à la lettre. Un PC calcule toujours sur 32 et ne montre donc jamais la faute. Le sol s'y est
 * perdu une fois, noir partout où une coordonnée était négative (Adreno 830, décembre 2026) : le moteur le dit
 * désormais lui-même, en tête de chaque programme.
 */
export const enEntiers = (src: string): string => src.replace(/^#version 300 es[^\n]*\n/, (v) => `${v}precision highp int;\n`)
