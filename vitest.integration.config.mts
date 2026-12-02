import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// Pruebas de integración: requieren Supabase local en marcha (npm run db:start).
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    env: loadEnv("test", process.cwd(), ""),
    testTimeout: 30_000,
    // Comparten la misma agenda real: en paralelo se "robarían" las horas libres entre archivos.
    fileParallelism: false,
  },
});
