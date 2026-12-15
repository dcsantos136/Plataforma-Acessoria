// Banco de perguntas determinístico. As respostas são comparadas com medições sintéticas,
// sem chamadas externas, nomes reais ou reaproveitamento das respostas esperadas pela aplicação.
export async function audit({coachRequest,continueReply,remember,executionSummary,planRequest,localHelp,guidance,env,db}) {
  const groups={}, errors=[],unique=new Set();
  function verify(group,question,ok,actual){
    unique.add(question);
    const score=groups[group]??={passed:0,total:0};
    score.total++;
    if(ok)score.passed++;
    else errors.push([group,question,actual]);
  }
  const trainer={role:"treinador(a)",user_id:"coach"};
  const roster=[{id:"a",name:"João Silva"},{id:"b",name:"Ana Santos"}];
  db.exec(`DELETE FROM workouts;DELETE FROM running_session_reports;DELETE FROM running_publications;
  INSERT INTO workouts (id,trainer_id,athlete_id,workout_date,status,execution_outcome,modality,recorded_duration_minutes,recorded_distance_km) VALUES
  ('A','coach','a','2026-12-15','completed','completed','Corrida',30,5),
  ('B','coach','a','2026-12-14','completed','partial','Corrida',12,2),
  ('C','coach','b','2026-12-14','completed','completed','Corrida',25,5),
  ('D','coach','b','2026-12-15','completed','completed','Corrida',20,4),
  ('E','coach','a','2026-12-07','completed','completed','Corrida',6,1),
  ('F','coach','b','2026-12-07','completed','completed','Corrida',10,2),
  ('H','other','a','2026-12-14','completed','completed','Corrida',900,900),
  ('I','coach','d','2026-12-14','completed','completed','Corrida',800,800);`);
  async function turn(previous,text) {
    const follow=continueReply(previous,text,trainer.role);
    if(follow?.text) return follow;
    const action=coachRequest(previous,follow?.requestText||text,"",roster);
    if (!action?.request) return action?.local;
    const result=await executionSummary(env,trainer,action.request,"2026-12-15");
    return {...result,role:"assistant",text:result.answer,executionPeriod:result.table?action.request.period:null};
  }
  const ranges=[
    ["hoje","15/12/2026",30,5,20,4],["ontem","14/12/2026",12,2,25,5],
    ["nos últimos 7 dias","09/12/2026 a 15/12/2026",42,7,45,9],
    ["nos últimos 14 dias","02/12/2026 a 15/12/2026",48,8,55,11],
    ["na semana passada","07/12/2026 a 13/12/2026",6,1,10,2],
    ["nesta semana","14/12/2026 a 15/12/2026",42,7,45,9],
    ["este mês","01/12/2026 a 15/12/2026",48,8,55,11]
  ];
  const kinds=[
    ["tempos e km de execução","both"],["tempo e distância","both"],["duração e quilometragem","both"],
    ["minutos e quilômetros","both"],["km e tempo total","both"],["tempo total","time"],
    ["duração","time"],["minutos registrados","time"],["quilometragem total","distance"],
    ["km","distance"],["distâncias percorridas","distance"],["pace médio","pace"]
  ];
  const persons=[["da equipe","equipe automática","all"],["do João","O João","a"],["da Ana Santos","Ana Santos","b"]];
  for(const [day,label,ta,da,tb,dbb] of ranges){
    const prompt="Quero ver as execuções de treino "+day;
    const pending=await turn(null,prompt);
    verify("selecao",prompt,pending?.executionContext?.target==="all" && pending?.analysisPeriod===label && pending?.table?.rows.length===3,pending?.text);
    for(const [suffix,reply,id] of persons){
      const summary=id==="all"?pending:await turn(pending,reply);
      const rowsFor=kind=>{
        const row=(name,min,km,pace)=>[name,...(kind==="both"?[min+" min",km+" km"]:kind==="time"?[min+" min"]:kind==="distance"?[km+" km"]:[pace+" min/km"])];
        const a=row("João Silva",ta,da,"6:00"),b=row("Ana Santos",tb,dbb,"5:00");
        return id==="all"?[a,b]:id==="a"?[a]:[b];
      };
      const correct=(r,kind)=>{
        const rows=r?.table?.rows;
        return r?.analysisPeriod===label && rows?.length===(id==="all"?3:1)
          && rowsFor(kind).every(([name,...expected])=>rows.some(row=>row[0]===name && expected.every(v=>row.includes(v))))
          && (id!=="all" || rows.some(row=>row[0]==="Bia" && row.includes("—")));
      };
      verify("resumos",prompt+" → "+reply,summary?.analysisPeriod===label && summary?.table?.rows.length===(id==="all"?3:1) && summary.table.rows.some(row=>row[0]===(id==="b"?"Ana Santos":"João Silva")),summary?.text);
      for (const [what,kind] of kinds) {
        for(const prefix of ["Mostre","Me dê","Quero ver","Por favor, informe"]){
          const direct=prefix+" "+what+" "+suffix+" "+day;
          const r=await turn(null,direct);
          verify("diretas",direct,correct(r,kind),r?.text);
        }
        for(const prefix of ["E","Agora","Me dê","Pode mostrar","Mostre só","Quero também","Você pode me mostrar"]){
          const question=prefix+" "+what+"?";
          const r=await turn(summary,question);
          verify("contexto",prompt+" → "+reply+" → "+question,correct(r,kind),r?.text);
        }
      }
      const detail=await turn(summary,"Me de os tempos e km de execução");
      const after=await turn(detail,"Ok");
      const next=await turn(after,"E o pace médio?");
      verify("multiplas_etapas",prompt+" → "+reply+" → tempos → OK → pace",correct(detail,"both") && correct(next,"pace"),next?.text);
      for(const q of ["Como funciona a Agenda?","Como posso melhorar meu ritmo?","Vou correr 5 km amanhã","Como registro uma execução?","E a previsão do tempo?","Qual o tempo para 5 km?","Qual a diferença entre ritmo e velocidade?","Qual a minha senha?","Qual a distância prevista?","E o tempo de recuperação?","Quero falar de outro assunto","Como registrar feedback?"]){
        const r=await turn(summary,q);
        verify("mudanca_assunto",prompt+" → "+reply+" → "+q,!r?.table && !r?.pendingExecution && !r?.askExecutionTarget,r?.text);
      }
    }
  }
  // Outras rotas do produto, com critérios independentes do texto exato.
  const bot=(answer,goal)=>({text:answer,role:"assistant",memory:remember({answer,goal},"")});
  for(const [name,route,detail] of [["Agenda","calendar",/dia do treino/],["Relatórios","reports",/período/],["Feedbacks","feedback",/conversa/],["Meus treinos","workouts",/sessão/],["Meu perfil","profile",/dados/]]){
    for(const no of ["Ainda não","Não achei","Não consegui","Onde fica?","Não encontrei"]){
      const question="Você conseguiu localizar "+name+"?";
      const nav=continueReply(bot(question),no,"atleta");
      for(const yes of ["Sim","Ok, consegui!","Agora foi","Já entrei","Funcionou","Deu certo","Achei"]){
        const r=continueReply(nav,yes,"atleta");
        verify("navegacao",[question,no,yes].join(" → "),nav?.suggestions?.[0]?.route===route && detail.test(r?.text),r?.text);
      }
    }
  }
  const p=bot(guidance("como melhorar meu pace","ritmo").text,"ritmo");
  for(const [option,expected] of [["a primeira",/quilômetro/],["a segunda",/começo/],["as duas",/quilômetro.*começo/s],["a última",/começo/],["2ª",/começo/]]){
    for(const ending of ["","!","?","..."," 😊"]){
      const r=continueReply(p,option+ending,"atleta");
      verify("preferencias",option+ending,expected.test(r?.text),r?.text);
    }
  }
  for(const prompt of ["dicas para o treino","qual o pace do treino","qual a distancia da corrida","quais os blocos do treino","qual a duracao da sessao","qual a intensidade do treino"]){
    for(const [q,d] of [["hoje","2026-12-15"],["amanha","2026-12-16"],["depois de amanha","2026-12-17"],["18/12","2026-12-18"],["2026-12-19","2026-12-19"]]){
      const text=prompt+" de "+q;
      verify("data_prescricao",text,planRequest(text,"2026-12-15")?.start===d);
    }
  }
  for(const role of ["atleta","treinador(a)"]) for(const [q,key] of [["esqueci minha senha",/senha/i],["nao aparece o treino",/agenda/i],["como revogar a permissao do vito",/dados|confirm/i],["como publicar a semana",/calculadora/i],["meu cpf",/privacidade/i]]){
    const r=localHelp(q,role);
    verify("ajuda",role+" → "+q,key.test(r),r);
  }
  for(const role of ["atleta","treinador(a)"]) for(const [text,expected] of [
    ["Qual a diferença entre duração prevista e duração registrada?",/32 min/],
    ["Sem registro significa que o atleta faltou?",/não confirma falta/],
    ["Como se calcula o pace médio com várias corridas?",/6:00 min\/km/],
    ["Como posso interpretar o esforço percebido na corrida?",/mesma pessoa/],
    ["O que é execução parcial?",/parte do treino/],
    ["Qual a diferença entre pace e velocidade?",/10 km\/h/]
  ]) {
    const q=text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
    const answer=localHelp(q,role);
    const after=continueReply({role:"assistant",executionPeriod:7,executionContext:{target:"all",period:7}},text,role);
    verify("conceitos",role+" → "+text,expected.test(answer),answer);
    verify("conceitos_apos_consulta",role+" → Resumo → "+text,expected.test(after?.text),after?.text);
  }
  return {groups,unique:unique.size,errors};
}
