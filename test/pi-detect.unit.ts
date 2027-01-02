import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'

const root = fileURLToPath(new URL('..', import.meta.url))
const bundle = await build({
  entryPoints: [fileURLToPath(new URL('../src/lib/pi.ts', import.meta.url))],
  absWorkingDir: root,
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'node',
  define: { 'import.meta.env': '{}' },
  logLevel: 'silent',
});

type Module = {
  getPiDetectionSignal: () => string;
  isPiBrowserEnvironment: () => boolean;
  logPiDetection: () => void;
};

const cases: {
  signal: string;
  ua?: string;
  referrer?: string;
  ancestors?: string[];
  host?: string;
  sdk?: boolean;
}[] = [
  { signal: 'ua', ua: 'Mozilla/5.0 PrivateUA PiBrowser/1.0', referrer: 'https://sandbox.minepi.com/private', ancestors: ['https://app-cdn.minepi.com'] },
  { signal: 'referrer', referrer: 'https://sandbox.minepi.com/private?secret=1', ancestors: ['https://app-cdn.minepi.com'] },
  { signal: 'ancestor', referrer: 'https://private-referrer.example/path', ancestors: ['https://fireside.pinet.com'] },
  { signal: 'host', host: 'private-app.pinet.com' },
  { signal: 'none' },
  { signal: 'none', referrer: 'https://minepi.com.example.com/', ancestors: ['https://example.com'] },
  { signal: 'ua', ua: 'PiBrowser/2.0', sdk: false },
  { signal: 'none', sdk: false },
];

for (const c of cases) {
  const host = c.host ?? 'bazaarwork-app.pages.dev';
  const ua = c.ua ?? 'Mozilla/5.0 RegularBrowser';
  const referrer = c.referrer ?? '';
  const logs: unknown[][] = [];
  const record = (...args: unknown[]) => { logs.push(args); };
  const module = { exports: {} as Module };
  const href = 'https://' + host + '/private-page';
  runInNewContext(bundle.outputFiles[0].text, {
    module, exports: module.exports, URL, URLSearchParams,
    window: {
      Pi: c.sdk === false ? undefined : {},
      location: { href, hostname: host, ancestorOrigins: c.ancestors ?? [] },
    },
    document: { referrer },
    navigator: { userAgent: ua },
    console: { info: record, warn: record, log: record, debug: record, error: record },
  });
  const pi = module.exports;
  assert.equal(pi.getPiDetectionSignal(), c.signal);
  assert.equal(pi.isPiBrowserEnvironment(), c.sdk !== false && c.signal !== 'none');
  pi.logPiDetection();
  pi.logPiDetection();
  pi.logPiDetection();
  assert.equal(logs.length, 1);
  assert.deepEqual(Array.from(logs[0]), [`[pi-detect] signal=${c.signal} sdk=${c.sdk !== false}`]);
  const output = JSON.stringify(logs);
  for (const value of [ua, referrer, host, href, ...(c.ancestors ?? []), 'https://', 'http://', 'minepi.com', 'pinet.com', 'PiBrowser', 'Mozilla']) {
    if (value) assert.equal(output.includes(value), false, 'log contains an environment value: ' + value);
  }
  console.log('ok - pi detection logs once: ' + c.signal + ', sdk=' + (c.sdk !== false));
}

console.log(cases.length + ' Pi detection logging tests passed');
