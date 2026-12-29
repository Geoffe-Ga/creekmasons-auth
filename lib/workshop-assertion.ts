import { createHash, createPublicKey, randomUUID, sign } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { accountOrigin } from "./account-origin.ts";
import { assertionPrivateKey, type Identity } from "./pilot-store.ts";

const LIFETIME_SECONDS = 60;

function encode(value: object) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

/** The public half as a JWK. Its parts are named one by one, so the private one cannot come along. */
function publicJwk(privateKey: string) {
  const { x, y } = createPublicKey(privateKey).export({ format: "jwk" });
  // The key's RFC 7638 thumbprint: a new key always has a new name.
  const kid = createHash("sha256").update(JSON.stringify({ crv: "P-256", kty: "EC", x, y })).digest("base64url");
  return { kty: "EC", crv: "P-256", x, y, kid, alg: "ES256", use: "sig" };
}

export function publicAssertionKey(db: DatabaseSync) {
  return publicJwk(assertionPrivateKey(db));
}

/**
 * The note Habit Goblin carries to Adepthood: a JWT that names the person this
 * service has just checked, in the terms Adepthood knows, for one minute.
 */
export function habitAssertion(
  db: DatabaseSync,
  person: Pick<Identity, "issuer" | "subject">,
  scopes: readonly string[],
  now: number,
) {
  const issuer = accountOrigin();
  if (!issuer) throw new Error("A Workshop note needs this app's own origin.");
  const key = assertionPrivateKey(db);
  const header = encode({ alg: "ES256", typ: "workshop-assertion+jwt", kid: publicJwk(key).kid });
  const claims = encode({
    iss: issuer,
    aud: "adepthood:habits",
    azp: "habit-goblin",
    idp: person.issuer,
    sub: person.subject,
    scope: scopes.join(" "),
    iat: now,
    exp: now + LIFETIME_SECONDS,
    jti: randomUUID(),
  });
  // JWTs carry r and s side by side. Node's default is DER.
  const signature = sign("sha256", Buffer.from(`${header}.${claims}`), { key, dsaEncoding: "ieee-p1363" });
  return `${header}.${claims}.${signature.toString("base64url")}`;
}
