import { clerkClient } from "@clerk/nextjs/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { hostedClaudeClientId, isPilotProduct, pageScopes, pilotConfig, pilotProducts, readScopes } from "@/lib/pilot-config";
import { authorizeProduct, withPilotStore } from "@/lib/pilot-store";
import { habitAssertion } from "@/lib/workshop-assertion";

function denial(status: number) {
  return Response.json({}, { status, headers: { "Cache-Control": "no-store" } });
}

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

function epochSeconds(timestamp: number) {
  return timestamp > 100_000_000_000 ? Math.floor(timestamp / 1000) : timestamp;
}

export async function POST(request: Request, context: { params: Promise<{ product: string }> }) {
  const { product } = await context.params;
  if (!isPilotProduct(product)) return denial(404);
  const config = pilotConfig(product);
  const serviceKey = request.headers.get("X-Creekmasons-Service-Key");
  if (!config || !serviceKey || !timingSafeEqual(digest(serviceKey), digest(config.serviceKey))) {
    return denial(404);
  }
  const authorization = request.headers.get("Authorization") ?? "";
  const match = /^Bearer (oat_[^\s]+)$/i.exec(authorization);
  if (!match || authorization.length > 4096) {
    return denial(401);
  }

  try {
    const clerk = await clerkClient();
    // The configured Clerk instance verifies the opaque token online.
    // Require its verified audience even when the token has a valid Clerk identity.
    const token = await clerk.idPOAuthAccessToken.verify(match[1]);
    const expiration = token.expiration;
    if (token.revoked || token.expired || !expiration || !token.id || !token.subject
      || !Number.isSafeInteger(token.createdAt) || !Number.isSafeInteger(expiration)
      || token.aud?.length !== 1 || token.aud[0] !== config.resource || token.act) {
      return denial(401);
    }
    const readsOnly = [config.webClientId, config.widgetsClientId].includes(token.clientId);
    if (!readsOnly && ![config.clientId, config.localClientId, hostedClaudeClientId].includes(token.clientId)) {
      return denial(403);
    }
    // What this client may ever have, whatever its token says. The page and the widgets can
    // only look, except where a page has a scope of its own, which no other client gets.
    const allowed: readonly string[] = token.clientId === config.webClientId ? pageScopes(product)
      : readsOnly ? readScopes(product) : pilotProducts[product].scopes;
    const now = Math.floor(Date.now() / 1000);
    const result = withPilotStore(config.path, (db) => {
      const grant = authorizeProduct(db, product, {
        issuer: config.issuer,
        subject: token.subject,
        clientId: token.clientId,
        id: token.id,
        createdAt: epochSeconds(token.createdAt),
        expiresAt: epochSeconds(expiration),
        scopes: token.scopes.filter((scope) => allowed.includes(scope)),
        signsInAfresh: readsOnly,
      }, now);
      if (!grant || product !== "habit") return grant;
      try {
        const assertion = habitAssertion(db, { issuer: config.issuer, subject: token.subject }, grant.scopes, now);
        return { ...grant, assertion };
      } catch {
        // Habit Goblin's own list needs no note. The reason stays out of the log,
        // because an error may quote the key.
        console.error("A Habit grant was answered without its Workshop note.");
        return grant;
      }
    });
    return result
      ? Response.json(result, { headers: { "Cache-Control": "no-store" } })
      : denial(403);
  } catch (error) {
    if (error && typeof error === "object" && "status" in error &&
      (error.status === 400 || error.status === 401 || error.status === 404)) {
      return denial(401);
    }
    return denial(503);
  }
}
