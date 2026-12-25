/*
 * LIRE LE SHADER SANS CARTE. Les gestes vivent dans le shader de sommets (animation.ts) :
 * pour vérifier qu'un coude ne se verrouille pas ou qu'un fer arrive bien où il faut, on
 * ne recopie pas ses formules, on les exécute. Ce fichier traduit en JavaScript le peu de
 * GLSL dont elles se servent. Il ne sert qu'aux essais : le jeu ne l'importe jamais.
 */
type Val = number | boolean | number[] | Mat | { [k: string]: Val }
export class Mat {
  constructor(public c: number[][]) {}
}
const vec = (n: number) => (...a: Val[]): number[] => {
  if (a.length === 1 && typeof a[0] === 'number') return new Array(n).fill(a[0])
  const l: number[] = []
  for (const v of a) Array.isArray(v) ? l.push(...v) : l.push(+(v as number))
  return l.slice(0, n)
}
const mat = (n: number) => (...a: Val[]): Mat => {
  if (a.length === 1 && a[0] instanceof Mat) return new Mat(a[0].c.slice(0, n).map((q) => q.slice(0, n)))
  if (a.length === 1) return new Mat(Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? +(a[0] as number) : 0))))
  const l: number[] = []
  for (const v of a) Array.isArray(v) ? l.push(...v) : l.push(+(v as number))
  return new Mat(Array.from({ length: n }, (_, i) => l.slice(i * n, i * n + n)))
}
const un = (f: (x: number) => number) => (a: Val): Val => (Array.isArray(a) ? a.map(f) : f(+(a as number)))
/** terme à terme, le nombre seul valant pour tous */
const tous = (f: (...x: number[]) => number) => (...a: Val[]): Val => {
  const v = a.find(Array.isArray) as number[] | undefined
  if (!v) return f(...(a as number[]))
  return v.map((_, i) => f(...a.map((q) => (Array.isArray(q) ? q[i] : +(q as number)))))
}
const bin = (f: (x: number, y: number) => number) => (a: Val, b: Val): Val => {
  if (a instanceof Mat) return new Mat(a.c.map((q, i) => q.map((x, j) => f(x, b instanceof Mat ? b.c[i][j] : (b as number)))))
  if (Array.isArray(a)) return Array.isArray(b) ? a.map((x, i) => f(x, b[i])) : a.map((x) => f(x, b as number))
  return Array.isArray(b) ? b.map((y) => f(a as number, y)) : f(a as number, b as number)
}
const mxv = (m: Mat, v: number[]) => v.map((_, i) => m.c.reduce((s, q, j) => s + q[i] * v[j], 0))
const fois = bin((x, y) => x * y)
const dot = (a: number[], b: number[]) => (Array.isArray(a) ? a.reduce((s, x, i) => s + x * b[i], 0) : a * (b as unknown as number))
const long = (a: Val) => (Array.isArray(a) ? Math.sqrt(dot(a, a)) : Math.abs(a as number))
const marche = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const RT = {
  add: bin((x, y) => x + y),
  sub: bin((x, y) => x - y),
  div: bin((x, y) => x / y),
  mul: (a: Val, b: Val): Val => {
    if (a instanceof Mat && b instanceof Mat) return new Mat(b.c.map((q) => mxv(a, q)))
    if (a instanceof Mat && Array.isArray(b)) return mxv(a, b)
    if (Array.isArray(a) && b instanceof Mat) return b.c.map((q) => dot(a, q))
    return fois(a, b)
  },
  neg: un((x) => -x),
  /** une valeur, pas une référence : en GLSL, affecter recopie */
  cp: (v: Val): Val => (Array.isArray(v) ? v.slice() : v instanceof Mat ? v : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, q]) => [k, RT.cp(q)])) : v),
  sw: (v: number[], i: number[]): Val => i.map((k) => v[k]),
  poser: (v: number[], i: number[], q: Val): number[] => {
    const r = v.slice()
    i.forEach((k, j) => (r[k] = Array.isArray(q) ? q[j] : +(q as number)))
    return r
  },
  vec2: vec(2), vec3: vec(3), vec4: vec(4), mat2: mat(2), mat3: mat(3),
  float: (x: Val) => +(x as number), int: (x: Val) => Math.trunc(+(x as number)), bool: (x: Val) => !!x,
  sin: un(Math.sin), cos: un(Math.cos), abs: un(Math.abs), floor: un(Math.floor), sqrt: un(Math.sqrt), exp: un(Math.exp), exp2: un((x) => 2 ** x), sign: un(Math.sign), acos: un(Math.acos), asin: un(Math.asin), fract: un((x) => x - Math.floor(x)),
  tan: un(Math.tan), log: un(Math.log),
  atan: (a: number, b?: number) => (b === undefined ? Math.atan(a) : Math.atan2(a, b)),
  min: tous(Math.min), max: tous(Math.max), pow: tous(Math.pow), mod: tous((x, y) => x - y * Math.floor(x / y)), step: tous((e, x) => (x < e ? 0 : 1)),
  clamp: tous((x, a, b) => Math.min(b, Math.max(a, x))), smoothstep: tous(marche), mix: tous((a, b, t) => a + (b - a) * t),
  dot, length: long, distance: (a: Val, b: Val) => long(RT.sub(a, b)), normalize: (a: number[]) => { const l = long(a); return a.map((x) => x / l) },
  cross: (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  transpose: (m: Mat) => new Mat(m.c.map((_, i) => m.c.map((q) => q[i]))),
}
const SCALAIRES = new Set(['float', 'int', 'bool'])
const TYPES = new Set(['void', 'float', 'int', 'bool', 'vec2', 'vec3', 'vec4', 'mat2', 'mat3'])
const VERS_FLOAT = new Set(['dot', 'length', 'distance', 'float', 'atan'])
interface E {
  js: string
  t: string
  /** écrit une valeur ici, si c'en est l'endroit */
  met?: (v: string) => string
}
interface Fonction {
  t: string
  p: { t: string; sort: boolean }[]
}

