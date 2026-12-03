import { describe, expect, it } from "vitest";

import { buildCsp, requestNonce } from "./csp";

const base = { nonce: "abc123", supabaseUrl: "https://demo.supabase.co/" };

describe("buildCsp", () => {
  it("los scripts exigen nonce y nunca permiten inline ni eval en producción", () => {
    const script = buildCsp(base).split("; ").find((d) => d.startsWith("script-src "));
    expect(script).toBe("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
  });

  it("permite Supabase por HTTP y tiempo real, y solo Cloudflare en marcos", () => {
    const csp = buildCsp(base);
    expect(csp).toContain("connect-src 'self' https://demo.supabase.co wss://demo.supabase.co;");
    expect(csp).toContain("frame-src https://challenges.cloudflare.com;");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(buildCsp({ ...base, supabaseUrl: "http://127.0.0.1:54321" })).toContain("ws://127.0.0.1:54321");
  });

  it("eval solo en desarrollo y HTTPS forzado solo en producción", () => {
    expect(buildCsp({ ...base, dev: true })).toContain("'unsafe-eval'");
    expect(buildCsp(base)).not.toContain("upgrade-insecure-requests");
    expect(buildCsp({ ...base, https: true })).toContain("upgrade-insecure-requests");
  });
});

describe("requestNonce: Netlify ejecuta proxy.ts dos veces por petición", () => {
  const first = requestNonce(new Headers());
  const csp = buildCsp({ ...base, nonce: first });

  it("crea uno distinto en cada petición", () => {
    expect(first).not.toBe(requestNonce(new Headers()));
  });
  it("la segunda ejecución reutiliza el de la primera", () => {
    expect(requestNonce(new Headers({ "x-nf-next-middleware": "skip", "content-security-policy": csp }))).toBe(first);
    expect(requestNonce(new Headers({ "x-nf-next-middleware": "skip", "content-security-policy-report-only": csp }))).toBe(first);
  });
  it("no acepta el nonce de una petición normal ni uno con otro formato", () => {
    expect(requestNonce(new Headers({ "content-security-policy": csp }))).not.toBe(first);
    for (const bad of ["abc", "x' 'unsafe-inline", ""]) {
      const nonce = requestNonce(new Headers({ "x-nf-next-middleware": "skip", "content-security-policy": `script-src 'nonce-${bad}'` }));
      expect(nonce).toMatch(/^[A-Za-z0-9+/]{48}$/);
    }
  });
});
