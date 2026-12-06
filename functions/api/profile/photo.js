import { reply, requireUser, sameOrigin } from "../../_lib/auth.js";
import { deleteProfilePhoto, getProfilePhoto, putProfilePhoto } from "../../_lib/s3.js";

const MAX_BYTES = 350 * 1024;
const allowedGender = new Set(["feminino", "masculino", "nao_binario", "prefiro_nao_informar"]);
const validId = value => typeof value === "string" && value.length >= 10 && value.length <= 80;
const notFound = () => reply({ error: "Foto não encontrada." }, 404);

async function canViewPhoto(env, user, targetId) {
  if (targetId === user.user_id) return true;
  if (!validId(targetId)) return false;
  if (user.role === "treinador(a)") {
    return Boolean(await env.DB.prepare("SELECT 1 FROM trainer_athletes WHERE trainer_id=? AND athlete_id=? AND status='active'").bind(user.user_id, targetId).first());
  }
  if (user.role === "atleta") {
    return Boolean(await env.DB.prepare("SELECT 1 FROM trainer_athletes WHERE athlete_id=? AND trainer_id=? AND status='active'").bind(user.user_id, targetId).first());
  }
  return false;
}

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env);
  if (error) return error;
  const targetId = new URL(request.url).searchParams.get("userId") || user.user_id;
  if (!await canViewPhoto(env, user, targetId)) return notFound();
  const object = await env.DB.prepare("SELECT profile_photo,profile_photo_key FROM users WHERE id=? AND (profile_photo IS NOT NULL OR profile_photo_key IS NOT NULL)").bind(targetId).first();
  if (!object) return notFound();
  let image;
  if (object.profile_photo_key) {
    try {
      const stored = await getProfilePhoto(env, targetId);
      if (!stored.ok) return stored.status === 404 ? notFound() : reply({ error: "Não foi possível carregar a foto agora." }, 502);
      image = await stored.arrayBuffer();
    } catch {
      return reply({ error: "Armazenamento de fotos indisponível." }, 502);
    }
  } else {
    image = object.profile_photo;
  }
  if (!image) return notFound();
  return new Response(image, { headers: {
    "content-type": "image/webp",
    "cache-control": "private, no-store, max-age=0",
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; sandbox",
    "cross-origin-resource-policy": "same-origin",
  } });
}

export async function onRequestPost({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  const { user, error } = await requireUser(request, env);
  if (error) return error;
  const declared = Number(request.headers.get("content-length") || 0);
  if (request.headers.get("content-type") !== "image/webp" || declared > MAX_BYTES) return reply({ error: "A foto precisa ser uma imagem WebP de até 350 KB." }, 400);
  const image = new Uint8Array(await request.arrayBuffer());
  if (image.byteLength < 16 || image.byteLength > MAX_BYTES || image[0] !== 0x52 || image[1] !== 0x49 || image[2] !== 0x46 || image[3] !== 0x46 || image[8] !== 0x57 || image[9] !== 0x45 || image[10] !== 0x42 || image[11] !== 0x50) {
    return reply({ error: "Não foi possível validar a foto. Escolha uma imagem válida." }, 400);
  }
  try {
    const stored = await putProfilePhoto(env, user.user_id, image);
    if (!stored.ok) return reply({ error: "Não foi possível salvar a foto no armazenamento." }, 502);
  } catch {
    return reply({ error: "Armazenamento de fotos indisponível." }, 502);
  }
  await env.DB.prepare("UPDATE users SET profile_photo=NULL,profile_photo_key=?,profile_photo_updated_at=? WHERE id=?").bind(`profile-photos/${user.user_id}.webp`, new Date().toISOString(), user.user_id).run();
  return reply({ ok: true });
}

export async function onRequestDelete({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  const { user, error } = await requireUser(request, env);
  if (error) return error;
  try {
    const stored = await deleteProfilePhoto(env, user.user_id);
    if (!stored.ok && stored.status !== 404) return reply({ error: "Não foi possível remover a foto do armazenamento." }, 502);
  } catch {
    return reply({ error: "Armazenamento de fotos indisponível." }, 502);
  }
  await env.DB.prepare("UPDATE users SET profile_photo=NULL,profile_photo_key=NULL,profile_photo_updated_at=NULL WHERE id=?").bind(user.user_id).run();
  return reply({ ok: true });
}
