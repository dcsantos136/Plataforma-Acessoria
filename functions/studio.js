import {requireUser} from './_lib/auth.js'
export async function onRequestGet({env,request}){
 const {error}=await requireUser(request,env,"treinador(a)")
 if(error)return error
 const html=await env.ASSETS.fetch(new URL('/assets/studio-shell.txt',request.url),{redirect:"manual"})
 if(!html.ok)return new Response("Studio indisponível",{status:503})
 return new Response(html.body,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"private, no-store"}})
}
