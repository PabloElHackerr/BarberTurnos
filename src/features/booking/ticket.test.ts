import { createHmac } from "node:crypto";

import { describe, expect, it } from "vitest";

import { hashIp, ipBucket, signBookingTicket } from "./ticket";

const SECRET = "a".repeat(64);

describe("signBookingTicket", () => {
  it("tiene el formato que exige la base de datos y una firma verificable", () => {
    const ticket = signBookingTicket(SECRET, { slug: "mi-barberia", ip: "1.2.3.4", issuedAt: new Date(1_800_000_000_000) });
    expect(ticket).toMatch(/^v1\.mi-barberia\.1800000000\.[0-9a-f]{32}\.[0-9a-f]{64}\.[0-9a-f]{64}$/);
    const cut = ticket.lastIndexOf(".");
    expect(createHmac("sha256", SECRET).update(ticket.slice(0, cut)).digest("hex")).toBe(ticket.slice(cut + 1));
  });

  it("cada ticket es distinto y no contiene la IP ni el secreto", () => {
    const params = { slug: "x", ip: "203.0.113.77" };
    const [a, b] = [signBookingTicket(SECRET, params), signBookingTicket(SECRET, params)];
    expect(a).not.toBe(b);
    expect(a).not.toContain("203.0.113.77");
    expect(a).not.toContain(SECRET);
  });
});

it("el mismo token de Turnstile produce siempre el mismo id de ticket", () => {
  const id = (captchaToken: string) => signBookingTicket(SECRET, { slug: "x", ip: "1", captchaToken }).split(".")[3];
  expect(id("abc")).toBe(id("abc"));
  expect(id("abc")).not.toBe(id("abd"));
});

describe("IP", () => {
  it("el hash depende del secreto", () => {
    expect(hashIp(SECRET, "1.2.3.4")).not.toBe(hashIp("b".repeat(64), "1.2.3.4"));
    expect(hashIp(SECRET, "1.2.3.4")).toBe(hashIp(SECRET, " 1.2.3.4 "));
  });

  it("agrupa IPv6 por /64 y reconoce IPv4 mapeada", () => {
    expect(ipBucket("2001:0db8:1:2:aaaa::1")).toBe("2001:db8:1:2");
    expect(ipBucket("2001:db8:1:2:bbbb:1:2:3")).toBe("2001:db8:1:2");
    expect(ipBucket("2001:db8::1")).toBe("2001:db8:0:0");
    expect(ipBucket("2001:db8:1:3::1")).not.toBe("2001:db8:1:2");
    expect(ipBucket("::ffff:1.2.3.4")).toBe("1.2.3.4");
  });
});
