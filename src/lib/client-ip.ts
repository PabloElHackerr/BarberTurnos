import "server-only";

import { headers } from "next/headers";

import { platformIp, type NetlifyGlobal } from "./deployment";

/** IP del visitante, solo de una fuente que él no controla (ver platformIp). */
export async function getClientIp(): Promise<string> {
  return platformIp({
    netlify: (globalThis as { Netlify?: NetlifyGlobal }).Netlify,
    vercel: Boolean(process.env.VERCEL),
    headers: await headers(),
  });
}
