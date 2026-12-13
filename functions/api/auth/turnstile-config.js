import { reply } from "../../_lib/auth.js";

export async function onRequestGet({env}) {
  return reply({siteKey: String(env.TURNSTILE_SITE_KEY || "")});
}
