import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'

// Run the real AuthProvider and API client with a minimal hook host and controlled time.
const root = fileURLToPath(new URL('..', import.meta.url))
const hookHost = `
let hooks = [], cursor = 0, queued = false;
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
    h.set = next => { h.value = typeof next === 'function' ? next(h.value) : next; };
    hooks[i] = h;
  }
  return [hooks[i].value, hooks[i].set];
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
export { render, reset } from 'react';
export { getStoredSessionToken } from './src/lib/api.ts';`,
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
  user: { id: string } | null;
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

  const fetchMock = async (input: string, init: RequestInit = {}) => {
    const path = String(input);
    const authorization = new Headers(init.headers).get('Authorization');
    if (path === '/api/auth/pi') return json(200, { user: alice, sessionToken: token, piMode: 'live' });
    if (path === '/api/auth/logout') return json(200, { ok: true });
    assert.equal(path, '/api/auth/me');
    calls.push({ path, authorization, credentials: init.credentials });
    const authenticated = authorization === 'Bearer ' + token || authorization === 'Bearer alice.second-session' || state.cookie;
    const response = authenticated
      ? json(200, { user: alice, piMode: 'live', sessionVersion: authorization === 'Bearer alice.second-session' ? 'version-2' : 'version-1' })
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
  let auth = app.render(app.AuthProvider);
  const current = () => {
    auth = app.render(app.AuthProvider);
    return auth;
  };
  await flush();

  let eventId = 0;
  return {
    local, calls, broadcasts, senderStates, state, timers, current, warnings,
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
async function test(name: string, fn: (f: Fixture) => Promise<void>) {
  const f = await setup();
  try {
    assert.equal(f.current().user, null);
    assert.equal(f.calls.length, 1, 'initial signed-out check does not retry');
    f.calls.length = 0;
    await fn(f);
    passed++;
    console.log('ok - ' + name);
  } finally {
    await f.close();
  }
}

for (const status of [200, 401]) {
  await test('broadcast-only sign-in retries after token becomes visible (' + status + ')', async f => {
    f.state.unauthorizedStatus = status;
    f.receive('signin');
    await flush();
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].authorization, null);
    assert.equal(f.current().user, null);
    assert.equal(f.current().authSyncPending, true);

    // No storage event is delivered: this is broadcast-only mode.
    f.local.setItem('bw_session_token', token);
    await f.advance(100);
    assert.equal(f.calls.length, 2);
    assert.equal(f.calls[1].authorization, 'Bearer ' + token);
    assert.equal(f.calls[1].credentials, 'include');
    assert.equal(f.current().user?.id, 'alice');
    assert.equal(f.current().authSyncPending, false);
    assert.equal(f.broadcasts.length, 0);
    await f.advance(2000);
    assert.equal(f.calls.length, 2);
  });
}

await test('token appearing while the first check is in flight triggers another check', async f => {
  let release!: () => void;
  f.state.hold = () => new Promise<void>(resolve => { release = resolve; });
  f.receive('signin');
  await flush();
  assert.equal(f.calls[0].authorization, null);
  f.local.setItem('bw_session_token', token);
  release();
  await flush();
  assert.equal(f.calls.length, 2);
  assert.equal(f.calls[1].authorization, 'Bearer ' + token);
  assert.equal(f.current().user?.id, 'alice');
});

await test('token storage event rechecks immediately', async f => {
  f.receive('signin');
  await flush();
  f.storage('bw_session_token', token);
  await flush();
  assert.equal(f.calls.length, 2);
  assert.equal(f.current().user?.id, 'alice');
  await f.advance(2000);
  assert.equal(f.calls.length, 2);
});

await test('HttpOnly cookie can authenticate a cross-tab sign-in without a stored token', async f => {
  f.state.cookie = true;
  f.receive('signin');
  await flush();
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].authorization, null);
  assert.equal(f.calls[0].credentials, 'include');
  assert.equal(f.current().user?.id, 'alice');
});

for (const status of [200, 401]) {
  await test('forged sign-in without a session stops retrying within two seconds (' + status + ')', async f => {
    f.state.unauthorizedStatus = status;
    f.receive('signin');
    await flush();
    await f.advance(2000);
    const count = f.calls.length;
    assert.ok(count > 1 && count <= 6);
    assert.equal(f.current().user, null);
    assert.equal(f.current().authSyncPending, false);
    assert.equal(f.timers.size, 0);
    await f.advance(5000);
    assert.equal(f.calls.length, count);
  });
}

