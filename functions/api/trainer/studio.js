import {studioVito} from '../../_lib/studio-vito.js'
import {requireUser,sameOrigin,parseJson,reply} from '../../_lib/auth.js'
import {loadStudio,saveStudio} from '../../_lib/studio-data.js'
import {studioPlans} from '../../_lib/studio-plans.js'
import {flushStudio,deliveryList} from '../../_lib/studio-delivery.js'
import {panelToday} from '../../_lib/panel.js'

async function api({request,env,waitUntil}){
  const post=request.method==='POST'
  if(post && !await sameOrigin(request,env))return reply({error:'Origem inválida.'},403)
  const {user,error}=await requireUser(request,env,'treinador(a)')
  if(error)return error
  try{
    const data=post?await parseJson(request):{action:'list'}
    if(!data?.action)return reply({error:'Revise os dados enviados.'},400)
    if(['group','template','draft'].includes(data.action))return reply(await saveStudio(env,user,data))
    const state=await loadStudio(env,user)
    if(data.action==='vito')return reply(await studioVito(env,user,state,data,await studioPlans(env,user,state,{action:'list'})))
    if(data.action==='retry'){
      if(!data.id)return reply({error:'Selecione uma sessão.'},400)
      await flushStudio(env,user.user_id,data.id)
      return reply({ok:true})
    }
    if(!['list','entry-preview','preview','publish','release','edit','zones','duplicate'].includes(data.action))return reply({error:'Operação inválida.'},400)
    if(data.action==='publish'&&!data.review)return reply({error:'Revise o lote antes de publicar.'},400)
    const result=await studioPlans(env,user,state,data)
    if(!post)return reply({...state,...result,today:panelToday(),deliveries:await deliveryList(env,user.user_id)})
    if(data.confirmed===true && ['publish','release','edit','zones'].includes(data.action))
      waitUntil(flushStudio(env,user.user_id).catch(()=>console.warn('Studio: fila pendente')))
    return reply(result)
  }catch(e){
    const status=Number(e.status)||500
    if(status===500)console.warn("Studio",e.name)
    return reply({error:status>=500?'Studio indisponível. Confira a conexão e tente novamente.':e.message},status)
  }
}
export const onRequestGet=api,onRequestPost=api