/** le code compilé : `lire` et `ecrire` ses variables globales, `appeler` ses fonctions */
export interface Programme {
  lire: (k: string) => Val
  ecrire: (k: string, v: Val) => void
  /** rend la valeur, puis ce qu'ont reçu les paramètres `out` et `inout` */
  appeler: (f: string, ...a: Val[]) => Val[]
}

export function traduire(source: string): Programme {
  const jetons = source.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/layout\([^)]*\)/g, '').match(/[A-Za-z_]\w*|\d*\.?\d+(?:e[-+]?\d+)?\.?u?|\+\+|--|[-+*/]=|[<>=!]=|&&|\|\||[^\s]/g)!
  let i = 0
  const structs: Record<string, [string, string][]> = {}
  const fonctions: Record<string, Fonction> = {}
  const portees: Record<string, string>[] = [{}]
  const globales: string[] = []
  const la = (k = 0) => jetons[i + k]
  const prendre = (s?: string) => {
    if (s !== undefined && jetons[i] !== s) throw new Error(`attendu « ${s} », lu « ${jetons.slice(i - 6, i + 6).join(' ')} »`)
    return jetons[i++]
  }
  const si = (s: string) => jetons[i] === s && !!++i
  const estType = (s: string) => TYPES.has(s) || s in structs
  const typeDe = (n: string) => {
    for (let k = portees.length - 1; k >= 0; k--) if (n in portees[k]) return portees[k][n]
    throw new Error(`inconnu : ${n}`)
  }
  const defaut = (t: string): string => (t === 'bool' ? 'false' : SCALAIRES.has(t) ? '0' : t in structs ? `({${structs[t].map(([q, n]) => `${n}:${defaut(q)}`).join()}})` : `RT.${t}(0)`)
  const NIV = [['||'], ['&&'], ['==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/']]
  const OPS: Record<string, string> = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div' }

  const calcul = (o: string, a: E, b: E): E => {
    if (SCALAIRES.has(a.t) && SCALAIRES.has(b.t)) return { js: `(${a.js}${o}${b.js})`, t: 'float' }
    const t = o === '*' && a.t.startsWith('mat') ? (b.t === 'float' || b.t === 'int' ? a.t : b.t) : SCALAIRES.has(a.t) ? b.t : a.t
    return { js: `RT.${OPS[o]}(${a.js},${b.js})`, t }
  }
  const expression = (): E => {
    const a = ternaire()
    const o = la()
    if (!/^([-+*/]?=)$/.test(o)) return a
    i++
    const b = expression()
    const v = o === '=' ? b : calcul(o[0], a, b)
    if (!a.met) throw new Error(`on n'écrit pas dans ${a.js}`)
    return { js: a.met(SCALAIRES.has(v.t) ? v.js : `RT.cp(${v.js})`), t: a.t }
  }
  const ternaire = (): E => {
    const c = binaire(0)
    if (!si('?')) return c
    const a = expression()
    prendre(':')
    const b = expression()
    return { js: `(${c.js}?${a.js}:${b.js})`, t: a.t }
  }
  const binaire = (n: number): E => {
    if (n === NIV.length) return unaire()
    let a = binaire(n + 1)
    while (NIV[n].includes(la())) {
      const o = prendre()
      const b = binaire(n + 1)
      a = n < 4 ? { js: `(${a.js}${o === '==' ? '===' : o === '!=' ? '!==' : o}${b.js})`, t: 'bool' } : calcul(o, a, b)
    }
    return a
  }
  const unaire = (): E => {
    if (si('-')) {
      const a = unaire()
      return { js: SCALAIRES.has(a.t) ? `(-${a.js})` : `RT.neg(${a.js})`, t: a.t }
    }
    if (si('+')) return unaire()
    if (si('!')) return { js: `(!${unaire().js})`, t: 'bool' }
    if (la() === '++' || la() === '--') {
      const o = prendre()
      return { js: `(${o}${unaire().js})`, t: 'int' }
    }
    return suffixes(primaire())
  }
  const suffixes = (a: E): E => {
    for (;;) {
      if (si('.')) {
        const n = prendre()
        const de = a
        const champ = structs[a.t]?.find(([, k]) => k === n)
        if (champ) {
          a = { js: `${de.js}.${n}`, t: champ[0], met: (v) => `(${de.js}.${n}=${v})` }
          continue
        }
        const ix = [...n].map((c) => Math.max('xyzw'.indexOf(c), 'rgba'.indexOf(c)))
        a = ix.length === 1 ? { js: `${de.js}[${ix[0]}]`, t: 'float', met: (v) => `(${de.js}[${ix[0]}]=${v})` } : { js: `RT.sw(${de.js},[${ix}])`, t: `vec${ix.length}`, met: de.met && ((v) => de.met!(`RT.poser(${de.js},[${ix}],${v})`)) }
      } else if (la() === '++' || la() === '--') a = { js: `(${a.js}${prendre()})`, t: a.t }
      else return a
    }
  }
  const primaire = (): E => {
    if (si('(')) {
      const a = expression()
      prendre(')')
      return { js: `(${a.js})`, t: a.t }
    }
    const n = prendre()
    if (/^[\d.]/.test(n)) return { js: `${parseFloat(n)}`, t: 'float' }
    if (n === 'true' || n === 'false') return { js: n, t: 'bool' }
    if (la() !== '(') return { js: `$${n}`, t: typeDe(n), met: (v) => `($${n}=${v})` }
    prendre('(')
    const a: E[] = []
    while (!si(')')) {
      a.push(expression())
      si(',')
    }
    if (n in structs) return { js: `({${structs[n].map(([, k], j) => `${k}:RT.cp(${a[j].js})`).join()}})`, t: n }
    const f = fonctions[n]
    if (f) {
      const args = a.map((q) => (SCALAIRES.has(q.t) ? q.js : `RT.cp(${q.js})`)).join()
      const sorties = f.p.flatMap((q, j) => (q.sort ? [j] : []))
      return { js: sorties.length ? `(R=f_${n}(${args}),${sorties.map((j, k) => a[j].met!(`R[${k + 1}]`)).join()},R[0])` : `f_${n}(${args})[0]`, t: f.t }
    }
    if (!(n in RT)) throw new Error(`fonction inconnue : ${n}`)
    const t = TYPES.has(n) ? n : VERS_FLOAT.has(n) ? 'float' : (a.find((q) => !SCALAIRES.has(q.t))?.t ?? 'float')
    return { js: `RT.${n}(${a.map((q) => q.js).join()})`, t }
  }
  const declaration = (global = false): string => {
    const t = prendre()
    const l: string[] = []
    do {
      const n = prendre()
      const v = si('=') ? expression() : null
      portees[portees.length - 1][n] = t
      if (global) globales.push(n)
      l.push(`$${n}=${v ? (SCALAIRES.has(v.t) ? v.js : `RT.cp(${v.js})`) : defaut(t)}`)
    } while (si(','))
    prendre(';')
    return `let ${l.join()};`
  }
  const bloc = (): string => {
    prendre('{')
    portees.push({})
    let s = '{'
    while (!si('}')) s += instruction()
    portees.pop()
    return s + '}'
  }
  let sorties: string[] = []
  const instruction = (): string => {
    if (la() === '{') return bloc()
    if (si(';')) return ';'
    if (si('if')) {
      prendre('(')
      const c = expression()
      prendre(')')
      const a = instruction()
      return `if(${c.js}){${a}}${si('else') ? `else{${instruction()}}` : ''}`
    }
    if (si('for')) {
      prendre('(')
      portees.push({})
      const a = declaration()
      const c = expression()
      prendre(';')
      const p = expression()
      prendre(')')
      const s = `for(${a}${c.js};${p.js}){${instruction()}}`
      portees.pop()
      return s
    }
    if (si('return')) {
      const v = la() === ';' ? null : expression()
      prendre(';')
      return `return [${v ? (SCALAIRES.has(v.t) ? v.js : `RT.cp(${v.js})`) : '0'}${sorties.map((k) => `,$${k}`).join('')}];`
    }
    if (la() === 'const') i++
    if (estType(la()) && /^[A-Za-z_]/.test(la(1))) return declaration()
    let s = expression().js
    while (si(',')) s += `,${expression().js}`
    prendre(';')
    return `${s};`
  }

  let js = 'let R;'
  while (i < jetons.length) {
    if (si('struct')) {
      const n = prendre()
      const champs: [string, string][] = []
      prendre('{')
      while (!si('}')) {
        const t = prendre()
        do champs.push([t, prendre()])
        while (si(','))
        prendre(';')
      }
      prendre(';')
      structs[n] = champs
      continue
    }
    while (['in', 'uniform', 'const', 'out', 'flat', 'highp'].includes(la())) i++
    if (la(2) !== '(') {
      js += declaration(true)
      continue
    }
    const t = prendre()
    const n = prendre()
    prendre('(')
    const p: { t: string; sort: boolean; n: string }[] = []
    while (!si(')')) {
      const q = ['in', 'out', 'inout'].includes(la()) ? prendre() : 'in'
      p.push({ t: prendre(), n: prendre(), sort: q !== 'in' })
      si(',')
    }
    fonctions[n] = { t, p }
    portees.push(Object.fromEntries(p.map((q) => [q.n, q.t])))
    sorties = p.filter((q) => q.sort).map((q) => q.n)
    js += `function f_${n}(${p.map((q) => `$${q.n}`).join()}){${bloc()}return [0${sorties.map((k) => `,$${k}`).join('')}]}`
    portees.pop()
  }
  js += `return {lire:(k)=>L[k](),ecrire:(k,v)=>E[k](v),appeler:(f,...a)=>F[f](...a)};`
  const tables = `const L={${globales.map((k) => `${k}:()=>$${k}`).join()}},E={${globales.map((k) => `${k}:(v)=>{$${k}=v}`).join()}},F={${Object.keys(fonctions).map((k) => `${k}:f_${k}`).join()}};`
  return new Function('RT', js.replace(/return \{lire:/, `${tables}return {lire:`))(RT) as Programme
}
