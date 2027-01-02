import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'

// Run the real AuthProvider and API client with a minimal hook host and controlled time.
const root = fileURLToPath(new URL('..', import.meta.url))
const hookHost = `
let hooks = [], cursor = 0, queued = false;
let onChange = null;
let stateHooks = [];
export function observe(fn) { onChange = fn; stateHooks = []; }
export function reset() {
  for (const h of hooks) if (h && h.cleanup) h.cleanup();
  hooks = []; cursor = 0; queued = false;
}
export function createContext() { return { Provider: 'provider' }; }
export function useContext(c) { return c; }
function same(a, b) { return a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i])); }
export function useState(initial) {
  const i = cursor++;
  if (!hooks[i]) {
    const h = { value: typeof initial === 'function' ? initial() : initial };
    h.set = next => {
      h.value = typeof next === 'function' ? next(h.value) : next;
      if (onChange) onChange();
    };
    hooks[i] = h;
  }
  if (!stateHooks.includes(hooks[i])) stateHooks.push(hooks[i]);
  return [hooks[i].value, hooks[i].set];
}
export function visibleUid() {
  const [user, loading, , pending] = stateHooks;
  return user?.value && !loading?.value && !pending?.value ? user.value.piUid : null;
}
export function useRef(initial) {
  const i = cursor++;
  if (!hooks[i]) hooks[i] = { ref: { current: initial } };
  return hooks[i].ref;
}
export function useMemo(fn, deps) {
  const i = cursor++;
  if (!hooks[i] || !same(hooks[i].deps, deps)) hooks[i] = { value: fn(), deps };
  return hooks[i].value;
}
export function useCallback(fn, deps) { return useMemo(() => fn, deps); }
export function useEffect(fn, deps) { queueEffect(fn, deps); }
function queueEffect(fn, deps) {
  const i = cursor++;
  const previous = hooks[i];
  if (!previous || !same(previous.deps, deps)) {
    const h = { deps, cleanup: null, pending: fn, previous };
    hooks[i] = h;
    pending.push(h);
  }
}
let pending = [];
export function render(Provider) {
  cursor = 0;
  const tree = Provider({ children: null });
  const current = pending; pending = [];
  for (const h of current) {
    if (h.previous && h.previous.cleanup) h.previous.cleanup();
    h.cleanup = h.pending() || null;
  }
  return tree.props.value;
}
`

const bundled = await build({
  stdin: {
    contents: `export { AuthProvider } from './src/context/AuthContext.tsx';
export { render, reset, observe, visibleUid } from 'react';
export { getStoredSessionToken } from './src/lib/api.ts';
export { loadSavedSearches } from './src/lib/savedSearches.ts';`,
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'node',
  jsx: 'automatic',
  define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': JSON.stringify('test') },
  plugins: [{
    name: 'hook-host',
    setup(b) {
      b.onResolve({ filter: /^(react|react-dom|react\/jsx-runtime)$/ }, args => ({ path: args.path, namespace: 'hook-host' }));
      b.onLoad({ filter: /.*/, namespace: 'hook-host' }, args => ({
        contents: args.path === 'react' ? hookHost
        : args.path === 'react/jsx-runtime' ? 'export function jsx(type, props) { return { type, props }; } export { jsx as jsxs }; export const Fragment = 0;'
        : 'export function flushSync(fn) { return fn(); }',
        loader: 'js',
      }));
    },
  }],
  logLevel: 'silent',
});

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
  };
}

type Auth = {
  user: { id: string; piUid: string } | null;
  loading: boolean;
  refresh: () => Promise<unknown>;
  authSyncPending: boolean;
  signIn: () => Promise<unknown>;
  signOut: () => Promise<void>;
};
type Call = { path: string; authorization: string | null; credentials?: RequestCredentials };

const alice = { id: 'alice', piUid: 'pi_alice' };
const token = 'alice.test-token';
const flush = async () => { for (let i = 0; i < 8; i++) await new Promise<void>(resolve => setImmediate(resolve)); };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json' },
});