await test('sign-out cancels a pending sign-in retry', async f => {
  f.receive('signin');
  await flush();
  f.receive('signout');
  await flush();
  f.local.setItem('bw_session_token', token);
  await f.advance(2000);
  assert.equal(f.calls.length, 1);
  assert.equal(f.current().user, null);
  assert.equal(f.current().authSyncPending, false);
});

await test('retry response arriving after sign-out is discarded', async f => {
  f.receive('signin');
  await flush();
  f.local.setItem('bw_session_token', token);
  let release!: () => void;
  f.state.hold = () => new Promise<void>(resolve => { release = resolve; });
  await f.advance(100);
  assert.equal(f.calls.length, 2);
  f.local.removeItem('bw_session_token');
  f.receive('signout');
  release();
  await flush();
  assert.equal(f.current().user, null);
  assert.equal(f.current().authSyncPending, false);
});

await test('sender stores the session before broadcasting a sign-in without credentials', async f => {
  await f.current().signIn();
  await flush();
  assert.equal(f.broadcasts.length, 1);
  const message = f.broadcasts[0] as Record<string, unknown>;
  assert.deepEqual(Object.keys(message).sort(), ['id', 'type']);
  assert.equal(message.type, 'signin');
  assert.equal(f.senderStates[0], token);
});

for (const status of [200, 401]) {
  await test('exhausted sign-in retries log one breadcrumb per page load (' + status + ')', async f => {
    f.state.unauthorizedStatus = status;
    f.local.setItem('bw_session_token', 'expired-user.expired-token');
    f.receive('signin');
    await flush();
    assert.equal(f.warnings.length, 0);
    await f.advance(1999);
    assert.equal(f.warnings.length, 0);
    await f.advance(1);
    assert.equal(f.current().user, null);
    assert.deepEqual(JSON.parse(JSON.stringify(f.warnings)), [
      ['[authsync] signin-retry-exhausted', { transport: 'broadcast', attempts: 6 }],
    ]);
    const logged = JSON.stringify(f.warnings);
    for (const secret of [token, 'expired-user', 'expired-token', 'alice', 'forged']) {
      assert.equal(logged.includes(secret), false);
    }

    f.storage('bw_session_token', 'expired-user.expired-token');
    await f.advance(2000);
    f.receive('signin');
    await f.advance(2000);
    assert.equal(f.warnings.length, 1);

    f.remount();
    await flush();
    f.receive('signin');
    await f.advance(2000);
    assert.equal(f.current().user, null);
    assert.equal(f.warnings.length, 1);
  });
}

await test('successful sign-in recheck does not log an exhausted-retry breadcrumb', async f => {
  f.receive('signin');
  await flush();
  f.local.setItem('bw_session_token', token);
  await f.advance(2000);
  assert.equal(f.current().user?.id, 'alice');
  assert.equal(f.warnings.length, 0);

  // A real same-user re-sign-in has a new session version and is accepted immediately.
  f.local.removeItem('bw_session_token');
  f.receive('signin');
  await flush();
  f.local.setItem('bw_session_token', 'alice.second-session');
  await f.advance(100);
  assert.equal(f.current().user?.id, 'alice');
  assert.equal(f.current().authSyncPending, false);
  assert.equal(f.warnings.length, 0);
});

await test('storage-delivered sign-in reports the storage transport when retries are exhausted', async f => {
  f.storage('bw_auth_sync', JSON.stringify({ type: 'signin', id: 'storage-signin' }));
  await f.advance(2000);
  assert.deepEqual(JSON.parse(JSON.stringify(f.warnings)), [
    ['[authsync] signin-retry-exhausted', { transport: 'storage', attempts: 6 }],
  ]);
});

await test('stale same-user response is rejected when the session version did not change', async f => {
  f.local.setItem('bw_session_token', token);
  await f.current().refresh();
  await flush();
  assert.equal(f.current().user?.id, 'alice');
  f.receive('signin');
  await flush();
  await f.advance(2000);
  assert.equal(f.current().user, null);
  assert.equal(f.current().authSyncPending, false);
});

console.log('\n' + passed + ' cross-tab sign-in race tests passed');
