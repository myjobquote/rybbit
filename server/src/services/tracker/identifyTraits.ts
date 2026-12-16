import { sql, type SQL } from "drizzle-orm";
import { userProfiles } from "../../db/postgres/schema.js";

export interface TraitsUpdate {
  /** Traits to store on a new profile: the incoming ones minus any set to null. */
  insertTraits: Record<string, unknown>;
  /** ON CONFLICT value for an existing profile: drop the null keys, merge the rest. */
  updateExpression: SQL;
}

// identify() merges traits into the stored profile; a trait sent as null removes that key.
//
// The keys to remove are bound one parameter each inside ARRAY[...]. Interpolating the JS array
// itself (`${keys}::text[]`) doesn't work: drizzle expands an array into a parenthesised list of
// parameters, so one key became `($4)::text[]` - a plain string cast to text[], which Postgres
// rejects ("malformed array literal") - and every identify carrying a null trait lost its update.
export function buildTraitsUpdate(traits: Record<string, unknown>): TraitsUpdate {
  const insertTraits = Object.fromEntries(Object.entries(traits).filter(([, v]) => v !== null));
  const nullKeys = Object.entries(traits)
    .filter(([, v]) => v === null)
    .map(([k]) => k);

  const merged = sql`${JSON.stringify(insertTraits)}::jsonb`;
  if (nullKeys.length === 0) {
    return { insertTraits, updateExpression: sql`${userProfiles.traits} || ${merged}` };
  }

  const keys = sql.join(
    nullKeys.map(key => sql`${key}`),
    sql`, `
  );
  return {
    insertTraits,
    updateExpression: sql`(${userProfiles.traits} - ARRAY[${keys}]::text[]) || ${merged}`,
  };
}
