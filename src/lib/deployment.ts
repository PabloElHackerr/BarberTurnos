/**
 * Diferencias entre ejecutar la app en local, en pruebas o en un hosting.
 * Funciones puras: también las usan next.config.ts y proxy.ts.
 */

/** Sitio publicado con HTTPS: activa HSTS y `upgrade-insecure-requests`. */
export function isHttpsSite(siteUrl: string | undefined) {
  return siteUrl?.startsWith("https://") ?? false;
}

/**
 * Las claves de prueba de Turnstile aprueban a cualquiera. En un sitio publicado solo se
 * aceptan con APP_ENV=pruebas: si se olvida configurarlo, se rechazan.
 */
export function allowsTestCaptcha({ siteUrl, appEnv }: { siteUrl: string | undefined; appEnv?: string }) {
  return !isHttpsSite(siteUrl) || appEnv === "pruebas";
}

/** Sin esta comprobación, un olvido publicaría enlaces y QR a localhost y sin HSTS. */
export function assertHostedSiteUrl(env: Record<string, string | undefined>) {
  if ((env.NETLIFY || env.VERCEL) && !isHttpsSite(env.NEXT_PUBLIC_SITE_URL)) {
    throw new Error("NEXT_PUBLIC_SITE_URL debe ser la dirección https:// del sitio publicado.");
  }
}

export type NetlifyGlobal = { context?: { ip?: string } | null };

/**
 * IP del visitante según la plataforma. En Netlify se usa su API documentada (context.ip). Por
 * dentro sale de x-nf-client-connection-ip, que debe escribir su red: que un visitante no pueda
 * falsificarla solo se demuestra en un sitio publicado (docs/NETLIFY.md).
 * Nunca se recurre a x-forwarded-for y similares: las puede inventar el cliente.
 * Sin dato fiable todos comparten un mismo valor, y por tanto un mismo límite.
 */
export function platformIp({ netlify, vercel, headers }: { netlify?: NetlifyGlobal; vercel?: boolean; headers: Headers }): string {
  if (netlify) return netlify.context?.ip?.trim() || "desconocida";
  if (vercel) return headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || "desconocida";
  return "local";
}
