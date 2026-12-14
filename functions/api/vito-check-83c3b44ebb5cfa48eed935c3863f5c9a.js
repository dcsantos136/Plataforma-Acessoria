export async function onRequestGet({env}) {
 const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(env.GEMINI_API_KEY?.trim().slice(-4)||""));
 return Response.json({matches:Array.from(new Uint8Array(hash)).join(",")==="22,60,185,87,58,4,3,53,22,137,219,51,132,248,73,76,198,90,146,113,188,216,152,209,162,63,129,144,96,26,107,238"},{headers:{"Cache-Control":"no-store"}});
}