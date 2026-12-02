const TURNSTILE = "https://challenges.cloudflare.com";

type Options = {
  nonce: string;
  supabaseUrl: string;
  /** React necesita eval solo en desarrollo. */
  dev?: boolean;
  /** Solo en producción real: en local no hay HTTPS. */
  https?: boolean;
};

/**
 * Política de seguridad de contenido. Solo corren scripts con el nonce de la petición
 * (y los que esos carguen, como Turnstile).
 *
 * `style-src 'unsafe-inline'`: FullCalendar, Radix, Recharts y Sonner insertan estilos en
 * tiempo de ejecución sin nonce. No permite ejecutar código.
 */
export function buildCsp({ nonce, supabaseUrl, dev, https }: Options): string {
  const { origin } = new URL(supabaseUrl);
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${origin}`,
    "font-src 'self' data:",
    `connect-src 'self' ${origin} ${origin.replace(/^http/, "ws")}`,
    `frame-src ${TURNSTILE}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}
