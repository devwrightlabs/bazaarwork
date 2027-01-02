/*
 * 4xx client-error allowlist guard.
 *
 * Traces: thrown errors with a 4xx status or statusCode in server/, cloudflare/worker.ts and
 * shared/, including Error subclasses, Object.assign, later property assignments, and helper
 * functions, plus next(...) and Promise.reject(...). Messages are checked against
 * PUBLIC_CLIENT_MESSAGES in shared/apiErrors.ts (and its fixed framework and status messages).
 * Nonliteral messages fail unless listed with a reason in EXEMPTIONS.
 * Self-check: a fixture confirms that the scanner finds these patterns and flags unlisted and
 * nonliteral messages, while ignoring errors without a status and 5xx errors.
 *
 * Does NOT trace: direct res.status(4xx).json(...) responses in Express, Worker json(body, 4xx)
 * responses, or other direct Response / Response.json(...) responses. Review those manually.
 * Also misses: thrown plain objects such as throw { status: 400, message: '...' }, errors created
 * by arbitrary third-party libraries, and code outside the scanned paths (other cloudflare/ files
 * and src/). Helper tracing follows calls by identifier, not calls through object methods.
 * Literal messages are traced only through error factories and helper parameters; named message
 * constants are treated as nonliteral.
 *
 * To add a new message: write a fixed, user-safe string literal with no internal details, use the
 * same literal in the thrown error, and add it to PUBLIC_CLIENT_MESSAGES in shared/apiErrors.ts.
 * Then run NODE_ENV=test tsx --conditions=node test/client-error-allowlist.unit.ts.
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

interface Source { file: string; text: string }
interface Finding {
  file: string
  line: number
  code: string
  status: string
  message: string | null
  expression: string
}
interface Exemption { file: string; code: string; reason: string }

// Nonliteral messages are allowed only for these explicitly reviewed lines.
// Matching the source text keeps exemptions stable when surrounding lines move.
const EXEMPTIONS: Exemption[] = []

const root = fileURLToPath(new URL('..', import.meta.url))
const K = ts.SyntaxKind

function listFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return listFiles(p)
    return /\.(ts|tsx|mts|cts|js|mjs|cjs)$/.test(e.name) && !e.name.endsWith('.d.ts') ? [p] : []
  })
}

function parse(s: Source) {
  return ts.createSourceFile(s.file, s.text, ts.ScriptTarget.Latest, true, s.file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
}

function unwrap(n: ts.Expression): ts.Expression {
  while (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isNonNullExpression(n) ||
    ts.isTypeAssertionExpression(n) || ts.isSatisfiesExpression(n)) n = n.expression
  return n
}

function nameOf(n: ts.Node | undefined): string | undefined {
  if (!n) return undefined
  if (ts.isIdentifier(n) || ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isNumericLiteral(n)) return n.text
  if (ts.isComputedPropertyName(n)) return nameOf(unwrap(n.expression))
  return undefined
}

function readAllowed(text: string): Set<string> {
  const sf = parse({ file: 'shared/apiErrors.ts', text })
  const names = ['PUBLIC_CLIENT_MESSAGES', 'FRAMEWORK_CLIENT_MESSAGES', 'STATUS_CLIENT_MESSAGES']
  const found = new Set<string>()
  const allowed = new Set<string>()
  const visit = (n: ts.Node) => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && names.includes(n.name.text)) {
      found.add(n.name.text)
      const init = n.initializer && unwrap(n.initializer)
      const entries = init && ts.isNewExpression(init) ? init.arguments?.[0] : undefined
      assert.ok(entries && ts.isArrayLiteralExpression(entries), n.name.text + ' must be a static collection')
      for (const entry of entries.elements) {
        const value = n.name.text === 'PUBLIC_CLIENT_MESSAGES' ? entry : ts.isArrayLiteralExpression(entry) ? entry.elements[1] : undefined
        assert.ok(value && (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value)), n.name.text + ' contains a nonliteral message')
        allowed.add(value.text)
      }
    }
    ts.forEachChild(n, visit)
  }
  visit(sf)
  assert.deepEqual([...found].sort(), [...names].sort(), 'Could not read allowed client-error messages')
  return allowed
}

type Fn = ts.FunctionDeclaration | ts.FunctionExpression | ts.ArrowFunction | ts.ConstructorDeclaration
type Cls = ts.ClassDeclaration | ts.ClassExpression
type Value =
  | { kind: 'error'; error: ErrorValue }
  | { kind: 'object'; props: Map<string, Value> }
  | { kind: 'literal'; value: string | number | null }
  | { kind: 'function'; fn: Fn }
  | { kind: 'class'; cls: Cls }
  | { kind: 'unknown'; node?: ts.Node }
interface ErrorValue {
  origin: ts.Node
  status?: Value
  statusCode?: Value
  message?: Value
  messageNode?: ts.Expression
}

function scan(sources: Source[]): { findings: Finding[] } {
  const parsed = sources.map(parse)
  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    allowJs: true,
    noResolve: true,
    noLib: true,
    types: [],
    skipLibCheck: true,
  }
  const virtual = new Map(parsed.map(sf => [resolve(root, sf.fileName), sf]))
  const host: ts.CompilerHost = {
    getSourceFile: file => virtual.get(resolve(file)),
    getDefaultLibFileName: () => '',
    writeFile: () => {},
    getCurrentDirectory: () => root,
    getCanonicalFileName: f => f,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => '\n',
    fileExists: f => virtual.has(resolve(f)),
    readFile: f => virtual.get(resolve(f))?.text,
    resolveModuleNames: (names, containing) => names.map(name => {
      if (!name.startsWith('.')) return undefined
      const base = resolve(dirname(resolve(containing)), name).replace(/\.(js|mjs|cjs)$/, '')
      for (const candidate of [base, base + '.ts', base + '.tsx', base + '.mts', base + '.js', join(base, 'index.ts')]) {
        if (virtual.has(candidate)) return { resolvedFileName: candidate }
      }
      return undefined
    }),
  }
  // Compiler virtual paths must match getSourceFile paths.
  virtual.clear()
  const compilerFiles = parsed.map(sf => {
    const p = resolve(root, sf.fileName)
    const next = ts.createSourceFile(p, sf.text, ts.ScriptTarget.Latest, true, p.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
    virtual.set(p, next)
    return next
  })
  const program = ts.createProgram([...virtual.keys()], options, host)
  const checker = program.getTypeChecker()

  const all: ts.Node[] = []
  for (const sf of compilerFiles) {
    const walk = (n: ts.Node) => { all.push(n); ts.forEachChild(n, walk) }
    walk(sf)
  }

  function symbol(n: ts.Node): ts.Symbol | undefined {
    let s: ts.Symbol | undefined
    if (ts.isShorthandPropertyAssignment(n.parent) && n.parent.name === n) {
      s = checker.getShorthandAssignmentValueSymbol(n.parent)
    } else {
      s = checker.getSymbolAtLocation(n)
    }
    if (s && (s.flags & ts.SymbolFlags.Alias)) {
      try { s = checker.getAliasedSymbol(s) } catch { /* unresolved external import */ }
    }
    return s
  }
  function declaration(n: ts.Node): ts.Declaration | undefined {
    const d = symbol(n)?.declarations
    return d?.find(x => ts.isClassDeclaration(x) || ts.isFunctionDeclaration(x) || ts.isVariableDeclaration(x) || ts.isParameter(x)) ?? d?.[0]
  }

  type Env = Map<ts.Node, () => Value[]>
  interface Mutation { target: ts.Expression; props: { name: string; get: (env: Env, depth: number) => Value[] }[]; node: ts.Node }
  const mutations = new Map<ts.Node, Mutation[]>()
  const tracked = new Set(['status', 'statusCode', 'message'])
  const found = new Map<string, Finding>()
  const unknown = (node?: ts.Node): Value[] => [{ kind: 'unknown', node }]

  function access(n: ts.Expression): { target: ts.Expression; name: string } | undefined {
    const x = unwrap(n)
    if (ts.isPropertyAccessExpression(x)) return { target: x.expression, name: x.name.text }
    if (ts.isElementAccessExpression(x)) {
      const name = nameOf(unwrap(x.argumentExpression))
      if (name) return { target: x.expression, name }
    }
    return undefined
  }
  function literal(values: Value[]): string | number | null | undefined {
    return values.length === 1 && values[0].kind === 'literal' ? values[0].value : undefined
  }

  function declarationOfTarget(n: ts.Expression): ts.Declaration | undefined {
    n = unwrap(n)
    return ts.isIdentifier(n) ? declaration(n) : undefined
  }

  for (const n of all) {
    const add = (target: ts.Expression, props: Mutation['props']) => {
      const d = declarationOfTarget(target)
      if (d && props.length) mutations.set(d, [...(mutations.get(d) ?? []), { target, props, node: n }])
    }
    if (ts.isBinaryExpression(n) && n.operatorToken.kind === K.EqualsToken) {
      const a = access(n.left)
      if (a && tracked.has(a.name)) add(a.target, [{ name: a.name, get: (env, depth) => evaluate(n.right, env, depth + 1) }])
    }
    if (ts.isCallExpression(n) && n.arguments[0]) {
      const call = n.expression.getText()
      if (call === 'Object.assign') {
        for (const arg of n.arguments.slice(1)) {
          const x = unwrap(arg)
          if (ts.isObjectLiteralExpression(x)) {
            const props: Mutation['props'] = []
            for (const p of x.properties) {
              if (ts.isPropertyAssignment(p)) {
                const name = nameOf(p.name)
                if (name && tracked.has(name)) props.push({ name, get: (env, depth) => evaluate(p.initializer, env, depth + 1) })
              } else if (ts.isShorthandPropertyAssignment(p) && tracked.has(p.name.text)) {
                props.push({ name: p.name.text, get: (env, depth) => evaluate(p.name, env, depth + 1) })
              }
            }
            add(n.arguments[0], props)
          } else {
            for (const name of tracked) {
              add(n.arguments[0], [{ name, get: (env, depth) => {
                const out: Value[] = []
                for (const o of evaluate(arg, env, depth + 1)) if (o.kind === 'object' && o.props.has(name)) out.push(o.props.get(name)!)
                return out
              } }])
            }
          }
        }
      } else if (call === 'Object.defineProperty' && n.arguments[1] && n.arguments[2]) {
        const name = nameOf(unwrap(n.arguments[1]))
        const desc = unwrap(n.arguments[2])
        if (name && tracked.has(name) && ts.isObjectLiteralExpression(desc)) {
          const p = desc.properties.find(p => ts.isPropertyAssignment(p) && nameOf(p.name) === 'value') as ts.PropertyAssignment | undefined
          add(n.arguments[0], [{ name, get: (env, depth) => p ? evaluate(p.initializer, env, depth + 1) : unknown(desc) }])
        }
      }
    }
  }

  function one(values: Value[], node?: ts.Node): Value {
    return values.length === 1 ? values[0] : { kind: 'unknown', node }
  }

  function assign(error: ErrorValue, name: string, values: Value[], node?: ts.Expression) {
    if (name === 'status' || name === 'statusCode') error[name] = one(values, node)
    if (name === 'message') {
      error.message = one(values, node)
      error.messageNode = node
    }
  }

  function bind(fn: Fn, args: readonly ts.Expression[], env: Env, depth: number): Env {
    const next: Env = new Map(env)
    fn.parameters.forEach((p, i) => {
      const a = args[i]
      next.set(p, () => {
        if (a) return ts.isSpreadElement(a) ? unknown(a) : evaluate(a, env, depth + 1)
        if (p.initializer) return evaluate(p.initializer, next, depth + 1)
        return [{ kind: 'literal', value: null }]
      })
    })
    return next
  }

  function ownNodes(fn: ts.Node): ts.Node[] {
    const out: ts.Node[] = []
    const walk = (n: ts.Node) => {
      if (n !== fn && ts.isFunctionLike(n)) return
      out.push(n)
      ts.forEachChild(n, walk)
    }
    walk(fn)
    return out
  }

  const builtin = new Set(['Error', 'TypeError', 'RangeError', 'SyntaxError', 'ReferenceError', 'URIError', 'EvalError', 'AggregateError'])

  function setError(error: ErrorValue, n: ts.Node, depth: number, env: Env) {
    if (ts.isBinaryExpression(n) && n.operatorToken.kind === K.EqualsToken) {
      const a = access(n.left)
      if (a && unwrap(a.target).kind === K.ThisKeyword && tracked.has(a.name)) {
        assign(error, a.name, evaluate(n.right, env, depth + 1), n.right)
      }
    }
    if (ts.isCallExpression(n) && n.arguments[0] && unwrap(n.arguments[0]).kind === K.ThisKeyword) {
      const call = n.expression.getText()
      if (call === 'Object.assign') {
        for (const a of n.arguments.slice(1)) assignObject(error, a, env, depth + 1)
      } else if (call === 'Object.defineProperty' && n.arguments[1] && n.arguments[2]) {
        define(error, n.arguments[1], n.arguments[2], env, depth + 1)
      }
    }
  }

  function assignObject(error: ErrorValue, arg: ts.Expression, env: Env, depth: number) {
    for (const obj of evaluate(arg, env, depth + 1)) {
      if (obj.kind !== 'object') continue
      for (const [name, value] of obj.props) {
        if (!tracked.has(name)) continue
        let node = arg
        const x = unwrap(arg)
        if (ts.isObjectLiteralExpression(x)) {
          for (const p of x.properties) {
            if (ts.isPropertyAssignment(p) && nameOf(p.name) === name) node = p.initializer
            if (ts.isShorthandPropertyAssignment(p) && p.name.text === name) node = p.name
          }
        }
        assign(error, name, [value], node)
      }
    }
  }

  function define(error: ErrorValue, key: ts.Expression, desc: ts.Expression, env: Env, depth: number) {
    const name = nameOf(unwrap(key))
    const d = unwrap(desc)
    if (name && tracked.has(name) && ts.isObjectLiteralExpression(d)) {
      const p = d.properties.find(p => ts.isPropertyAssignment(p) && nameOf(p.name) === 'value') as ts.PropertyAssignment | undefined
      assign(error, name, p ? evaluate(p.initializer, env, depth + 1) : unknown(d), p?.initializer ?? d)
    }
  }

  function construct(cls: Cls, args: readonly ts.Expression[], env: Env, origin: ts.Node, depth: number): Value[] {
    if (depth > 40) return []
    const ctor = cls.members.find(ts.isConstructorDeclaration)
    const local = ctor ? bind(ctor, args, env, depth + 1) : new Map(env)
    const nodes = ctor ? ownNodes(ctor) : []
    const sup = nodes.find(n => ts.isCallExpression(n) && n.expression.kind === K.SuperKeyword) as ts.CallExpression | undefined
    const baseArgs = sup ? sup.arguments : ctor ? [] : args
    const heritage = cls.heritageClauses?.find(h => h.token === K.ExtendsKeyword)?.types[0]
    if (!heritage) return []
    const base = evaluate(heritage.expression, local, depth + 1)
    const errors: Value[] = []
    for (const b of base) {
      if (b.kind === 'class') errors.push(...construct(b.cls, baseArgs, local, origin, depth + 1))
    }
    if (!errors.length && builtin.has(nameOf(heritage.expression) ?? '')) {
      const error: ErrorValue = { origin }
      const a = baseArgs[0]
      assign(error, 'message', a ? evaluate(a, local, depth + 1) : [], a)
      errors.push({ kind: 'error', error })
    }
    for (const v of errors) {
      if (v.kind !== 'error') continue
      const e = v.error
      for (const m of cls.members) {
        if (ts.isPropertyDeclaration(m) && m.initializer && !ts.getModifiers(m)?.some(x => x.kind === K.StaticKeyword)) {
          const name = nameOf(m.name)
          if (name && tracked.has(name)) assign(e, name, evaluate(m.initializer, local, depth + 1), m.initializer)
        }
      }
      if (ctor) {
        for (const p of ctor.parameters) {
          const name = nameOf(p.name)
          if (name && tracked.has(name) && ts.getModifiers(p)?.some(m => [K.PublicKeyword, K.PrivateKeyword, K.ProtectedKeyword, K.ReadonlyKeyword].includes(m.kind))) {
            assign(e, name, evaluate(p.name as ts.Expression, local, depth + 1), p.name as ts.Expression)
          }
        }
      }
      for (const n of nodes) setError(e, n, depth + 1, local)
      e.origin = origin
    }
    return errors
  }

  function returnsOf(fn: Fn): ts.Expression[] {
    if (!fn.body) return []
    if (!ts.isBlock(fn.body)) return [fn.body]
    return ownNodes(fn.body).flatMap(n => ts.isReturnStatement(n) && n.expression ? [n.expression] : [])
  }

  const active = new Set<ts.Node>()
  function guarded<T>(n: ts.Node, fallback: T, fn: () => T): T {
    if (active.has(n)) return fallback
    active.add(n)
    try { return fn() } finally { active.delete(n) }
  }

  function evaluate(input: ts.Expression, env: Env = new Map(), depth = 0): Value[] {
    if (depth > 40) return unknown(input)
    const n = unwrap(input)
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return [{ kind: 'literal', value: n.text }]
    if (ts.isNumericLiteral(n)) return [{ kind: 'literal', value: Number(n.text) }]
    if (n.kind === K.NullKeyword) return [{ kind: 'literal', value: null }]
    if (ts.isConditionalExpression(n)) return [...evaluate(n.whenTrue, env, depth + 1), ...evaluate(n.whenFalse, env, depth + 1)]
    if (ts.isArrowFunction(n) || ts.isFunctionExpression(n)) return [{ kind: 'function', fn: n }]
    if (ts.isClassExpression(n)) return [{ kind: 'class', cls: n }]

    if (ts.isObjectLiteralExpression(n)) {
      const props = new Map<string, Value>()
      for (const p of n.properties) {
        if (ts.isPropertyAssignment(p)) {
          const name = nameOf(p.name)
          if (name) props.set(name, one(evaluate(p.initializer, env, depth + 1), p.initializer))
        } else if (ts.isShorthandPropertyAssignment(p)) {
          props.set(p.name.text, one(evaluate(p.name, env, depth + 1), p.name))
        } else if (ts.isSpreadAssignment(p)) {
          for (const o of evaluate(p.expression, env, depth + 1)) if (o.kind === 'object') for (const [name, value] of o.props) props.set(name, value)
        }
      }
      return [{ kind: 'object', props }]
    }

    if (ts.isIdentifier(n)) {
      if (n.text === 'undefined') return [{ kind: 'literal', value: null }]
      const d = declaration(n)
      if (!d) return unknown(n)
      if (env.has(d)) return env.get(d)!()
      if (ts.isClassDeclaration(d) || ts.isClassExpression(d)) return [{ kind: 'class', cls: d }]
      if (ts.isFunctionDeclaration(d)) return [{ kind: 'function', fn: d }]
      if (ts.isVariableDeclaration(d) && d.initializer) {
        return guarded(d, unknown(n), () => {
          const values = evaluate(d.initializer!, env, depth + 1)
          for (const m of mutations.get(d) ?? []) {
            // Preserve status values; evaluate mutations even if the mutation itself refers back.
            for (const v of values) {
              if (v.kind !== 'error') continue
              for (const p of m.props) {
                const next = p.get(env, depth + 1)
                if (next.length) assign(v.error, p.name, next)
              }
            }
          }
          return values
        })
      }
      return unknown(n)
    }

    if (ts.isBinaryExpression(n)) {
      const op = n.operatorToken.kind
      if (op === K.EqualsToken || op === K.CommaToken) return evaluate(n.right, env, depth + 1)
      if (op === K.BarBarToken || op === K.QuestionQuestionToken || op === K.AmpersandAmpersandToken) {
        return [...evaluate(n.left, env, depth + 1), ...evaluate(n.right, env, depth + 1)]
      }
      return unknown(n)
    }

    if (ts.isNewExpression(n) || ts.isCallExpression(n)) {
      const args = n.arguments ?? []
      const call = unwrap(n.expression).getText()
      if (ts.isCallExpression(n) && (call === 'Object.assign' || call === 'Object.defineProperty') && args[0]) {
        const values = evaluate(args[0], env, depth + 1)
        for (const v of values) {
          if (v.kind !== 'error') continue
          if (call === 'Object.assign') for (const a of args.slice(1)) assignObject(v.error, a, env, depth + 1)
          else if (args[1] && args[2]) define(v.error, args[1], args[2], env, depth + 1)
          v.error.origin = n
        }
        return values
      }

      const targets = evaluate(n.expression, env, depth + 1)
      const out: Value[] = []
      for (const t of targets) {
        if (t.kind === 'class' && ts.isNewExpression(n)) out.push(...construct(t.cls, args, env, n, depth + 1))
        else if (t.kind === 'function' && ts.isCallExpression(n)) {
          out.push(...guarded(t.fn, [] as Value[], () => {
            const local = bind(t.fn, args, env, depth + 1)
            return returnsOf(t.fn).flatMap(r => evaluate(r, local, depth + 1))
          }).map(v => {
            if (v.kind === 'error') v.error.origin = n
            return v
          }))
        }
      }
      if (out.length) return out

      const last = call.split('.').pop() ?? call
      if (builtin.has(last)) {
        const error: ErrorValue = { origin: n }
        const a = last === 'AggregateError' ? args[1] : args[0]
        assign(error, 'message', a ? evaluate(a, env, depth + 1) : [], a)
        return [{ kind: 'error', error }]
      }
      // Support common external error helpers, such as http-errors.
      if (['httpError', 'createError', 'createHttpError', 'HttpError'].includes(last) && args[0]) {
        const first = evaluate(args[0], env, depth + 1)
        const second = args[1] ? evaluate(args[1], env, depth + 1) : []
        if (typeof literal(first) === 'number') {
          const e: ErrorValue = { origin: n }
          assign(e, 'status', first)
          assign(e, 'message', second, args[1])
          return [{ kind: 'error', error: e }]
        }
        if (typeof literal(second) === 'number') {
          const e: ErrorValue = { origin: n }
          assign(e, 'status', second)
          assign(e, 'message', first, args[0])
          return [{ kind: 'error', error: e }]
        }
      }
      return unknown(n)
    }
    return unknown(n)
  }

  // Only defer checking when another scanned expression actually calls the helper.
  let callers: Set<ts.Node> | undefined
  function hasInternalCaller(fn: ts.Node): boolean {
    if (!callers) {
      callers = new Set()
      for (const n of all) {
        if (!ts.isCallExpression(n) && !ts.isNewExpression(n)) continue
        const callee = unwrap(n.expression)
        if (!ts.isIdentifier(callee)) continue
        const d = declaration(callee)
        if (!d) continue
        if (ts.isClassDeclaration(d)) {
          for (const m of d.members) if (ts.isConstructorDeclaration(m)) callers.add(m)
        } else if (ts.isFunctionDeclaration(d)) callers.add(d)
        else if (ts.isVariableDeclaration(d) && d.initializer) {
          const init = unwrap(d.initializer)
          if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) callers.add(init)
          if (ts.isClassExpression(init)) for (const m of init.members) if (ts.isConstructorDeclaration(m)) callers.add(m)
        }
      }
    }
    return callers.has(fn)
  }

  // A helper's internal error is checked through each caller that supplies its parameters.
  function dependsOnParameter(e: ErrorValue, site: ts.Node, fn: ts.Node): boolean {
    const parameterSymbols = new Set<ts.Symbol>()
    if (ts.isFunctionLike(fn)) {
      for (const p of fn.parameters) {
        const s = checker.getSymbolAtLocation(p.name)
        if (s) parameterSymbols.add(s)
      }
    }
    const seen = new Set<ts.Node>()
    const walk = (n: ts.Node): boolean => {
      if (ts.isIdentifier(n)) {
        let s = checker.getSymbolAtLocation(n)
        if (ts.isShorthandPropertyAssignment(n.parent) && n.parent.name === n) s = checker.getShorthandAssignmentValueSymbol(n.parent)
        if (s && parameterSymbols.has(s)) return true
        const d = s?.declarations?.[0]
        if (d && ts.isVariableDeclaration(d) && d.initializer && !seen.has(d)) {
          seen.add(d)
          if (walk(d.initializer)) return true
        }
        const list = d && mutations.get(d)
        if (list) {
          for (const m of list) {
            if (!seen.has(m.node)) {
              seen.add(m.node)
              if (walk(m.node)) return true
            }
          }
        }
      }
      let result = false
      ts.forEachChild(n, c => {
        if (!result && !(ts.isPropertyAccessExpression(n) && c === n.name)) result = walk(c)
      })
      return result
    }
    void e
    return walk(site)
  }

  function isClient(e: ErrorValue): boolean {
    const s = e.status
    const effective = !s || (s.kind === 'literal' && s.value === null) ? e.statusCode : s
    if (!effective) return false
    if (effective.kind === 'literal') {
      return typeof effective.value === 'number' && Number.isInteger(effective.value) && effective.value >= 400 && effective.value <= 499
    }
    // An unknown numeric status could be a 4xx error, so require a safe message.
    return true
  }

  function record(values: Value[], site: ts.Expression, env: Env): void {
    for (const v of values) {
      if (v.kind !== 'error' || (!v.error.status && !v.error.statusCode) || !isClient(v.error)) continue
      const e = v.error
      const direct = extractMessage(site, env)
      const message = direct?.value ?? null
      const expression = direct?.expression ?? e.messageNode?.getText() ?? '(no message)'
      let deferred = false
      // Literal messages are always checked here. Dynamic helper messages are checked at helper call sites.
      if (message === null) {
        for (let p: ts.Node | undefined = site.parent; p; p = p.parent) {
          if (ts.isFunctionDeclaration(p) || ts.isFunctionExpression(p) || ts.isArrowFunction(p) || ts.isConstructorDeclaration(p)) {
            const bound = p.parameters.length > 0 && p.parameters.every(param => env.has(param))
            if (!bound && hasInternalCaller(p) && dependsOnParameter(v.error, site, p)) { deferred = true; break }
          }
        }
      }
      if (deferred) continue
      const sf = site.getSourceFile()
      const line = sf.getLineAndCharacterOfPosition(site.getStart()).line + 1
      const file = relative(root, sf.fileName).split('\\').join('/')
      const f: Finding = {
        file,
        line,
        code: sf.text.split(/\r?\n/)[line - 1].trim(),
        status: String(e.status && e.status.kind === 'literal' ? e.status.value : e.statusCode && e.statusCode.kind === 'literal' ? e.statusCode.value : 'dynamic'),
        message,
        expression,
      }
      found.set(file + ':' + site.getStart() + ':' + String(message) + ':' + expression, f)
    }
  }

  // Literal messages are traced only through error factories and helper parameters.
  // Named message constants remain nonliteral and therefore require an exemption.
  type Extracted = { value: string | null; expression: string }
  function messageExpression(n: ts.Expression, env: MessageEnv, depth = 0): MessageValue | undefined {
    if (depth > 30) return undefined
    n = unwrap(n)
    if (ts.isIdentifier(n)) {
      const d = declaration(n)
      if (d && env.has(d)) return env.get(d)
      if (d && ts.isVariableDeclaration(d) && d.initializer) {
        let result = messageExpression(d.initializer, env, depth + 1)
        for (const m of mutations.get(d) ?? []) {
          for (const p of m.props) {
            if (p.name !== 'message') continue
            const node = m.node
            if (ts.isBinaryExpression(node)) result = plainMessage(node.right, env)
            else if (ts.isCallExpression(node) && node.expression.getText() === 'Object.assign') {
              for (const a of node.arguments.slice(1)) {
                const override = objectMessage(a, env, depth + 1)
                if (override) result = override
              }
            } else result = { value: null, expression: node.getText(), isError: true }
          }
        }
        return result
      }
      return undefined
    }
    if (ts.isNewExpression(n) || ts.isCallExpression(n)) {
      const args = n.arguments ?? []
      const call = unwrap(n.expression).getText()
      if (call === 'Object.assign' && args[0]) {
        let result = messageExpression(args[0], env, depth + 1)
        for (const a of args.slice(1)) {
          const override = objectMessage(a, env, depth + 1)
          if (override) result = override
        }
        return result
      }
      if (call === 'Object.defineProperty' && args[0]) {
        const result = messageExpression(args[0], env, depth + 1)
        if (args[1] && nameOf(unwrap(args[1])) === 'message' && args[2]) {
          const desc = unwrap(args[2])
          if (ts.isObjectLiteralExpression(desc)) {
            const p = desc.properties.find(p => ts.isPropertyAssignment(p) && nameOf(p.name) === 'value') as ts.PropertyAssignment | undefined
            if (p) return plainMessage(p.initializer, env)
          }
          return { value: null, expression: n.getText(), isError: true }
        }
        return result
      }
      const target = evaluate(n.expression, new Map(), depth + 1)[0]
      if (target?.kind === 'class') return classMessage(target.cls, args, env, depth + 1)
      if (target?.kind === 'function') {
        const local = bindMessages(target.fn, args, env)
        const returns = returnsOf(target.fn)
        if (returns.length === 1) return messageExpression(returns[0], local, depth + 1)
      }
      const last = call.split('.').pop() ?? call
      if (builtin.has(last)) {
        const a = last === 'AggregateError' ? args[1] : args[0]
        return a ? plainMessage(a, env) : { value: null, expression: '(no message)', isError: true }
      }
      if (['httpError', 'createError', 'createHttpError', 'HttpError'].includes(last) && args[0]) {
        const a = typeof literal(evaluate(args[0])) === 'number' ? args[1] : args[0]
        return a ? plainMessage(a, env) : { value: null, expression: '(no message)', isError: true }
      }
    }
    if (ts.isConditionalExpression(n)) {
      const a = messageExpression(n.whenTrue, env, depth + 1)
      const b = messageExpression(n.whenFalse, env, depth + 1)
      if (a && b && a.value !== null && a.value === b.value) return a
      return { value: null, expression: n.getText(), isError: true }
    }
    return undefined
  }

  interface MessageValue extends Extracted { isError?: boolean }
  type MessageEnv = Map<ts.Node, MessageValue>

  function plainMessage(n: ts.Expression, env: MessageEnv): MessageValue {
    n = unwrap(n)
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return { value: n.text, expression: n.getText(), isError: true }
    if (ts.isIdentifier(n)) {
      const d = declaration(n)
      if (d && env.has(d)) return env.get(d)!
    }
    return { value: null, expression: n.getText(), isError: true }
  }

  function bindMessages(fn: Fn, args: readonly ts.Expression[], env: MessageEnv): MessageEnv {
    const next: MessageEnv = new Map(env)
    fn.parameters.forEach((p, i) => {
      const a = args[i] ?? p.initializer
      if (!a) {
        next.set(p, { value: null, expression: '(no message)' })
      } else if (ts.isSpreadElement(a)) {
        next.set(p, { value: null, expression: a.getText() })
      } else {
        const context = args[i] ? env : next
        const asError = messageExpression(a, context)
        next.set(p, asError ?? plainMessage(a, context))
      }
    })
    return next
  }

  function objectMessage(a: ts.Expression, env: MessageEnv, depth: number): MessageValue | undefined {
    a = unwrap(a)
    if (ts.isIdentifier(a)) {
      const d = declaration(a)
      if (d && ts.isVariableDeclaration(d) && d.initializer && depth < 30) return objectMessage(d.initializer, env, depth + 1)
    }
    if (!ts.isObjectLiteralExpression(a)) return undefined
    let result: MessageValue | undefined
    for (const p of a.properties) {
      if (ts.isPropertyAssignment(p) && nameOf(p.name) === 'message') result = plainMessage(p.initializer, env)
      else if (ts.isShorthandPropertyAssignment(p) && p.name.text === 'message') result = plainMessage(p.name, env)
      else if (ts.isSpreadAssignment(p)) result = objectMessage(p.expression, env, depth + 1) ?? result
    }
    return result
  }

  function classMessage(cls: Cls, args: readonly ts.Expression[], env: MessageEnv, depth: number): MessageValue | undefined {
    if (depth > 30) return undefined
    const ctor = cls.members.find(ts.isConstructorDeclaration)
    const local = ctor ? bindMessages(ctor, args, env) : env
    const nodes = ctor ? ownNodes(ctor) : []
    const sup = nodes.find(n => ts.isCallExpression(n) && n.expression.kind === K.SuperKeyword) as ts.CallExpression | undefined
    const baseArgs = sup ? sup.arguments : ctor ? [] : args
    const heritage = cls.heritageClauses?.find(h => h.token === K.ExtendsKeyword)?.types[0]
    if (!heritage) return undefined
    const base = evaluate(heritage.expression)[0]
    let result: MessageValue | undefined
    if (base?.kind === 'class') result = classMessage(base.cls, baseArgs, local, depth + 1)
    else if (builtin.has(nameOf(heritage.expression) ?? '')) {
      result = baseArgs[0] ? plainMessage(baseArgs[0], local) : { value: null, expression: '(no message)', isError: true }
    }
    for (const m of cls.members) {
      if (ts.isPropertyDeclaration(m) && nameOf(m.name) === 'message' && m.initializer) result = plainMessage(m.initializer, local)
    }
    for (const n of nodes) {
      if (ts.isBinaryExpression(n) && n.operatorToken.kind === K.EqualsToken) {
        const a = access(n.left)
        if (a && unwrap(a.target).kind === K.ThisKeyword && a.name === 'message') result = plainMessage(n.right, local)
      }
    }
    return result
  }

  function extractMessage(site: ts.Expression, _env: Env): Extracted | undefined {
    return messageExpression(site, new Map())
  }
  // Literal arguments of throwing helpers are extracted below.
  function helperMessage(call: ts.CallExpression, thrown: ts.Expression, fn: Fn): Extracted | undefined {
    return messageExpression(thrown, bindMessages(fn, call.arguments, new Map()))
  }

  const helperCalls = new Set<ts.CallExpression>()
  const helperThrow = new Map<ts.CallExpression, { fn: Fn; thrown: ts.Expression[] }>()

  function thrownBy(fn: Fn, seen = new Set<Fn>()): ts.Expression[] {
    if (seen.has(fn)) return []
    seen.add(fn)
    const out: ts.Expression[] = []
    for (const n of ownNodes(fn)) {
      if (ts.isThrowStatement(n) && n.expression) {
        const x = unwrap(n.expression)
        if (ts.isCallExpression(x)) {
          const t = evaluate(x.expression)[0]
          if (t?.kind === 'function') {
            const nested = thrownBy(t.fn, seen)
            if (nested.length) { out.push(x); continue }
          }
        }
        out.push(n.expression)
      }
    }
    return out
  }

  for (const n of all) {
    if (!ts.isCallExpression(n)) continue
    const callee = unwrap(n.expression)
    if (!ts.isIdentifier(callee)) continue
    const d = declaration(callee)
    let fn: Fn | undefined
    if (d && ts.isFunctionDeclaration(d)) fn = d
    if (d && ts.isVariableDeclaration(d) && d.initializer) {
      const init = unwrap(d.initializer)
      if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) fn = init
    }
    if (!fn || !fn.parameters.length) continue
    const thrown = thrownBy(fn).filter(t => dependsOnParameter({ origin: t }, t, fn!))
    if (thrown.length) {
      helperCalls.add(n)
      helperThrow.set(n, { fn, thrown })
    }
  }

  // Record only sink expressions are not enough if an error is passed to another function.
  // Scan every error construction as well as throw, next(), and Promise.reject() sinks.
  const recorded = new Set<ts.Node>()

  function scanSite(site: ts.Expression, env: Env = new Map()) {
    const x = unwrap(site)
    if (ts.isCallExpression(x) && helperCalls.has(x)) return
    const values = evaluate(x, env)
    if (values.some(v => v.kind === 'error' && (v.error.status || v.error.statusCode))) {
      record(values, x, env)
      recorded.add(x)
    }
  }

  for (const n of all) {
    if (ts.isThrowStatement(n) && n.expression) scanSite(n.expression)
    else if (ts.isCallExpression(n)) {
      const call = n.expression.getText()
      if ((call === 'next' || call === 'Promise.reject') && n.arguments[0]) scanSite(n.arguments[0])
    }
    if (ts.isCallExpression(n) && helperThrow.has(n)) {
      const h = helperThrow.get(n)!
      const local = bind(h.fn, n.arguments, new Map(), 0)
      for (const t of h.thrown) {
        // If this call forwards an enclosing helper's parameter, defer to that helper's callers.
        const before = new Map(found)
        const x = unwrap(t)
        let values: Value[]
        let extracted: Extracted | undefined
        if (ts.isCallExpression(x) && helperThrow.has(x)) {
          const nested = helperThrow.get(x)!
          values = []
          const nestedEnv = bind(nested.fn, x.arguments, local, 0)
          const msgEnv = bindMessages(nested.fn, x.arguments, bindMessages(h.fn, n.arguments, new Map()))
          for (const nt of nested.thrown) {
            values.push(...evaluate(nt, nestedEnv))
            extracted ??= messageExpression(nt, msgEnv)
          }
        } else {
          values = evaluate(t, local)
          extracted = helperMessage(n, t, h.fn)
        }
        const recordable = values.filter(v => v.kind === 'error' && isClient(v.error))
        if (!recordable.length) continue
        let deferred = false
        for (let p: ts.Node | undefined = n.parent; p; p = p.parent) {
          if ((ts.isFunctionDeclaration(p) || ts.isFunctionExpression(p) || ts.isArrowFunction(p)) && dependsOnParameter({ origin: n }, n, p)) {
            deferred = true
            break
          }
        }
        if (deferred) continue
        const sf = n.getSourceFile()
        const line = sf.getLineAndCharacterOfPosition(n.getStart()).line + 1
        const file = relative(root, sf.fileName).split('\\').join('/')
        const e = (recordable[0] as { kind: 'error'; error: ErrorValue }).error
        const status = e.status ?? e.statusCode
        const f: Finding = {
          file, line, code: sf.text.split(/\r?\n/)[line - 1].trim(),
          status: String(status?.kind === 'literal' ? status.value : 'dynamic'),
          message: extracted?.value ?? null,
          expression: extracted?.expression ?? t.getText(),
        }
        found.set(file + ':' + n.getStart() + ':' + String(f.message) + ':' + f.expression, f)
        void before
      }
    }
  }

  // Add standalone constructions that are not covered by a surrounding expression.
  for (const n of all) {
    if (!(ts.isNewExpression(n) || ts.isCallExpression(n)) || recorded.has(n)) continue
    if (ts.isCallExpression(n) && helperCalls.has(n)) continue
    let p: ts.Node | undefined = n.parent
    let covered = false
    while (p && !ts.isStatement(p)) {
      if (recorded.has(p)) { covered = true; break }
      p = p.parent
    }
    if (covered) continue
    const values = evaluate(n)
    if (!values.some(v => v.kind === 'error' && (v.error.status || v.error.statusCode))) continue

    // If this creates an error that is mutated later, use the final mutated error.
    if (p && ts.isVariableStatement(p)) {
      let decl: ts.VariableDeclaration | undefined
      let q: ts.Node = n
      while (q.parent && !ts.isVariableDeclaration(q.parent)) q = q.parent
      if (q.parent && ts.isVariableDeclaration(q.parent)) decl = q.parent
      if (decl && ts.isIdentifier(decl.name) && mutations.has(decl)) continue
    }
    scanSite(n)
  }

  // Include standalone mutations of errors, including errors created earlier.
  for (const list of mutations.values()) {
    for (const m of list) {
      if (recorded.has(m.target)) continue
      let parent: ts.Node = m.node
      let covered = false
      while (parent.parent && !ts.isStatement(parent)) {
        parent = parent.parent
        if (recorded.has(parent)) { covered = true; break }
      }
      if (covered) continue
      scanSite(m.target)
      recorded.add(m.node)
    }
  }

  // Coalesce the same error when both its creation and later throw refer to that creation.
  const findings = [...found.values()].sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)
  return { findings }
}

