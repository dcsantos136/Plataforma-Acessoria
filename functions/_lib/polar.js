import { openToken } from "./wearables.js";

export const polarConfigured = env => Boolean(env.APP_BASE_URL && env.POLAR_CLIENT_ID &&
  env.POLAR_CLIENT_SECRET && env.WEARABLES_ENCRYPTION_KEY);
export const polarRedirect = env => env.APP_BASE_URL + "/api/athlete/integrations/polar/callback";
export const polarNow = () => Math.floor(Date.now() / 1000);

export function polarFetch(path, access, method = "GET", body) {
  return fetch("https://www.polaraccesslink.com/v3/" + path, {
    method, redirect: "manual", signal: AbortSignal.timeout(10000),
    headers: { accept: "application/json", authorization: "Bearer " + access,
      ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
}

export async function polarExchange(env, code) {
  const response = await fetch("https://polarremote.com/v2/oauth2/token", {
    method: "POST", redirect: "manual", signal: AbortSignal.timeout(10000),
    headers: { accept: "application/json", "content-type": "application/x-www-form-urlencoded",
      authorization: "Basic " + btoa(env.POLAR_CLIENT_ID + ":" + env.POLAR_CLIENT_SECRET) },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: polarRedirect(env) }),
  });
  const token = await response.json().catch(() => null);
  if (!response.ok) {
    const known = ["invalid_client","invalid_grant","invalid_request","unauthorized_client","invalid_scope"];
    const code = known.includes(token?.error) ? token.error : "http-" + response.status;
    throw Object.assign(new Error("Polar token exchange failed"), { polarCode: code });
  }
  const account = String(token?.x_user_id ?? "");
  const expires = Number(token?.expires_in);
  if (!/^\d{1,24}$/.test(account) || typeof token?.access_token !== "string" ||
      !token.access_token || !Number.isSafeInteger(expires) || expires <= 0) throw Object.assign(new Error("Invalid Polar token response"), { polarCode: "response" });
  return { account, access: token.access_token, expiresAt: polarNow() + expires };
}

export async function registerPolarUser(token, memberId) {
  const response = await polarFetch("users", token.access, "POST", { "member-id": memberId });
  const registered = response.status === 409 ? await polarFetch("users/" + token.account, token.access) : response;
  if (!registered.ok) {
    throw Object.assign(new Error("Polar user registration failed"), { polarCode: "http-" + registered.status });
  }
  const profile = await registered.json();
  if (String(profile["polar-user-id"]) !== token.account || profile["member-id"] !== memberId) {
    throw Object.assign(new Error("Polar registration belongs to a different account"), { polarCode: "identity" });
  }
}

function normalizeExercise(exercise) {
  const { id, start_time: start, start_time_utc_offset: offset, distance } = exercise ?? {};
  if (typeof id !== "string" || !id || id.length > 256 || typeof start !== "string") return null;
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(start);
  if (!hasZone && (!Number.isInteger(offset) || Math.abs(offset) > 840)) return null;
  const time = Date.parse(hasZone ? start : start + "Z") - (hasZone ? 0 : offset * 60000);
  if (!Number.isFinite(time)) return null;
  const duration = String(exercise.duration ?? "").match(/^P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/);
  const seconds = duration ? Number(duration[1] || 0) * 86400 + Number(duration[2] || 0) * 3600 +
    Number(duration[3] || 0) * 60 + Number(duration[4] || 0) : null;
  const sport = exercise.detailed_sport_info || exercise.sport;
  const title = typeof sport === "string" ? sport.replaceAll("_"," ").slice(0,160) : "Atividade Polar";
  return { id, title, startedAt: new Date(time).toISOString(),
    seconds: Number.isFinite(seconds) ? seconds : null,
    meters: Number.isFinite(distance) && distance >= 0 ? distance : null };
}

export async function syncPolar(env, connection) {
  const access = await openToken(env, connection.access_enc);
  const response = await polarFetch("exercises", access);
  if ([401, 403].includes(response.status)) return { expired: true };
  if (!response.ok) throw new Error("Polar exercise request failed");
  const raw = response.status === 204 ? [] : await response.json();
  if (!Array.isArray(raw)) throw new Error("Invalid Polar exercise response");
  const activities = raw.map(normalizeExercise).filter(Boolean);
  const active = "user_id=? AND account=? AND access_enc=? AND expired=0";
  const owner = [connection.user_id, connection.account, connection.access_enc];
  for (let i = 0; i < activities.length; i += 40) {
    await env.DB.batch(activities.slice(i,i+40).map(activity => env.DB.prepare(`INSERT INTO polar_activities
      (account,id,title,started_at,duration_seconds,distance_meters)
      SELECT account,?,?,?,?,? FROM polar_connections WHERE ${active}
      ON CONFLICT(account,id) DO UPDATE SET title=excluded.title,started_at=excluded.started_at,
      duration_seconds=excluded.duration_seconds,distance_meters=excluded.distance_meters`)
      .bind(activity.id,activity.title,activity.startedAt,activity.seconds,activity.meters,...owner)));
  }
  const result = await env.DB.prepare(`UPDATE polar_connections SET last_sync_at=? WHERE ${active}`)
    .bind(new Date().toISOString(),...owner).run();
  if (!result.meta?.changes) throw new Error("Polar connection changed");
  return { expired: false };
}
