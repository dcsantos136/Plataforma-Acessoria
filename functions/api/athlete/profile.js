import { reply,parseJson,requireUser,sameOrigin } from "../../_lib/auth.js";

export async function onRequestGet({request,env}) {
  const {user,error}=await requireUser(request,env,"atleta"); if(error) return error;
  const row=await env.DB.prepare("SELECT birth_date,weight_kg,height_cm,health_notes,health_data_consent_at,profile_completed_at,training_goal,goal_target_date,training_group,primary_modality,watch_model,created_at FROM athlete_profiles WHERE user_id=?").bind(user.user_id).first();
  const coaches=await env.DB.prepare("SELECT u.id,u.name,u.gender,cp.organization,cp.specialty,cp.bio,ta.created_at AS linked_at FROM trainer_athletes ta JOIN users u ON u.id=ta.trainer_id LEFT JOIN coach_profiles cp ON cp.user_id=u.id WHERE ta.athlete_id=? AND ta.status='active' ORDER BY ta.created_at DESC").bind(user.user_id).all();
  const hasPhoto=Boolean(await env.DB.prepare("SELECT 1 AS has_photo FROM users WHERE id=? AND (profile_photo IS NOT NULL OR profile_photo_key IS NOT NULL)").bind(user.user_id).first());
  return reply({profile:row || {birth_date:null,weight_kg:null,height_cm:null,health_notes:"",health_data_consent_at:null,profile_completed_at:null,training_goal:"",goal_target_date:null,training_group:null,primary_modality:null,watch_model:null,created_at:null},complete:Boolean(row?.profile_completed_at),gender:user.gender||"prefiro_nao_informar",hasPhoto,coaches:coaches.results||[]});
}

export async function onRequestPatch({request,env}) {
  if (!await sameOrigin(request,env)) return reply({error:"Origem não autorizada."},403);
  const {user,error}=await requireUser(request,env,"atleta"); if(error) return error;
  const data=await parseJson(request);
  const birthDate=String(data?.birthDate || ""),weight=Number(data?.weightKg),height=Number(data?.heightCm),notes=String(data?.healthNotes || "").trim(),share=data?.shareProfile===true,trainingGoal=String(data?.trainingGoal||"").trim(),goalTargetDate=String(data?.goalTargetDate||"").trim(),gender=String(data?.gender||user.gender||"prefiro_nao_informar"),watchModel=String(data?.watchModel||"").trim();
  let dateRoundTrip="";
  try { dateRoundTrip=new Date(birthDate+"T00:00:00Z").toISOString().slice(0,10); } catch {}
  const dateOk=/^\d{4}-\d{2}-\d{2}$/.test(birthDate) && dateRoundTrip===birthDate && birthDate<=new Date().toISOString().slice(0,10) && birthDate>=new Date(Date.now()-120*365.25*86400000).toISOString().slice(0,10);
  if (!dateOk) return reply({error:"Informe uma data de nascimento válida."},400);
  if (!Number.isFinite(weight) || weight<20 || weight>350) return reply({error:"Informe um peso entre 20 e 350 kg."},400);
  if (!Number.isFinite(height) || height<100 || height>250) return reply({error:"Informe uma altura entre 100 e 250 cm."},400);
  if (watchModel.length>80 || /[<>\x00-\x1f]/.test(watchModel)) return reply({error:"Informe o modelo do relógio com até 80 caracteres."},400);
  if (notes.length>1200) return reply({error:"As observações podem ter até 1.200 caracteres."},400); if (trainingGoal.length>200) return reply({error:"O objetivo pode ter até 200 caracteres."},400); if (!['feminino','masculino','nao_binario','prefiro_nao_informar'].includes(gender)) return reply({error:"Escolha uma opção válida para gênero."},400); if (goalTargetDate) { let targetRoundTrip=""; try { targetRoundTrip=new Date(goalTargetDate+"T00:00:00Z").toISOString().slice(0,10); } catch {} if (!/^\d{4}-\d{2}-\d{2}$/.test(goalTargetDate) || targetRoundTrip!==goalTargetDate) return reply({error:"Informe uma data válida para seu objetivo."},400); }
  const current=await env.DB.prepare("SELECT profile_completed_at FROM athlete_profiles WHERE user_id=?").bind(user.user_id).first();
  if (!current?.profile_completed_at && !share) return reply({error:"Para concluir o perfil, confirme que seu treinador pode consultar estes dados para orientar seus treinos."},400);
  const now=new Date().toISOString();
  await env.DB.prepare("UPDATE athlete_profiles SET birth_date=?,weight_kg=?,height_cm=?,health_notes=?,health_data_consent_at=?,profile_completed_at=COALESCE(profile_completed_at,?),training_goal=?,goal_target_date=?,watch_model=? WHERE user_id=?")
    .bind(birthDate,weight,height,share?notes:"",share?now:null,now,trainingGoal,goalTargetDate||null,watchModel||null,user.user_id).run();
  await env.DB.prepare("UPDATE users SET gender=? WHERE id=?").bind(gender,user.user_id).run();
  return reply({ok:true,complete:true,shared:share});
}
