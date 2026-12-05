// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

interface HeaderEntry {
  key: string;
  value: string;
}

interface HeaderRule {
  source: string;
  headers: HeaderEntry[];
}

interface VercelConfig {
  buildCommand?: string;
  rewrites?: Array<{ source: string; destination: string }>;
  headers?: HeaderRule[];
}

function getHeaderMap(rule: HeaderRule): Record<string, string> {
  return Object.fromEntries(rule.headers.map((h) => [h.key, h.value]));
}

describe('vercel.json security & Firebase Auth proxy headers', () => {
  const vercelConfig: VercelConfig = JSON.parse(
    readFileSync(resolve(process.cwd(), 'vercel.json'), 'utf8')
  );

  it('sends X-Frame-Options: SAMEORIGIN for /__/* and DENY for app pages while keeping other security headers', () => {
    const rules = vercelConfig.headers ?? [];
    const appRule = rules.find((r) => r.source === '/((?!__/).*)');
    const firebaseProxyRule = rules.find((r) => r.source === '/__/(.*)');

    expect(appRule).toBeDefined();
    expect(firebaseProxyRule).toBeDefined();

    const appRegex = new RegExp(`^${appRule!.source}$`);
    const firebaseProxyRegex = new RegExp(`^${firebaseProxyRule!.source}$`);

    // App rule matches "/" and static/app routes, and excludes "/__/..."
    expect(appRegex.test('/')).toBe(true);
    expect(appRegex.test('/index.html')).toBe(true);
    expect(appRegex.test('/sw.js')).toBe(true);
    expect(appRegex.test('/__/auth/iframe')).toBe(false);
    expect(appRegex.test('/__/auth/handler')).toBe(false);
    expect(appRegex.test('/__/firebase/init.json')).toBe(false);

    // Proxy rule matches "/__/auth/*" and "/__/firebase/*" and excludes "/"
    expect(firebaseProxyRegex.test('/__/auth/iframe')).toBe(true);
    expect(firebaseProxyRegex.test('/__/auth/handler')).toBe(true);
    expect(firebaseProxyRegex.test('/__/firebase/init.json')).toBe(true);
    expect(firebaseProxyRegex.test('/')).toBe(false);
    expect(firebaseProxyRegex.test('/index.html')).toBe(false);

    const appHeaders = getHeaderMap(appRule!);
    const proxyHeaders = getHeaderMap(firebaseProxyRule!);

    expect(appHeaders['X-Frame-Options']).toBe('DENY');
    expect(proxyHeaders['X-Frame-Options']).toBe('SAMEORIGIN');

    for (const key of [
      'Strict-Transport-Security',
      'X-Content-Type-Options',
      'Referrer-Policy',
      'Permissions-Policy',
      'Cross-Origin-Opener-Policy',
    ]) {
      expect(proxyHeaders[key]).toBe(appHeaders[key]);
      expect(appHeaders[key]).toBeTruthy();
    }
  });

  it('preserves Firebase Auth rewrites and no-cache rules', () => {
    expect(vercelConfig.rewrites).toEqual([
      {
        source: '/__/auth/:path*',
        destination: 'https://krudesk-1fa42.firebaseapp.com/__/auth/:path*',
      },
      {
        source: '/__/firebase/:path*',
        destination: 'https://krudesk-1fa42.firebaseapp.com/__/firebase/:path*',
      },
    ]);

    const rules = vercelConfig.headers ?? [];
    const rootNoCache = rules.find((r) => r.source === '/');
    const swNoCache = rules.find(
      (r) => r.source === '/(sw\\.js|registerSW\\.js|manifest\\.webmanifest|index\\.html)'
    );
    expect(rootNoCache && getHeaderMap(rootNoCache)['Cache-Control']).toBe('no-cache');
    expect(swNoCache && getHeaderMap(swNoCache)['Cache-Control']).toBe('no-cache');
  });
});
