import type { NextConfig } from "next";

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
];

const nextConfig: NextConfig = {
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
        // Enlace privado "Mi cita": el token nunca debe cachearse, indexarse ni
        // enviarse a otros sitios en la cabecera Referer.
        source: "/reservar/:slug/cita/:token",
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
