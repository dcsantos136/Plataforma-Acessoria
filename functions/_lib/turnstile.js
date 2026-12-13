export async function verifyTurnstile(env, token, request, fetcher=fetch) {
  if (!env.TURNSTILE_SITE_KEY) return {configured:false,valid:true};
  if (!env.TURNSTILE_SECRET_KEY) return {configured:true,valid:false,unavailable:true};
  if (typeof token !== "string" || !token || token.length > 2048) return {configured:true,valid:false};
  try {
    const body = new URLSearchParams({secret:env.TURNSTILE_SECRET_KEY,response:token});
    const ip=request.headers.get("CF-Connecting-IP");
    if (ip) body.set("remoteip",ip);
    const response=await fetcher("https://challenges.cloudflare.com/turnstile/v0/siteverify",{
      method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body,
      signal:AbortSignal.timeout(8000)
    });
    if (!response.ok) return {configured:true,valid:false,unavailable:true};
    const result=await response.json();
    const host=new URL(request.url).hostname;
    return {configured:true,valid:result.success===true && result.hostname===host && result.action==="login"};
  } catch { return {configured:true,valid:false,unavailable:true}; }
}
