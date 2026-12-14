export async function onRequestGet({request,env,params}){
 if(!/^[a-z0-9._]{3,30}$/.test(params.handle))return new Response("Perfil indisponível.",{status:404});
 const url=new URL("/sport",request.url);
 const page=await env.ASSETS.fetch(url);
 const response=new Response(page.body,page);
 response.headers.set("Cache-Control","private,no-store");
 response.headers.set("X-Robots-Tag","noindex");
 return response;
}