async function setup() {
  const local = memoryStorage();
  const session = memoryStorage();
  const listeners = new Map<string, Set<(event: unknown) => void>>();
  const channels = new Set<Channel>();
  const timers = new Map<number, { at: number; fn: () => void }>();
  const broadcasts: unknown[] = [];
  const calls: Call[] = [];
  const senderStates: (string | null)[] = [];
  let now = 0;
  let timerId = 0;

  class Channel {
    onmessage: ((event: { data: unknown }) => void) | null = null;
    constructor(public name: string) { channels.add(this); }
    postMessage(data: unknown) {
      broadcasts.push(data);
      senderStates.push(local.getItem('bw_session_token'));
    }
    close() { channels.delete(this); }
  }

  const state = {
    unauthorizedStatus: 200,
    cookie: false,
    hold: null as null | (() => Promise<void>),
  };

  const bob = { id: 'bob', piUid: 'pi_bob' };
  const bobToken = 'bob.test-token';
  const responses: (string | null)[] = [];
  const fetchMock = async (input: string, init: RequestInit = {}) => {
    const path = String(input);
    const authorization = new Headers(init.headers).get('Authorization');
    if (path === '/api/auth/pi') return json(200, { user: alice, sessionToken: token, piMode: 'live' });
    if (path === '/api/auth/logout') return json(200, { ok: true });
    assert.equal(path, '/api/auth/me');
    calls.push({ path, authorization, credentials: init.credentials });
    const user = authorization === 'Bearer ' + token ? alice
      : authorization === 'Bearer ' + bobToken ? bob
      : state.cookie ? alice : null;
    responses.push(user?.id ?? null);
    const response = user
      ? json(200, { user, piMode: 'live' })
      : state.unauthorizedStatus === 401
        ? json(401, { error: 'Unauthorized' })
        : json(200, { user: null, piMode: 'live' });
    if (state.hold) {
      const hold = state.hold;
      state.hold = null;
      await hold();
    }
    return response;
  };

  const win: Record<string, unknown> = {
    localStorage: local,
    sessionStorage: session,
    addEventListener(type: string, fn: (event: unknown) => void) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: (event: unknown) => void) { listeners.get(type)?.delete(fn); },
    location: { hostname: 'localhost' },
    Pi: {
      init() {},
      authenticate: async () => ({ accessToken: 'pi-access-token' }),
    },
  };
  win.self = win;
  win.top = win;
  const setFakeTimeout = (fn: () => void, delay = 0) => {
    const id = ++timerId;
    timers.set(id, { at: now + delay, fn });
    return id;
  };
  const clearFakeTimeout = (id: number) => { timers.delete(id); };
  const module = { exports: {} as {
    AuthProvider: unknown;
    render: (provider: unknown) => Auth;
    reset: () => void;
    observe: (fn: () => void) => void;
    visibleUid: () => string | null;
    loadSavedSearches: (uid: string) => { name: string }[];
  } };
  const warnings: unknown[][] = [];
  runInNewContext(bundled.outputFiles[0].text, {
    module, exports: module.exports,
    console: { ...console, warn: (...args: unknown[]) => { warnings.push(args); } }, window: win, localStorage: local, sessionStorage: session,
    navigator: { userAgent: 'test' }, document: { referrer: '' },
    BroadcastChannel: Channel, fetch: fetchMock, Headers, Response,
    setTimeout: setFakeTimeout, clearTimeout: clearFakeTimeout,
  });
  const app = module.exports;
  const visibleHistory: string[][] = [];
  const visible = () => {
    const uid = app.visibleUid();
    return uid ? Array.from(app.loadSavedSearches(uid), item => item.name) : [];
  };
  // React batches the state updates made in one turn into a single render.
  let recording = false;
  app.observe(() => {
    if (recording) return;
    recording = true;
    queueMicrotask(() => {
      recording = false;
      visibleHistory.push(visible());
    });
  });
  let auth = app.render(app.AuthProvider);
  const current = () => {
    auth = app.render(app.AuthProvider);
    return auth;
  };
  await flush();

  let eventId = 0;
  return {
    addTimer: setFakeTimeout,
    local, session, calls, broadcasts, senderStates, state, timers, current, warnings,
    visible, visibleHistory, responses, bobToken,
    remount() {
      app.reset();
      current();
    },
    receive(type: 'signin' | 'signout') {
      const sender = new Channel('bazaarwork_auth');
      for (const ch of [...channels]) {
        if (ch !== sender && ch.onmessage) {
          ch.onmessage({ data: { type, id: 'event-' + (++eventId), user: { id: 'forged' } } });
        }
      }
      sender.close();
    },
    storage(key: string, newValue: string | null) {
      if (newValue === null) local.removeItem(key); else local.setItem(key, newValue);
      for (const fn of [...(listeners.get('storage') ?? [])]) fn({ key, newValue, storageArea: local });
    },
    async advance(ms: number) {
      const end = now + ms;
      await flush();
      for (;;) {
        const next = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        now = next[1].at;
        timers.delete(next[0]);
        next[1].fn();
        await flush();
      }
      now = end;
      await flush();
    },
    async close() {
      app.reset();
      await flush();
    },
  };
}

