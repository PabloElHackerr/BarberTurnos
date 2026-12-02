"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { publicEnv } from "@/lib/env";

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type TurnstileApi = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  scriptPromise ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      script.remove();
      scriptPromise = null; // permite reintentar
      reject(new Error("Turnstile no cargó"));
    };
    const timer = setTimeout(fail, 15_000);
    script.src = SCRIPT_URL;
    script.async = true;
    script.onerror = () => {
      clearTimeout(timer);
      fail();
    };
    script.onload = () => {
      clearTimeout(timer);
      if (window.turnstile) resolve(window.turnstile);
      else fail();
    };
    document.head.append(script);
  });
  return scriptPromise;
}

type Props = {
  /** Identifica el formulario; el servidor lo comprueba. */
  action: string;
  /** Token vigente, o null si aún no hay, venció o falló. */
  onToken: (token: string | null) => void;
};

/**
 * Verificación anti-bots. Cada token sirve una vez: para pedir otro, cambia la
 * `key` del componente.
 */
export function TurnstileWidget({ action, onToken }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const onTokenRef = useRef(onToken);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    let cancelled = false;
    let remove: (() => void) | undefined;
    const fail = () => {
      if (cancelled) return;
      onTokenRef.current(null);
      setFailed(true);
    };

    onTokenRef.current(null);
    loadTurnstile()
      .then((api) => {
        if (cancelled || !container.current) return;
        const id = api.render(container.current, {
          sitekey: publicEnv().NEXT_PUBLIC_TURNSTILE_SITE_KEY,
          action,
          theme: "dark",
          size: "flexible",
          language: "es",
          callback: (token: string) => {
            setFailed(false);
            onTokenRef.current(token);
          },
          "expired-callback": () => onTokenRef.current(null), // se renueva solo
          "error-callback": () => {
            fail();
            return true;
          },
        });
        remove = () => api.remove(id);
      })
      .catch(fail);

    return () => {
      cancelled = true;
      remove?.();
    };
  }, [action, attempt]);

  return (
    <div className="flex flex-col gap-2">
      <div ref={container} className="min-h-[65px]" />
      {failed && (
        <div role="alert" className="flex flex-col items-start gap-2 text-sm text-destructive">
          <p>No pudimos cargar la verificación de seguridad. Revisa tu conexión e inténtalo de nuevo.</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
          >
            Reintentar
          </Button>
        </div>
      )}
    </div>
  );
}
