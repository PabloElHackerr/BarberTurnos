"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * Mantiene deshabilitados los formularios controlados hasta que React los hidrata.
 * Con una conexión lenta, lo escrito antes se seguía viendo en pantalla pero no llegaba
 * al estado: se podía guardar un bloqueo en una fecha distinta de la mostrada.
 */
export function HydratedFieldset({ children }: { children: React.ReactNode }) {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  return (
    <fieldset disabled={!hydrated} className="contents">
      {children}
    </fieldset>
  );
}
