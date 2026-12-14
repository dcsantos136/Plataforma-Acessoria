import {requireUser,reply,sameOrigin,rateLimit,parseJson} from "../_lib/auth.js";
import {sendEmail,emailIsConfigured} from "../_lib/email.js";

export async function onRequest({request,env}){
  const {user,error}=await requireUser(request,env);
  if(error)return error;
  const athlete=user.role==="atleta";
  if(!athlete && user.role!=="treinador(a)")return reply({error:"Sem acesso"},403);
  if(request.method==="POST"){
    if(!await sameOrigin(request,env))return reply({error:"Origem inválida"},403);
    if(!await rateLimit(env,request,"support",6,900))return reply({error:"Aguarde para enviar outra solicitação."},429);
    const data=await parseJson(request);
    if(!["Problema","Sugestão","Contato"].includes(data?.kind)||["category","title","description","page"].some((k,i)=>typeof data[k]!=="string"||!data[k].trim()||data[k].length>[60,100,2000,60][i]))return reply({error:"Revise os campos."},400);
    if(emailIsConfigured(env))try{
      const id=await sendEmail(env,{from:env.EMAIL_FROM,to:"administracao@vetrafit.com.br",idempotencyKey:crypto.randomUUID(),
        message:{subject:"Vetra · "+data.kind,text:[user.email,data.page,data.category,data.title,data.description].join("\n\n")},errorMessage:"Falha no envio"});
      if(id)return reply({ok:true});
    }catch{}
    return reply({error:"Envio indisponível. Tente novamente ou escreva para administracao@vetrafit.com.br."},503);
  }
  if(request.method!=="GET")return reply({},405);
  const q=new URL(request.url).searchParams.get("q")?.trim().slice(0,80)||"";
  const items=[];
  const norm=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const add=(group,title,desc,route)=>{if(norm(title+" "+desc).includes(norm(q)))items.push({group,title,desc,route})};
  const routes=athlete?{dashboard:"Início · Meu espaço",coaches:"Meu treinador",integrations:"Relógios e apps","running-week":"Minha semana",reports:"Minha evolução"}:{dashboard:"Início · Painel",athletes:"Meus atletas",calculator:"Calculadora de corrida",administration:"Gestão da assessoria",reports:"Relatórios"};
  Object.assign(routes,{calendar:"Agenda",workouts:athlete?"Meus treinos":"Planos e treinos",records:athlete?"Histórico · Registros":"Registros",profile:"Meu perfil",feedback:"Retornos · Feedbacks",settings:"Configurações",notifications:"Notificações",conversations:"Mensagens · Conversas"});
  const tutorials={
    "Primeiros passos":"Abra o painel e escolha Agenda para consultar a semana.",
    "Cadastro e acesso":"Use Esqueci minha senha no acesso e abra o link recebido por e-mail.",
    ...(athlete?{"Relógios e integrações":"Em Relógios e apps, escolha o serviço, conecte sua conta e sincronize o relógio."}:{"Gestão de atletas":"Em Meus atletas, procure pelo nome e abra a ficha do atleta vinculado."}),
    "Prescrição de treinos":athlete?"Abra Meus treinos para consultar o ritmo e as etapas publicadas.":"Na Calculadora, selecione o atleta, revise as zonas e confirme a semana antes de publicar.",
    "Agenda":athlete?"Selecione o dia e abra a sessão para registrar a execução.":"Selecione a semana e abra um treino para revisar a prescrição.",
    "Indicadores e evolução":athlete?"Em Minha evolução, confira o período e os registros de cada medida.":"Em Relatórios, consulte os indicadores da sua carteira.",
    "Inteligência artificial":"Abra o Vito pelo balão azul. O uso do histórico depende de autorização do atleta."
  };
  if(q){
    const who=athlete?"athlete_id":"trainer_id";
    const other=athlete?"trainer_id":"athlete_id";
    const rows=await env.DB.prepare(`SELECT u.id,u.name FROM trainer_athletes ta JOIN users u ON u.id=ta.${other}
      WHERE ta.${who}=? AND ta.status='active' AND instr(lower(u.name),lower(?))>0 ORDER BY u.name LIMIT 4`).bind(user.user_id,q).all();
    for(const u of rows.results)add(athlete?"Treinadores":"Atletas",u.name,athlete?"Treinador vinculado":"Perfil do atleta",athlete?"coaches":"athlete-profile?id="+encodeURIComponent(u.id));
    const scope=`s.${who}=? AND EXISTS(SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=s.trainer_id AND ta.athlete_id=s.athlete_id AND ta.status='active')`;
    const sessions=await env.DB.prepare(`SELECT s.id,s.title,s.workout_date FROM workouts s WHERE ${scope} AND s.cancelled_at IS NULL
      ${athlete?"AND s.status IN ('released','completed','missed')":""} AND instr(lower(s.title||' '||s.workout_date),lower(?))>0
      UNION ALL SELECT s.id,s.title,s.workout_date FROM running_publication_sessions s JOIN running_publications p ON p.id=s.publication_id
      WHERE ${scope} AND p.published_at IS NOT NULL AND p.version=(SELECT MAX(version) FROM running_publications WHERE trainer_id=s.trainer_id AND athlete_id=s.athlete_id AND week_start=p.week_start AND published_at IS NOT NULL)
      AND instr(lower(s.title||' '||s.workout_date),lower(?))>0 ORDER BY workout_date DESC LIMIT 5`).bind(user.user_id,q,user.user_id,q).all();
    for(const s of sessions.results){
      const d=new Date(s.workout_date+"T12:00Z");
      d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
      add("Treinos",s.title,s.workout_date,"calendar?week="+d.toISOString().slice(0,10)+"&day="+s.workout_date+"&workout="+encodeURIComponent(s.id));
    }
  }
  for(const [route,title] of Object.entries(routes))add(route==="reports"?"Relatórios":route==="calendar"?"Agenda":"Funcionalidades",title,"Abrir "+title,route);
  for(const [title,desc] of Object.entries(tutorials))add("Tutoriais",title,desc,null);
  return reply({items:items.slice(0,q?14:8),tutorials},200,{"cache-control":"private, no-store"});
}
