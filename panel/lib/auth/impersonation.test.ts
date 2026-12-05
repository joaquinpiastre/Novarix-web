import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/db", () => ({ query: vi.fn(), queryOne: vi.fn() }));

const { canImpersonate } = await import("./impersonation");

describe("canImpersonate", () => {
  const admin = { id: "a1", role: "admin" };

  it("un admin puede entrar al perfil de programadores y de marketing", () => {
    expect(canImpersonate(admin, { id: "u1", role: "programmer" })).toBe(true);
    expect(canImpersonate(admin, { id: "u2", role: "marketing" })).toBe(true);
    expect(canImpersonate(admin, { id: "u3", role: "marketing_admin" })).toBe(true);
  });

  it("nunca a otro admin, a un cliente ni a sí mismo", () => {
    expect(canImpersonate(admin, { id: "a2", role: "admin" })).toBe(false);
    expect(canImpersonate(admin, { id: "c1", role: "client" })).toBe(false);
    expect(canImpersonate(admin, { id: "a1", role: "admin" })).toBe(false);
  });

  it("solo los admin pueden hacerlo", () => {
    expect(canImpersonate({ id: "m1", role: "marketing_admin" }, { id: "u2", role: "marketing" })).toBe(false);
  });
});