function check(findings: Finding[], allowed: Set<string>, exemptions: Exemption[]) {
  const failures: string[] = []
  const used = new Set<Exemption>()
  let exempted = 0
  for (const f of findings) {
    const where = f.file + ':' + f.line
    if (f.message === null) {
      const ex = exemptions.find(e => e.file === f.file && e.code === f.code && e.reason.trim().length > 0)
      if (ex) { used.add(ex); exempted++; continue }
      failures.push(where + ': thrown 4xx message is not a string literal: ' + f.expression)
    } else if (!allowed.has(f.message)) {
      failures.push(where + ': thrown ' + f.status + ' message is missing from PUBLIC_CLIENT_MESSAGES and fixed client messages: ' + JSON.stringify(f.message))
    }
  }
  for (const e of exemptions) {
    if (!used.has(e)) failures.push(e.file + ': unused or uncommented exemption: ' + e.code)
  }
  return { failures, exempted }
}

const allowed = readAllowed(readFileSync(join(root, 'shared/apiErrors.ts'), 'utf8'))
let passed = 0
function test(name: string, fn: () => void) {
  fn()
  passed++
  console.log('ok - ' + name)
}

test('all thrown 4xx errors use an allowed literal message', () => {
  const paths = [...listFiles(join(root, 'server')), join(root, 'cloudflare/worker.ts'), ...listFiles(join(root, 'shared'))]
  const sources = paths.map(p => ({ file: relative(root, p).split('\\').join('/'), text: readFileSync(p, 'utf8') }))
  const { findings } = scan(sources)
  assert.ok(findings.length > 0, 'The scanner did not find any thrown 4xx errors')
  const result = check(findings, allowed, EXEMPTIONS)
  assert.deepEqual(result.failures, [], result.failures.join('\n'))
  console.log('Allowlist guard covered ' + findings.length + ' thrown 4xx sites (' + new Set(findings.map(f => f.message).filter(x => x !== null)).size + ' unique messages), ' + result.exempted + ' exemptions')
  if (process.env.DEBUG_CLIENT_ERROR_GUARD) console.log(JSON.stringify(findings, null, 2))
})

