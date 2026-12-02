import { expect, it } from "vitest";

import { readActiveShop, signActiveShop } from "./active-shop";

const SECRET = "a".repeat(64);
const SHOP = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";

it("acepta la cookie propia", () => {
  expect(readActiveShop(SECRET, "u1", signActiveShop(SECRET, "u1", SHOP))).toBe(SHOP);
});

it("rechaza la de otro usuario, otra barbería, otra clave o basura", () => {
  const cookie = signActiveShop(SECRET, "u1", SHOP);
  expect(readActiveShop(SECRET, "u2", cookie)).toBeNull();
  expect(readActiveShop(SECRET, "u1", cookie.replace(SHOP, OTHER))).toBeNull();
  expect(readActiveShop("b".repeat(64), "u1", cookie)).toBeNull();
  for (const bad of [undefined, "", SHOP, `${SHOP}.zz`]) expect(readActiveShop(SECRET, "u1", bad)).toBeNull();
});
