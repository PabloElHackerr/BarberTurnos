import { describe, expect, it } from "vitest";

import { allowsTestCaptcha, assertHostedSiteUrl, isHttpsSite, platformIp } from "./deployment";

describe("isHttpsSite", () => {
  it("solo una dirección https activa HSTS y fuerza HTTPS", () => {
    expect(isHttpsSite("https://barberia.netlify.app")).toBe(true);
    expect(isHttpsSite("http://localhost:3000")).toBe(false);
    expect(isHttpsSite(undefined)).toBe(false);
  });
});

describe("allowsTestCaptcha: si se olvida configurar algo, se rechazan las claves de prueba", () => {
  it("permite en local y en el entorno de pruebas declarado", () => {
    expect(allowsTestCaptcha({ siteUrl: "http://localhost:3000" })).toBe(true);
    expect(allowsTestCaptcha({ siteUrl: "https://pruebas.netlify.app", appEnv: "pruebas" })).toBe(true);
  });
  it("rechaza en un sitio publicado", () => {
    for (const appEnv of [undefined, "", "produccion", "PRUEBAS "]) {
      expect(allowsTestCaptcha({ siteUrl: "https://barberia.netlify.app", appEnv })).toBe(false);
    }
  });
});

describe("assertHostedSiteUrl", () => {
  it("en un hosting exige una dirección https", () => {
    expect(() => assertHostedSiteUrl({ NETLIFY: "true" })).toThrow(/NEXT_PUBLIC_SITE_URL/);
    expect(() => assertHostedSiteUrl({ VERCEL: "1", NEXT_PUBLIC_SITE_URL: "http://localhost:3000" })).toThrow();
    expect(() => assertHostedSiteUrl({ NETLIFY: "true", NEXT_PUBLIC_SITE_URL: "https://barberia.netlify.app" })).not.toThrow();
  });
  it("en local no exige nada", () => {
    expect(() => assertHostedSiteUrl({})).not.toThrow();
  });
});

describe("platformIp: nunca usa lo que el visitante puede escribir", () => {
  const forged = new Headers({
    "x-forwarded-for": "6.6.6.6",
    "x-real-ip": "6.6.6.6",
    "client-ip": "6.6.6.6",
    "x-nf-client-connection-ip": "6.6.6.6",
    "x-vercel-forwarded-for": "6.6.6.6",
  });

  it("en Netlify usa la IP de la plataforma e ignora todas las cabeceras", () => {
    expect(platformIp({ netlify: { context: { ip: "190.0.0.1" } }, headers: forged })).toBe("190.0.0.1");
  });
  it("en Netlify sin IP no recurre a las cabeceras: todos comparten el límite", () => {
    expect(platformIp({ netlify: { context: { ip: "" } }, headers: forged })).toBe("desconocida");
    expect(platformIp({ netlify: { context: null }, headers: forged })).toBe("desconocida");
  });
  it("en Vercel usa solo su cabecera", () => {
    expect(platformIp({ vercel: true, headers: new Headers({ "x-vercel-forwarded-for": "190.0.0.2, 10.0.0.1", "x-forwarded-for": "6.6.6.6" }) })).toBe("190.0.0.2");
    expect(platformIp({ vercel: true, headers: new Headers({ "x-forwarded-for": "6.6.6.6" }) })).toBe("desconocida");
  });
  it("fuera de un hosting conocido, todos cuentan como uno", () => {
    expect(platformIp({ headers: forged })).toBe("local");
  });
});
