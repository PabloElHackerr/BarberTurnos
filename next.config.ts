import type { NextConfig } from "next";

import { assertHostedSiteUrl, isHttpsSite } from "./src/lib/deployment";

assertHostedSiteUrl(process.env);

/**
 * Cache Components está desactivado a propósito: casi todas las vistas de esta app
 * (agenda, disponibilidad, panel) dependen de la sesión o de datos que cambian cada
 * minuto, así que se renderizan de forma dinámica y siempre muestran datos frescos.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // Solo en un sitio publicado: en local no hay HTTPS y el navegador recordaría la orden.
  ...(isHttpsSite(process.env.NEXT_PUBLIC_SITE_URL)
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]
    : []),
];

const nextConfig: NextConfig = {
  // En Netlify comprime su red. Si además comprime Next, al pasar por el edge el HTML puede
  // llegar marcado como gzip sin estarlo (visto en local con su CLI).
  compress: !process.env.NETLIFY,
  // En desarrollo Next imprime los argumentos de cada Server Action: eso incluiría
  // tokens de "Mi cita" y datos personales de clientes en la terminal.
  logging: { serverFunctions: false },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        // El token del correo viaja en el fragmento (#).
        source: "/auth/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        // Página privada "Mi cita" (el token viaja en el fragmento #, nunca al servidor):
        // sin caché, sin indexar y sin Referer.
        source: "/reservar/:slug/cita",
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};

export default nextConfig;
