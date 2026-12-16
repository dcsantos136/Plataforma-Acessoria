import {releaseDue} from '../functions/_lib/studio-plans.js'
import {flushStudio} from '../functions/_lib/studio-delivery.js'
export default {async scheduled(event,env){
  try{await releaseDue(env)}finally{await flushStudio(env)}
}}
