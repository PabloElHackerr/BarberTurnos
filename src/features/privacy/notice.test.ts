import { expect, it } from "vitest";

import { fillNotice, parseNotice } from "./notice";

const shop = { name: "Barbería $& Uno", address: "Calle 1", city: "Bogotá", phone: "+573001234567", whatsapp_phone: null };

it("completa los datos de la barbería, también con caracteres especiales", () => {
  const text = fillNotice("{{barberia}} | {{direccion}} | {{contacto}} | {{otra}}", shop);
  expect(text).toContain("Barbería $& Uno | Calle 1, Bogotá | ");
  expect(text).toContain("300");
  expect(text).toContain("{{otra}}");
});

it("separa títulos, párrafos y listas", () => {
  expect(parseNotice("## Uno\nTexto\n\n- a\n- b\nFin")).toEqual([
    { type: "heading", text: "Uno" },
    { type: "paragraph", text: "Texto" },
    { type: "list", items: ["a", "b"] },
    { type: "paragraph", text: "Fin" },
  ]);
});
