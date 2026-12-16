import {releaseDue} from '../_lib/studio-plans.js'
import {flushStudio} from '../_lib/studio-delivery.js'
const issuer='https://token.actions.githubusercontent.com'
const repo='dcsantos136/Plataforma-Acessoria'
const bytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
const decode=s=>JSON.parse(new TextDecoder().decode(bytes(s)))
let keys,expires=0
async function authorized(request){
 const token=request.headers.get('Authorization')||''
 if(!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(token)||token.length>12000)return false
 const [h,p,s]=token.slice(7).split('.'),head=decode(h),c=decode(p),now=Date.now()/1000
 if(head.alg!=='RS256'||c.iss!==issuer||c.aud!=='vetra-studio'||c.repository!==repo||
    c.ref!=='refs/heads/main'||c.workflow_ref!==repo+'/.github/workflows/studio.yml@refs/heads/main'||
    !['schedule','workflow_dispatch','push'].includes(c.event_name)||!(c.exp>now&&c.nbf<=now+10&&c.iat>now-600))return false
 if(!keys||expires<now){
  const r=await fetch(issuer+'/.well-known/jwks',{redirect:'error'})
  if(!r.ok)return false
  keys=(await r.json()).keys;expires=now+300
 }
 const k=keys.find(x=>x.kid===head.kid&&x.kty==='RSA')
 if(!k)return false
 const key=await crypto.subtle.importKey('jwk',k,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify'])
 return crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,bytes(s),new TextEncoder().encode(h+'.'+p))
}
export async function onRequestPost({request,env}){
 if(new URL(request.url).hostname!=='vetrafit.com.br'||!await authorized(request).catch(()=>false))return new Response(null,{status:403})
 const result=await releaseDue(env)
 await flushStudio(env)
 return Response.json(result,{status:result.failed?503:200})
}
