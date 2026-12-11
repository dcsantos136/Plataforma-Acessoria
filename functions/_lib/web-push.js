const encoder = new TextEncoder();
const decode = value => Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - value.length % 4) % 4)), c => c.charCodeAt(0));
const encode = value => { let s = ""; for (const b of value) s += String.fromCharCode(b); return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/g, ""); };
const concat = (...arrays) => { const out = new Uint8Array(arrays.reduce((n, a) => n + a.length, 0)); let offset = 0; for (const a of arrays) { out.set(a, offset); offset += a.length; } return out; };
async function hkdf(ikm, salt, info, length) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8));
}
function publicJwk(raw) {
  if (raw.length !== 65 || raw[0] !== 4) throw new Error("Invalid VAPID public key");
  return { kty: "EC", crv: "P-256", x: encode(raw.slice(1, 33)), y: encode(raw.slice(33)), ext: true };
}
async function vapidToken(env, audience) {
  const pub = decode(env.VAPID_PUBLIC_KEY), coordinates = publicJwk(pub);
  const header = encode(encoder.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const now = Math.floor(Date.now() / 1000);
  const claims = encode(encoder.encode(JSON.stringify({ aud: audience, exp: now + 12 * 60 * 60, sub: "mailto:noreply@vetrafit.com.br" })));
  const unsigned = header + "." + claims;
  const key = await crypto.subtle.importKey("jwk", { ...coordinates, d: env.VAPID_PRIVATE_KEY }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, encoder.encode(unsigned)));
  return unsigned + "." + encode(signature);
}
async function encryptPayload(subscription, payload) {
  const uaPublic = decode(subscription.p256dh), authSecret = decode(subscription.auth);
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ephemeral = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, ephemeral.privateKey, 256));
  const serverPublic = new Uint8Array(await crypto.subtle.exportKey("raw", ephemeral.publicKey));
  const authInfo = concat(encoder.encode("WebPush: info\0"), uaPublic, serverPublic);
  const ikm = await hkdf(shared, authSecret, authInfo, 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyInfo = concat(encoder.encode("Content-Encoding: aes128gcm\0"), serverPublic);
  const actualCek = await hkdf(ikm, salt, keyInfo, 16);
  const actualNonce = await hkdf(ikm, salt, encoder.encode("Content-Encoding: nonce\0"), 12);
  const aesKey = await crypto.subtle.importKey("raw", actualCek, "AES-GCM", false, ["encrypt"]);
  const body = concat(encoder.encode(JSON.stringify(payload)), new Uint8Array([2]));
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: actualNonce, tagLength: 128 }, aesKey, body));
  const header = new Uint8Array(21); header.set(salt, 0); new DataView(header.buffer).setUint32(16, 4096); header[20] = serverPublic.length;
  return concat(header, serverPublic, encrypted);
}
export async function sendPushToUser(env, userId, payload) {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return;
  const rows = await env.DB.prepare("SELECT endpoint_hash,endpoint,p256dh,auth FROM push_subscriptions WHERE user_id=?").bind(userId).all();
  await Promise.all((rows.results || []).map(async row => {
    try {
      const endpoint = new URL(row.endpoint);
      const provider = endpoint.hostname === "fcm.googleapis.com" || endpoint.hostname === "web.push.apple.com" ||
        endpoint.hostname.endsWith(".push.services.mozilla.com") || endpoint.hostname.endsWith(".notify.windows.com");
      if (endpoint.protocol !== "https:" || !provider) throw new Error("Invalid push endpoint");
      const token = await vapidToken(env, endpoint.origin);
      const body = await encryptPayload(row, payload);
      const response = await fetch(endpoint, { method: "POST", headers: { authorization: "vapid t=" + token + ", k=" + env.VAPID_PUBLIC_KEY, "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: "60", urgency: "normal" }, body });
      if (response.status === 404 || response.status === 410) await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint_hash=?").bind(row.endpoint_hash).run();
    } catch { /* Push indisponível não pode interromper a gravação do treino. */ }
  }));
}
