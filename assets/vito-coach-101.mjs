// A memória pertence à conversa aberta. O histórico de mensagens não é enviado ao modelo.
const fold = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()
  .replace(/[*_`]/g,"").replace(/\s+/g," ").trim();
const plain = s => fold(s).replace(/[.?!,… ]+$/,"");
const say = (text,suggestions=[]) => ({role:"assistant",text,suggestions});
const all = /^(?:(?:quero |gostaria de |pode )?(?:ver|consultar|mostrar|analisar|mostre|liste|traga) (?:as execucoes |os treinos )?)?(?:(?:de|para) )?(?:todos|todas|todos os (?:meus )?(?:atletas|alunos|altetas)|todas as atletas|(?:a )?(?:equipe|turma)(?: toda| inteira)?|toda a (?:minha )?equipe)$/;
const execution = /\b(?:execucoes|execucao|treinos? (?:executados?|realizados?|feitos?|concluidos?|pendentes?)|quem (?:treinou|correu|concluiu|executou)|cumprimento dos treinos)\b/;
const guide = /^(?:como (?:eu )?(?:registro|registrar|consulto|consultar|vejo|ver|acesso|funciona)|onde |o que (?:e|significa)|como orientar)/;
const periodPattern = /\b(?:nos |dos |nas |das |na |da |de |os |no |do |n)?(?:ultimos? \d+ dias?|\d+ dias?|hoje|ontem|esta semana|essa semana|ultima semana|semana passada|semana atual|este mes|esse mes|semana|mes atual)\b/g;
function windowFor(q, fallback) {
  if (/\b(?:amanha|ano|mes passado|semanas|meses)\b|\d[/-]\d|\b(?:em|de) (?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/.test(q)) return null;
  const days=q.match(/\b(\d+) dias?\b/);
  if (/compar/.test(q)) {
    if (days && ![7,28].includes(Number(days[1]))) return null;
    return days?.[1]==="28"?"compare28":"compare7";
  }
  if (days) return [7,14,28,30,60,90].includes(Number(days[1])) ? Number(days[1]) : null;
  if (/\bontem\b/.test(q)) return "yesterday";
  if (/\bhoje\b/.test(q)) return "today";
  if (/ultima semana|semana passada/.test(q)) return "lastWeek";
  if (/\bsemana\b/.test(q)) return "week";
  if (/\bmes\b/.test(q)) return "month";
  return fallback;
}
const audienceQuestion = period => ({
  ...say("**Para qual atleta?** Responda com o nome, por exemplo “o João”, ou diga “todos os atletas”. Vou consultar apenas os registros autorizados para esta pergunta.",
    [{label:"Todos os atletas",prompt:"Todos os atletas"},{label:"Cancelar",prompt:"Cancelar"}]),
  pendingExecution:period
});

export function coachRequest(previous,text,confirmed,athletes=[]) {
  const q=plain(text);
  const pending=previous?.pendingExecution || (previous?.choosePeriod && 7);
  const prior=previous?.executionPeriod;
  const fresh=execution.test(q) && !guide.test(q);
  if (pending && guide.test(q)) return null;
  if(!pending && !fresh && !(prior && (all.test(q) || /^(?:e )?(?:o |a |do |da |para |de |nos |os ultimos |ontem|hoje|na semana|esta semana|semana passada|ultimos )/.test(q)))) return null;
  if (/\b(?:dor|dores|lesao|febre|tontura|sintomas?|peito|saude|remedio|senha|cpf|email|medico)\b|@/.test(q)) return null;
  if (/^(?:cancelar|cancela|deixa|esquece|nenhum|nao|deixa pra la)$/.test(q)) return {local:say("Consulta cancelada. Nenhum registro foi consultado.")};
  if(!fresh && /^(?:como |o que |qual |onde |por que |me explique |mudar |quero saber |agora (?:quero|vamos) )/.test(q)) return null;
  if (!fresh && /^(?:como|qual|onde|quem|por que|quando|o que)\b/.test(q)) return null;
  if (/\b(?:exceto|menos o|menos a|tirando|excluindo|com excecao|somente quem|apenas quem)\b/.test(q))
    return {local:audienceQuestion(pending||prior||7)};
  const period=windowFor(q,fresh?7:(pending||prior));
  if (!period) return {local:{...say("Posso consultar hoje, ontem, esta semana, a semana passada, este mês ou os últimos 7, 14, 28, 30, 60 ou 90 dias. Qual período você quer?"),choosePeriod:true}};
  let target=q.replace(/^e /,"").replace(periodPattern,"").replace(/[, ]+$/,"").trim();
  if (fresh) {
    const suffix=target.match(/(?:execuco?es|execucao|treinos?|concluidos?|realizados?|executados?|feitos?|pendentes?) (?:d[oa]s?|de|para) (.+)$/);
    target=suffix?.[1]?.replace(/^(?:treinos?|corrida) (?:d[oa]s?|de|para) /,"")||"";
    if (/^(?:treinos?|corrida|atletas?|meus atletas|treinos? com os .*|semana anterior)$/.test(target)) target="";
    if (/\b(?:todos (?:os )?(?:meus )?atletas|toda a equipe|equipe toda|todos os alunos)\b/.test(q) || /\bde todos$/.test(q)) target="todos";
  }
  target=target.replace(/^(?:quero ver |quero |mostre |para )?(?:do |da |de |o |a )?(?:atleta )?/,"").replace(/ por favor$/,"").trim();
  const request=(kind,value)=>({request:{target:kind,value,period}});
  if (all.test(q.replace(/^e /,"")) || all.test(target) || target==="todos") return request("all");

  if (/^(?:anterior|ultima|com os anteriores|os|a|na|do|de|da)$/.test(target)) target="";
  if (confirmed && !target) return request("id",confirmed);
  if (!target || /^(?:sim|ok|ainda nao|ele|ela|um atleta|alguem)$/.test(target)) return {local:audienceQuestion(period)};
  const known=athletes.some(a=>fold(a.name)===target || fold(a.name).startsWith(target+" "));
  if (!known && !fresh && !pending && !/^(?:e )?(?:o |a |do |da |para |de )/.test(q)) return null;
  if (!known && /\b(?:ritmo|pace|agenda|velocidade|distancia|relatorios|esforco|feedback|meu|minha|como|qual|treinos|calculadora)\b/.test(target) && !fresh) return null;
  if (!/^[a-z][a-z '-]{0,119}$/.test(target)) return {local:audienceQuestion(period)};
  return request("name",target);
}

const themes = [
  ["sustentar",/manter (?:o )?(?:ritmo|pace)|sustentar|ritmo ate o fim/,"manter o ritmo","Compare o começo e o fim de percursos parecidos. Veja se o ritmo caiu perto de uma subida ou se o esforço aumentou mesmo no plano."],
  ["ritmo",/velocidade|mais rapid|\bpace\b|\britmo\b/,"ritmo","Compare o tempo por quilômetro em percursos parecidos. Se o tempo diminuiu com esforço semelhante, isso pode indicar progresso."],
  ["distancia",/distancia|mais longe|resistencia|quilometr|tempo em movimento/,"resistência","Observe em que trecho fica difícil manter o esforço confortável. Compare esse ponto entre corridas de duração e percurso semelhantes."],
  ["esforco",/esforco|cansaco|fadiga/,"esforço","Compare como se sentiu no mesmo trecho de duas corridas parecidas. Anote se o esforço mudou no início, no meio ou no fim."],
  ["regularidade",/rotina|frequencia|regularidade|consistencia|horario|disposicao/,"regularidade","Compare o que estava na agenda com as sessões registradas. Separe os dias sem registro daqueles em que o treino não foi feito."],
  ["evolucao",/progresso|evolucao|desempenho|performance|melhorar/,"evolução","Escolha um indicador por vez. Compare o ritmo, a distância ou o esforço em condições semelhantes antes de concluir se houve mudança."],
  ["agenda",/agenda|proximo treino|semana|planejad/,"agenda","Abra a Agenda, selecione o dia e confira se há uma sessão publicada para essa data.","calendar"],
  ["registros",/execu|regist|treino|sessao|historico/,"execução de treinos","Confira o que estava previsto e o que foi registrado. Uma sessão sem registro não significa que o treino foi perdido.","records"],
  ["relogio",/relogio|sincroniz|dispositivo/,"sincronização","Confira a conexão em Relógios e apps e a atividade no aplicativo de origem. Depois, sincronize novamente."],
  ["feedback",/feedback|comentario/,"feedback","Abra a conversa da sessão e descreva como o treino foi realizado e em que trecho o esforço mudou.","feedback"],
  ["recuperacao",/descanso|recupera|sono/,"recuperação","Anote como foi o descanso e compare o esforço em sessões parecidas. Discuta os registros com o treinador antes de ajustar a rotina."],
  ["planejamento",/calculadora|planejamento|prescricao|publicar/,"planejamento","Confira o objetivo da sessão e a semana selecionada antes de conferir a publicação na Agenda."],
  ["convite",/convite|vinculo|assessoria|carteira/,"vínculo","Confira a assessoria e se o convite ainda está pendente. Se o vínculo não aparecer, confirme com a equipe se foi usado o e-mail correto."],
  ["dados",/privacidade|permissao|consentimento|compartilhamento/,"privacidade","No cabeçalho do Vito, abra **Dados** para conferir o que está selecionado. Responder aqui não muda as permissões."],
  ["perfil",/perfil|conta/,"perfil","Abra o menu da conta e escolha Meu perfil para conferir as informações cadastradas.","profile"]
];
const findTheme = key=>themes.find(t=>t[0]===key);
const infer = text=>themes.find(t=>t[1].test(text));
function askLine(answer) {
  const clean=String(answer||"").replace(/^>.*$/gm,"").replace(/\[([^\]]+)\]\(#[^)]+\)/g,"$1").trim();
  return /\?[*_\s]*$/.test(clean) ? fold(clean.split(/[.!;\n?]+/).filter(x=>fold(x)).at(-1)) : "";
}
export function remember(result,text) {
  const question=askLine(result.answer);
  const options=question.includes(" ou ") ? question.split(/,|\bou\b/).map(x=>infer(x)?.[0]).filter(Boolean) : [];
  const theme=findTheme(result.goal)||findTheme(result.topic)||infer(plain(text))||infer(question)||infer(plain(result.answer));
  return {topic:theme?.[0],options:[...new Set(options)],question:!!question};
}

export function continueReply(previous,text,role) {
  if (!previous || previous.role!=="assistant" || previous.retry || previous.pendingExecution) return null;
  const q=plain(text);
  const question=askLine(previous.text);
  const memory=previous.memory || remember({answer:previous.text},"");
  const choices=memory.options||[];
  const ordinal=q.match(/^(?:a |o |quero a |prefiro a )?(primeir[oa]|segund[oa]|terceir[oa]|1|2|3)(?: opcao)?$/);
  const yes=/^(?:sim|claro|pode|pode ser|quero|quero sim|ja consegui|consegui|sim por favor|sim, por favor|isso|pode mostrar|por favor)$/.test(q);
  const no=/^(?:ainda nao|nao|nao consegui|nao sei|nao achei|nao encontrei|nem sempre|nao quero)$/.test(q);
  const explain=/^(?:por que|como assim|como faco|como fazer|mais detalhes|explique(?: melhor)?|me explica|pode explicar|nao entendi|de um exemplo|um exemplo|e depois|detalhe|pode detalhar|e agora)$/.test(q);
  const brief=/^(?:(?:quero|prefiro|e|o|a|mais|melhorar|ganhar) )*(?:velocidade|rapido|mais rapido|correr mais rapido|correr mais longe|ir mais longe|longe|distancia|resistencia|ritmo|pace|manter o ritmo(?: ate o fim)?|menos esforco|esforco|regularidade|consistencia|desempenho|evolucao|descanso|recuperacao|agenda|horario|disposicao|treino planejado|atividade do relogio|no inicio|no meio|no fim|no final|na subida|tempo em movimento)$/.test(q);
  // Somente o assunto reconhecido é retomado. Não interpolar nomes ou texto da resposta anterior.
  const ongoing=findTheme(memory.topic);
  if (ongoing && !previous.executionPeriod && /^(?:e se |e (?:para|no|na|nos|nas|com|em) |como (?:faco|posso) (?:isso|esse|essa)|isso (?:vale|muda|funciona)|pode (?:explicar|detalhar) )/.test(q)
      && !/\b(?:dor|lesao|saude|sintoma|febre|senha|medicamento|doenca|cpf|outro assunto|agenda|treinador|atleta|perfil|conta|feedback|treinos|historico|registros|semana|ontem|hoje)\b|@/.test(q)
      && (!infer(q) || infer(q)[0]===ongoing[0]) && text.length<240) {
    return {requestText:text+" (assunto: "+ongoing[2]+")"};
  }
  if (!(yes||no||ordinal||brief||explain||/^(?:os |nos |dos )?(?:ultimos )?(?:7|28)(?: dias)?$/.test(q))) return null;
  if ((yes||no||ordinal) && !question) return null;
  if (/\b(?:dor|lesao|sintoma|medicamento|saude|emergencia|diagnostico|senha|email|cpf)\b/.test(question)) return null;
  const periods = [...question.matchAll(/\b(7|28)\b/g)].map(m=>m[1]);
  const periodChoice = q.match(/^(?:os |nos |dos )?(?:ultimos )?(7|28)(?: dias)?$/);
  if (question && /dias/.test(question) && /compar|periodo|execu|treino/.test(question) &&
      (periodChoice || (ordinal && periods.length===2))) {
    const days = periodChoice?.[1] || periods[/primeir|1/.test(q)?0:1];
    return {requestText:"Compare as execuções dos últimos "+days+" dias com os "+days+" dias anteriores."};
  }
  if (periodChoice || (ordinal && choices.length<2)) return null;
  const idx=ordinal && ["primeiro","primeira","1"].includes(ordinal[1])?0:ordinal && ["segundo","segunda","2"].includes(ordinal[1])?1:2;
  const selected=ordinal?findTheme(choices[idx]):brief?infer(q.replace(/^mais rapido$/,"velocidade").replace(/^longe$/,"mais longe")):null;
  const theme=selected||infer(question)||findTheme(memory.topic);
  if (!theme || (!question && brief && !memory.topic)) return null;
  const coach=role==="treinador(a)";
  const [key,,title,tip,route]=theme;
  const answer=(body,suggestions=[])=>({...say(body,suggestions),memory:{topic:key,options:[]}});
  if (choices.length>1 && (yes||no||ordinal&&!selected)) {
    const labels=choices.map(t=>findTheme(t)[2]);
    return {...answer("Qual opção você prefere: "+labels.join(" ou ")+"?",labels.map(label=>({label,prompt:label}))),memory};
  }
  const offer=/\b(quer|gostaria|posso|prefere|deseja)\b/.test(question);
  if (yes && offer && /abrir|localizar|encontrar|acessar/.test(question) && route) {
    return answer("Use o botão abaixo para abrir a tela.",[{label:"Abrir "+(route==="calendar"?"Agenda":title),route,closeChat:true}]);
  }
  if (no && offer && q!=="nao sei") return answer("Tudo bem. Podemos deixar esse ponto de lado. O que você quer explorar agora?");
  if (yes && offer && /\b(analisar|comparar|consultar|buscar|mostrar|ver)\b/.test(question) && /\b(seus|suas|historico|registros|atleta|semana|periodos|treinos)\b/.test(question)) {
    const prompt=/compar/.test(question)?(question.includes("28")?"Compare as execuções dos últimos 28 dias com os 28 dias anteriores.":"Compare as execuções dos últimos 7 dias com os 7 dias anteriores."):coach?"Quero ver as execuções dos treinos.":"Mostre meus treinos recentes.";
    return {requestText:prompt};
  }
  if (/\b(no inicio|no meio|no fim|no final|na subida)\b/.test(q)) {
    return answer("Como a mudança aconteceu "+q+", compare esse trecho com o mesmo ponto de outra corrida. O terreno e o ritmo de entrada eram parecidos?");
  }
  if (brief && /horario|disposicao/.test(q)) return answer(/horario/.test(q)?"Confira na Agenda quais sessões coincidiram com compromissos. Leve ao treinador os horários em que consegue manter a rotina.":"Registre como estava sua disposição antes de correr e como se sentiu no fim. Veja se o padrão se repete nos mesmos dias.");
  if (key==="agenda" && no && /treino|sessao/.test(question))
    return answer(coach?"Confira a data e se a semana foi publicada para o atleta escolhido.":"Confira o dia na **Agenda**. Se o treino não aparecer, pergunte ao treinador se a semana já foi publicada.",[{label:"Abrir Agenda",route:"calendar",closeChat:true}]);
  const actions=route?[{label:"Abrir "+(route==="calendar"?"Agenda":title),route,closeChat:true}]:[];
  if (explain && previous.memory?.explained) return answer("Qual ponto sobre "+title+" você quer entender melhor?");
  const examples={ritmo:"Imagine duas corridas no mesmo trajeto. Se a segunda levou menos tempo com o mesmo esforço, o ritmo melhorou.",distancia:"Se o esforço aumentava na metade de um percurso e agora só aumenta perto do fim em condições parecidas, isso pode indicar ganho de resistência.",esforco:"Duas corridas com o mesmo tempo podem exigir esforços diferentes. Anote como se sentiu em cada uma.",regularidade:"Três sessões previstas e duas registradas deixam uma sessão para conferir. Só o registro permite distinguir uma falta de uma atividade ainda não lançada."};
  const prefix=no?"Nesse caso, comece pelo que consegue observar. ":yes&&!offer?"Use essa observação como referência. ":"";
  const result=answer(prefix+(explain && examples[key] || tip),actions);
  result.memory.explained=explain;
  return result;
}
