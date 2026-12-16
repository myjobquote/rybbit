import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { buildTraitsUpdate } from "./identifyTraits.js";

const dialect = new PgDialect();
const render = (traits: Record<string, unknown>) => {
  const { insertTraits, updateExpression } = buildTraitsUpdate(traits);
  return { insertTraits, ...dialect.sqlToQuery(updateExpression) };
};

describe("buildTraitsUpdate", () => {
  it("merges traits when none are null", () => {
    const { insertTraits, sql, params } = render({ plan: "pro", seats: 3 });
    expect(insertTraits).toEqual({ plan: "pro", seats: 3 });
    expect(sql).toBe(`"user_profiles"."traits" || $1::jsonb`);
    expect(params).toEqual([JSON.stringify({ plan: "pro", seats: 3 })]);
  });

  it("removes a single null trait with a one-element array, not a bare string cast to text[]", () => {
    // Production payload that failed with "malformed array literal: tradesperson_type".
    const { insertTraits, sql, params } = render({ account_type: "tradesperson", tradesperson_type: null });
    expect(insertTraits).toEqual({ account_type: "tradesperson" });
    expect(sql).toBe(`("user_profiles"."traits" - ARRAY[$1]::text[]) || $2::jsonb`);
    expect(params).toEqual(["tradesperson_type", JSON.stringify({ account_type: "tradesperson" })]);
  });

  it("removes several null traits, one parameter each", () => {
    const { sql, params } = render({ a: null, b: "keep", c: null });
    expect(sql).toBe(`("user_profiles"."traits" - ARRAY[$1, $2]::text[]) || $3::jsonb`);
    expect(params).toEqual(["a", "c", JSON.stringify({ b: "keep" })]);
  });

  it("handles every trait being null (removes them, merges nothing)", () => {
    const { insertTraits, sql, params } = render({ a: null });
    expect(insertTraits).toEqual({});
    expect(sql).toBe(`("user_profiles"."traits" - ARRAY[$1]::text[]) || $2::jsonb`);
    expect(params).toEqual(["a", "{}"]);
  });
});
