import { unstable_rethrow } from "next/navigation";

export const OFFLINE_MESSAGE = "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.";

/**
 * Llama a una Server Action del panel sin que un corte de red tumbe la pantalla: el
 * formulario conserva lo escrito y se muestra un mensaje. Las redirecciones (por
 * ejemplo, sesión vencida → login) siguen su curso.
 */
export async function callAction<R extends { ok: boolean }>(request: Promise<R>): Promise<R | { ok: false; error: string }> {
  try {
    return await request;
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, error: OFFLINE_MESSAGE };
  }
}

/** Lo mismo para formularios con useActionState. */
export function safeFormAction<S extends { error: string | null }>(action: (prev: S, formData: FormData) => Promise<S>) {
  return async (prev: S, formData: FormData): Promise<S> => {
    try {
      return await action(prev, formData);
    } catch (error) {
      unstable_rethrow(error);
      return { ...prev, error: OFFLINE_MESSAGE };
    }
  };
}
