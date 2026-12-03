/**
 * Límite general de peticiones por IP, que aplica la red de Netlify (tarda hasta 10 s en actuar).
 * Frena abusos que gastarían los créditos; no sustituye al límite de reservas, que vive en la base.
 * Es holgado porque varias personas pueden compartir una misma IP (wifi del local, datos móviles).
 */
export default function limitePeticiones() {
  // Sin respuesta propia: la petición sigue su camino.
}

export const config = {
  path: "/*",
  excludedPath: ["/_next/static/*", "/favicon.ico"],
  rateLimit: { windowLimit: 300, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