test('allowlist guard flags unlisted and nonliteral fixture messages', () => {
  const fixture = [
    'class AuthFailure extends Error {',
    '  status: number',
    '  constructor(message: string, status = 401) { super(message); this.status = status }',
    '}',
    'function clientFailure(message: string) { return Object.assign(new Error(message), { statusCode: 403 }) }',
    'function rejectRequest(message: string): never { throw Object.assign(new Error(message), { status: 422 }) }',
    "throw new AuthFailure('Pi authentication failed.', 401)",
    "throw new AuthFailure('Unlisted custom message.')",
    "throw Object.assign(new Error('Unlisted assigned message.'), { status: 400 })",
    "throw Object.assign(new Error('Unlisted statusCode message.'), { statusCode: 409 })",
    "const mutated: any = new Error('Unlisted mutated message.')",
    'mutated.statusCode = 404',
    "throw Object.assign(new Error('Invalid JSON request body.'), { status: 400 })",
    "throw Object.assign(new Error('Not found.'), { status: 404 })",
    "throw new Error('Ordinary error without a status.')",
    "throw Object.assign(new Error('Internal server failure.'), { status: 500 })",
    "throw clientFailure('Unlisted factory message.')",
    "rejectRequest('Unlisted helper message.')",
  ].join('\n')
  const { findings } = scan([{ file: 'fixture.ts', text: fixture }])
  const messages = [...new Set(findings.map(f => f.message))]
  const unlisted = [
    'Unlisted custom message.', 'Unlisted assigned message.', 'Unlisted statusCode message.',
    'Unlisted mutated message.', 'Unlisted factory message.', 'Unlisted helper message.',
  ]
  for (const m of [...unlisted, 'Pi authentication failed.', 'Invalid JSON request body.', 'Not found.']) {
    assert.ok(messages.includes(m), 'Scanner missed fixture message: ' + m + '\n' + JSON.stringify(findings, null, 2))
  }
  assert.ok(!messages.includes('Ordinary error without a status.'))
  assert.ok(!messages.includes('Internal server failure.'))
  const result = check(findings, allowed, [])
  for (const m of unlisted) {
    assert.ok(result.failures.some(f => f.includes(JSON.stringify(m))), 'Unlisted message was not flagged: ' + m)
  }
  assert.ok(result.failures.every(f => f.includes('Unlisted')), result.failures.join('\n'))

  const dynamic = scan([{ file: 'dynamic.ts', text: 'declare const input: string\nthrow Object.assign(new Error(input), { status: 400 })' }]).findings
  assert.ok(dynamic.length > 0)
  assert.ok(check(dynamic, allowed, []).failures.length > 0)
  const exemptions = dynamic.map(f => ({ file: 'dynamic.ts', code: f.code, reason: 'Fixture: demonstrates an explicit exemption.' }))
  assert.deepEqual(check(dynamic, allowed, exemptions).failures, [])

  const templated = scan([{ file: 'template.ts', text: ['declare const input: string', 'throw Object.assign(new Error(' + String.fromCharCode(96) + 'Bad ' + '$' + '{input}' + String.fromCharCode(96) + '), { statusCode: 400 })'].join('\n') }]).findings
  assert.ok(templated.length > 0)
  assert.ok(check(templated, allowed, []).failures.some(f => f.includes('not a string literal')))
})

console.log('\n' + passed + ' client error allowlist tests passed')
