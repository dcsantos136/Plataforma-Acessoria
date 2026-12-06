const encoder = new TextEncoder();

const hex = bytes => [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, "0")).join("");
const sha256 = async value => hex(await crypto.subtle.digest("SHA-256", typeof value === "string" ? encoder.encode(value) : value));
const hmac = async (key, value) => new Uint8Array(await crypto.subtle.sign("HMAC", key, typeof value === "string" ? encoder.encode(value) : value));
const importHmacKey = value => crypto.subtle.importKey("raw", value, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
const awsEncode = value => encodeURIComponent(value).replace(/[!'()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);

function objectUrl(bucket, region, key) {
  const path = key.split("/").map(awsEncode).join("/");
  return new URL(`https://${bucket}.s3.${region}.amazonaws.com/${path}`);
}

async function signedRequest(env, method, key, body) {
  const bucket = env.S3_BUCKET;
  const region = env.AWS_REGION || "us-east-2";
  const accessKey = env.AWS_ACCESS_KEY_ID;
  const secretKey = env.AWS_SECRET_ACCESS_KEY;
  if (!bucket || !accessKey || !secretKey) throw new Error("Armazenamento de fotos não configurado.");

  const url = objectUrl(bucket, region, key);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const date = amzDate.slice(0, 8);
  const payloadHash = await sha256(body || new Uint8Array());
  const headers = new Headers({ "x-amz-content-sha256": payloadHash, "x-amz-date": amzDate });
  if (body) headers.set("content-type", "image/webp");
  if (env.AWS_SESSION_TOKEN) headers.set("x-amz-security-token", env.AWS_SESSION_TOKEN);

  const canonicalHeaders = [["host", url.host], ...[...headers.entries()].map(([name, value]) => [name.toLowerCase(), value.trim().replace(/\s+/g, " ")])]
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const signedHeaders = canonicalHeaders.map(([name]) => name).join(";");
  const canonicalHeaderText = canonicalHeaders.map(([name, value]) => `${name}:${value}\n`).join("");
  const canonicalRequest = [method, url.pathname, "", canonicalHeaderText, signedHeaders, payloadHash].join("\n");
  const scope = `${date}/${region}/s3/aws4_request`;
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${await sha256(canonicalRequest)}`;
  const dateKey = await hmac(await importHmacKey(encoder.encode(`AWS4${secretKey}`)), date);
  const regionKey = await hmac(await importHmacKey(dateKey), region);
  const serviceKey = await hmac(await importHmacKey(regionKey), "s3");
  const signingKey = await hmac(await importHmacKey(serviceKey), "aws4_request");
  const signature = hex(await hmac(await importHmacKey(signingKey), stringToSign));
  headers.set("authorization", `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`);

  const response = await fetch(url, { method, headers, body: body || undefined });
  if (!response.ok) {
    const details = await response.clone().text().catch(() => "");
    const code = details.match(/<Code>([^<]+)<\/Code>/)?.[1] || "unknown";
    console.error("S3 profile photo request failed", { method, status: response.status, code, requestId: response.headers.get("x-amz-request-id") });
  }
  return response;
}

export const putProfilePhoto = (env, userId, image) => signedRequest(env, "PUT", `profile-photos/${userId}.webp`, image);
export const getProfilePhoto = (env, userId) => signedRequest(env, "GET", `profile-photos/${userId}.webp`);
export const deleteProfilePhoto = (env, userId) => signedRequest(env, "DELETE", `profile-photos/${userId}.webp`);
