// Covers AC-F001-021 (returnTo, session crypto), AC-F001-022 (CSRF), AC-F001-010 (BFF DB guard mirror).
import { decrypt, encrypt, safeEqual } from "@/server/crypto";
import { checkIdentity, DatabaseTargetError, resolvePgTarget } from "@/server/db-url";
import { safeReturnTo } from "@/server/return-to";

const KEY = Buffer.alloc(32, 7).toString("base64");
const DEV = "postgresql+psycopg://Call360_db_user:placeholder@localhost:5432/Call360_db"; // pragma: allowlist secret

describe("returnTo guard", () => {
  it.each([
    ["/admin/audit?x=1", "/admin/audit?x=1"],
    ["//evil.example", "/"],
    ["https://evil.example/x", "/"],
    ["/\\evil", "/"],
    ["javascript:alert(1)", "/"],
    [null, "/"],
  ])("%s -> %s", (input, out) => expect(safeReturnTo(input as string | null)).toBe(out));
});

describe("session encryption", () => {
  it("round-trips and rejects tampering", () => {
    const blob = encrypt('{"a":1}', KEY);
    expect(decrypt(blob, KEY)).toBe('{"a":1}');
    blob[blob.length - 1] = (blob[blob.length - 1] ?? 0) ^ 0xff;
    expect(() => decrypt(blob, KEY)).toThrow();
    expect(() => decrypt(encrypt("x", KEY), Buffer.alloc(32, 8).toString("base64"))).toThrow();
  });
  it("compares tokens safely", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
  });
});

describe("BFF database target (mirrors backend ADR-016 guards)", () => {
  it("pins the dev and test schemas on the same database", () => {
    const dev = resolvePgTarget(DEV, false, {});
    expect(dev).toMatchObject({ database: "Call360_db", schema: "callbacksurvey", isTest: false });
    expect(dev.connectionString.startsWith("postgresql://")).toBe(true);
    expect(resolvePgTarget(DEV, true, {}).schema).toBe("callbacksurvey_test");
  });
  it.each([
    ["postgresql+psycopg://u:p@db.example.invalid:5432/Call360_db", {}],
    [`${DEV}?options=-csearch_path%3Dcallbacksurvey`, {}],
    [`${DEV}?host=10.0.0.5`, {}],
    [DEV, { PGHOSTADDR: "10.0.0.5" }],
    ["postgresql://u:p@localhost:5432/Call360_db", {}],
  ])("refuses %s", (url, env) => {
    expect(() => resolvePgTarget(url, true, env)).toThrow(DatabaseTargetError);
  });
  it("validates the live identity row", () => {
    const t = resolvePgTarget(DEV, true, {});
    expect(() =>
      checkIdentity({ db: "Call360_db", schema: "callbacksurvey", addr: "127.0.0.1" }, t),
    ).toThrow();
    expect(() => checkIdentity({ db: "Call360_db", schema: null, addr: "127.0.0.1" }, t)).toThrow();
    expect(() =>
      checkIdentity({ db: "Call360_db", schema: "callbacksurvey_test", addr: "10.0.0.1" }, t),
    ).toThrow();
    expect(() =>
      checkIdentity({ db: "Call360_db", schema: "callbacksurvey_test", addr: "127.0.0.1" }, t),
    ).not.toThrow();
  });
});