type Fixture = Awaited<ReturnType<typeof setup>>;

let passed = 0;
type Fixture = Awaited<ReturnType<typeof setup>>;
async function test(name: string, fn: (f: Fixture) => Promise<void>) {
  const f = await setup();
  try {
    await fn(f);
    passed++;
    console.log('ok - ' + name);
  } finally {
    await f.close();
  }
}

const aliceSearch = 'Alice private search';
const bobSearch = 'Bob private search';

async function startAsAlice(f: Fixture, storage: 'local' | 'fallback' | 'cookie') {
  const save = (uid: string, name: string) => f.local.setItem('bazaarwork_saved_searches_v2:' + uid, JSON.stringify([{
    id: uid, name, query: uid, category: '', minBudget: 0, maxBudget: 500,
    sort: 'relevance', savedAt: new Date().toISOString(), lastCheckedAt: new Date().toISOString(),
  }]));
  save('pi_alice', aliceSearch);
  save('pi_bob', bobSearch);
  if (storage === 'local') f.local.setItem('bw_session_token', token);
  if (storage === 'fallback') f.session.setItem('bw_session_token', token);
  if (storage === 'cookie') f.state.cookie = true;
  await f.current().refresh();
  await flush();
  assert.deepEqual(f.visible(), [aliceSearch]);
  f.calls.length = 0;
  f.responses.length = 0;
  f.visibleHistory.length = 0;
}

function assertAliceNeverRestored(f: Fixture) {
  for (const shown of f.visibleHistory) {
    assert.equal(shown.includes(aliceSearch), false, 'Alice saved searches reappeared: ' + JSON.stringify(f.visibleHistory));
  }
}

for (const storage of ['local', 'fallback', 'cookie'] as const) {
  await test('direct account switch never restores previous saved searches (' + storage + ' credential)', async f => {
    await startAsAlice(f, storage);
    f.receive('signin');
    assert.deepEqual(f.visible(), []);
    await flush();
    assert.deepEqual(f.responses, storage === 'fallback' ? [null] : ['alice']);

    f.addTimer(() => { f.local.setItem('bw_session_token', f.bobToken); }, 350);

    await f.advance(349);
    assertAliceNeverRestored(f);
    assert.deepEqual(f.visible(), []);
    await f.advance(2000);
    assert.equal(f.responses[0], storage === 'fallback' ? null : 'alice');
    assert.equal(f.responses.at(-1), 'bob');
    assert.deepEqual(f.visible(), [bobSearch]);
    assertAliceNeverRestored(f);
  });
}

await test('out-of-order response from before the account switch cannot restore previous searches', async f => {
  await startAsAlice(f, 'local');
  let release!: () => void;
  f.state.hold = () => new Promise<void>(resolve => { release = resolve; });
  const oldRefresh = f.current().refresh();
  await flush();

  f.receive('signin');
  assert.deepEqual(f.visible(), []);
  await flush();
  f.addTimer(() => f.local.setItem('bw_session_token', f.bobToken), 350);
  await f.advance(100);
  release();
  await oldRefresh;
  await flush();
  assertAliceNeverRestored(f);

  await f.advance(2000);
  assert.deepEqual(f.visible(), [bobSearch]);
  assertAliceNeverRestored(f);
});

await test('out-of-order responses from successive account switches are discarded', async f => {
  await startAsAlice(f, 'local');
  let release!: () => void;
  f.state.hold = () => new Promise<void>(resolve => { release = resolve; });
  f.receive('signin');
  await flush();

  f.local.setItem('bw_session_token', f.bobToken);
  f.receive('signin');
  await flush();
  assert.deepEqual(f.visible(), [bobSearch]);

  release();
  await flush();
  assert.deepEqual(f.visible(), [bobSearch]);
  assertAliceNeverRestored(f);
});

await test('response requested with previous credentials is dropped when credentials changed in flight', async f => {
  await startAsAlice(f, 'local');
  let release!: () => void;
  f.state.hold = () => new Promise<void>(resolve => { release = resolve; });
  const pending = f.current().refresh();
  await flush();
  f.local.setItem('bw_session_token', f.bobToken);
  release();
  await pending;
  await flush();
  assert.deepEqual(f.responses, ['alice', 'bob']);
  assert.deepEqual(f.visible(), [bobSearch]);
  assertAliceNeverRestored(f);
});

console.log('\n' + passed + ' cross-tab account switch tests passed');
