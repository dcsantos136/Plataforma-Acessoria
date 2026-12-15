import {trainingHelp} from "./vito-training-help.mjs";
// A memória pertence à conversa aberta. O histórico de mensagens não é enviado ao modelo.
const fold = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()
  .replace(/[*_`]/g,"").replace(/\s+/g," ").trim();
const plain = s => fold(s).replace(/[.?!,… ]+$/,"");
const say = (text,suggestions=[]) => ({role:"assistant",text,suggestions});
const all = /^(?:(?:quero |gostaria de |pode )?(?:ver|consultar|mostrar|analisar|mostre|liste|traga) (?:as execucoes |os treinos )?)?(?:(?:de|para) )?(?:todos|todas|todos os (?:meus )?(?:atletas|alunos|altetas)|todas as atletas|(?:a )?(?:equipe|turma)(?: toda| inteira)?|toda a (?:minha )?equipe)$/;
const execution = /\b(?:execucoes|execucao|treinos? (?:foram )?(?:executados?|realizados?|feitos?|concluidos?|pendentes?)|quem (?:treinou|correu|concluiu|executou)|(?:alunos|atletas) (?:treinaram|correram|concluiram|executaram)|cumprimento dos treinos)\b/;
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
  if (/\b(?:hoje|do dia)\b/.test(q)) return "today";
  if (/ultima semana|semana passada/.test(q)) return "lastWeek";
  if (/\bsemana\b/.test(q)) return "week";
  if (/\bmes\b/.test(q)) return "month";
  return fallback;
}
const audienceQuestion = (period,view="summary",metric="both") => ({
  ...say("**Para qual atleta?**",
    [{label:"Todos os atletas",prompt:"Todos os atletas"},{label:"Cancelar",prompt:"Cancelar"}]),
  pendingExecution:period,pendingView:view,pendingMetric:metric
});

const timeWords=/\b(?:tempos?|duracao|duracoes|minutos?|horas?|minutagem)\b/;
const distanceWords=/\b(?:km|kms|quilometros?|quilometragem|quilometragens|distancias?|volume)\b/;
const sessionWords=/\b(?:por (?:treino|sessao|dia|execucao)|cada (?:treino|sessao|dia|execucao)|treino a treino|individualmente|dia a dia|detalh\w*|separad\w*)\b/;
const teamWords=/\b(?:todos(?: os (?:meus )?(?:atletas|alunos|altetas))?|todas as atletas|todo mundo|equipe(?: inteira| toda)?|turma(?: inteira| toda)?|time todo)$/;
const otherTopic=/\b(?:dor|dores|lesao|febre|tontura|sintomas?|peito|saude|remedio|senha|cpf|email|medico|clima|previsao|chuva|chover|agenda|prescrit\w*|previst\w*|planejad\w*|amanha|melhorar|aumentar|reduzir|feedback|calculadora|sincronizar|relogio|recuperacao|prova|privacidade|permissao|outra coisa|mudar de assunto)\b|@/;
const unsupportedFilter=/\b(?:exceto|menos|tirando|excluindo|com excecao|somente quem|apenas quem|sem|salvo|que nao|nao quero|nao inclua|nao mostre|na verdade|quer dizer|mas|(?:apenas|so|somente) os (?!kms?\b|tempos?\b|minutos?\b|quilometros?\b))\b|\btodos\b.*\b(?:com|que|do grupo|da turma|da equipe|da assessoria|da categoria|da classe|da cidade)\b/;

function executionTarget(text,athletes) {
  // Remover apenas termos da consulta. Uma referência nova não pode cair na última seleção.
  const reduced=text.replace(periodPattern," ").replace(/\s+/g," ").trim()
    .replace(/^(?:e |agora |tambem )+/,"").replace(/(?:,? por favor| tambem)$/,"").trim();
  if (all.test(reduced)) return {target:"all"};
  const names=[...new Set(athletes.map(person=>fold(person.name)).filter(Boolean))];
  const full=names.filter(n=>(" "+reduced+" ").includes(" "+n+" "));
  if (full.length>1 || full.length && teamWords.test(reduced)) return {ambiguous:true};
  if (full.length===1 && reduced.endsWith(full[0]) && !/\b(?:e|ou) (?:o |a )?[a-z]+ (?:e|ou) /.test(reduced) && !/\b(?:todos|equipe|turma)\b/.test(reduced)){
    const before=reduced.slice(0,-full[0].length).trim();
    if (!before || /\b(?:do|da|de|para|atleta|o|a)$/.test(before) && !/\b(?:ou|e) (?:o|a)$/.test(before.replace(/^e /,"")))
      return {target:"name",value:full[0],known:true};
  }
  const candidate=reduced
    .replace(/\b(?:um |uma )?(?:resumo|visao geral|relatorio|panorama|analise)\b/g," ")
    .replace(/\b(?:saber|visualizar|visualize|acompanhe|manda|envie|receber|concluiu|concluiram|executou|executaram|do dia)\b/g," ")
    .replace(/\b(?:por (?:treino|sessao|dia|execucao|atleta)|treino a treino|dia a dia|cada (?:treino|sessao|dia|execucao)|de cada (?:atleta|um)|de novo)\b/g," ")
    .replace(/\b(?:voce|dar|passar|passe|quero|gostaria|ver|veja|consultar|consulto|mostrar|mostre|liste|listar|traga|informe|informa|manda|mande|pode|favor|diga|digam|de|me|qual|quais|foi|foram|fez|fizeram|percorrid[oa]s?|corridos?|teve|tem|tiveram|quanto|quantos|quantas|correu|correram|percorreu|percorreram|durou|duraram|treinou|treinaram|gostaria|sao|total|totais|tempos?|duracao|duracoes|minutos?|horas?|minutagem|kms?|quilometros?|quilometragem|quilometragens|distancias?|volume|ritmo|pace|medio|media|treinos?|corridas?|sessoes|sessao|execucao|execucoes|executad[oa]s?|realizad[oa]s?|feit[oa]s?|concluid[oa]s?|pendentes?|registrad[oa]s?|cumprimento|quem|como|andam|andou|esta|estao|analisar|analise|compare|comparar|comparacao|com|anterior|anteriores|resumo|contagem|novamente|resuma|detalh\w*|separad\w*|individualmente|por|dados|mais|tambem|progresso|historico|relatorio|relatorios|resumir|resumo|resuma|situacao|acompanhar|aconteceu|liste|nessas?|nesses?|disso|desse|dessas|desses|mesmo|periodo|apenas|so|somente|cada|soma|somados|geral|dias?|ate|aqui|atletas?|alun[oa]s?|meus|minhas?|que|deles|delas|dele|dela|isso)\b/g," ")
    .replace(/[,:;+/]/g," ").replace(/\s+/g," ").trim()
    .replace(/^(?:(?:a|o|as|os|e|do|da|dos|das|na|no|nas|nos|para|pra|em|ao|aos|pelo|pela) +)+/,"")
    .replace(/(?:^| )(?:(?:a|o|as|os|e|do|da|dos|das|na|no|nas|nos|para|pra|em|ao|aos|pelo|pela)\b *)+$/,"").trim();
  if (!candidate) return /\b(?:(?:meus|dos|os|minhas|das|as) (?:alun[oa]s|atletas)|minha equipe|de todos)\b/.test(reduced)?{target:"all"}:null;
  if (/^(?:equipe|toda equipe|turma|time|todos|todas|todos juntos|todos alunos|turma toda|equipe toda|equipe inteira|todo mundo|time todo)$/.test(candidate)) return {target:"all"};
  if (all.test(candidate)) return {target:"all"};
  const known=names.some(n=>n===candidate || n.startsWith(candidate+" "));
  if (!known && (/\b(?:primeir[ao]|segund[ao]|terceir[ao]|ambos|ambas|dois|duas|e|outro|outra|obrigad[oa]|ninguem|talvez|voce|depois|tanto faz|ele|ela|alguem|sim|nao|todos|equipe|turma)\b/.test(candidate)
      || !/^[a-z][a-z '-]{0,119}$/.test(candidate))) return {ambiguous:true};
  return {target:"name",value:candidate,known};
}

export function coachRequest(previous,text,confirmed,athletes=[]) {
  const q=plain(text).replace(/^nao,? agora (?:eu )?quero /,"")
    .replace(/\btodos os (?:meus )?(?:alunos|atletas) da (?:minha )?(?:equipe|turma)(?=$| (?:hoje|ontem|de hoje|de ontem)$)/,"todos");
  if (trainingHelp(q)) return null;
  if (/\b(?:alunos|atletas|equipe|turma)\b/.test(q) && /^(?:quem sao|quais sao|quantos|liste|mostre|ver)\b/.test(q) && !/trein|execu|resumo|periodo|registro|hoje|ontem|pace|corre|conclu/.test(q) && !timeWords.test(q) && !distanceWords.test(q)) return null;
  if(previous?.endContext || previous?.retry) previous=null;
  const prior=previous?.executionContext;
  const pending=previous?.pendingExecution || previous?.choosePeriod;
  if (/\b\d+(?:[.,]\d+)?\s*(?:km|quilometros?)\b|\b(?:meu|minha|minhas|eu|minha equipe de apoio)\b(?! equipe| turma| alunas| atletas)/.test(q) || otherTopic.test(q) || guide.test(q) || /^(?:como (?:posso|faco|calcular|melhoro)|por que|o que|onde|me explique|me ensine|para que|explique)\b/.test(q)) return null;
  const time=timeWords.test(q),distance=distanceWords.test(q),pace=/\bpace\b/.test(q);
  const metrics=time || distance || pace;
  const bySession=sessionWords.test(q);
  const fresh=execution.test(q);
  const shortMetric=q.split(" ").every(word=>/^(?:e|mostre|quero|ver|me|de|os|as|o|a|qual|foi|total|do|da|tempo|tempos|distancia|km|quilometragem|duracao|pace|medio|hoje|ontem|por|treino|atleta|semana|passada|nos|ultimos|dias|\d+)$/.test(word));
  const periodOnly=/^(?:(?:e|agora|para|nos|na|no|da|de|em|os) )*(?:hoje|ontem|(?:esta |essa |ultima )?semana(?: passada| atual)?|(?:este |esse )?mes(?: atual)?|(?:ultimos )?\d+ dias?)$/.test(q);
  const summary=/\b(?:resumo|contagem|quantos treinos|quantas execucoes)\b/.test(q);
  const switching=/^(?:e |agora )?(?:o |a |do |da |para |de |so |apenas )/.test(q) || all.test(q) || teamWords.test(q);
  if (!prior && !pending && !fresh && !(metrics && (shortMetric || confirmed || /\b(?:atletas?|alunos?|equipe|treinos?|corridas?|executad\w*|realizad\w*|percorr\w*|correu|correram|treinou|treinaram|todos|do|da|de)\b/.test(q)))) return null;
  if (!prior && !pending && !fresh && /^(?:qual (?:e )?a diferenca|como |por que |o que |quero melhorar|quero correr|dicas|quero aumentar)/.test(q)) return null;
  if (/^(?:cancelar|cancela|deixa|esquece(?: isso)?|nenhum(?: deles)?|nao(?: quero(?: mais)?)?|deixa pra la|pare|parar|desisti)(?: por favor)?$/.test(simple(q)))
    return {local:say("Consulta cancelada. Nenhum registro foi consultado.")};
  if (prior && /^(?:ok|entendi|obrigad[oa]|valeu|certo|beleza|perfeito|👍)$/.test(q))
    return {local:{...say(/obrigad|valeu/.test(q)?"Por nada!":"Combinado!"),executionContext:prior,executionPeriod:prior.period}};
  const again=prior && /^(?:e )?(?:ele|ela|dele|dela|deles|delas|os mesmos|a mesma|o mesmo|por atleta|por favor|em detalhes|de novo|resuma|agora os totais|totais|total)$/.test(q);
  const unsupportedMeasure=/\b(?:tempo em movimento|tempo parado|tempo de pausa|cadencia|frequencia cardiaca|elevacao|altimetria)\b/.test(q);
  const nameOnly=prior && athletes.some(a=>fold(a.name)===q || fold(a.name).startsWith(q+" "));
  if (prior && !(fresh || metrics || bySession || periodOnly || summary || switching || again || nameOnly || unsupportedFilter.test(q) || unsupportedMeasure)) return null;
  const period=windowFor(q,previous?.pendingExecution || prior?.period || 7);
  const view=bySession?"sessions":metrics?"metrics":summary || fresh?"summary":previous?.pendingView || prior?.view || "summary";
  const metric=metrics?(pace?"pace":time && distance?"both":time?"time":"distance"):previous?.pendingMetric || prior?.metric || "both";
  const ask=()=>({local:audienceQuestion(period,view,metric)});
  if (!period) return {local:{...say("Qual período você quer consultar? Posso verificar hoje, ontem, esta semana, a semana passada, este mês ou os últimos 7, 14, 28, 30, 60 ou 90 dias."),choosePeriod:true,pendingView:view,pendingMetric:metric,executionContext:prior}};
  if (unsupportedMeasure && (prior || pending || fresh))
    return {local:{...say("Aqui consigo consultar o tempo registrado e a distância das execuções. Não tenho essa medição separada."),executionContext:prior,executionPeriod:prior?.period}};
  if (unsupportedFilter.test(q)) {
    const retry=ask();
    retry.local.text="Não consultei nenhum registro. Consigo consultar um atleta por vez ou a equipe inteira, sem filtros. Qual nome você quer consultar?";
    retry.local.suggestions=retry.local.suggestions.filter(item=>item.prompt==="Cancelar");
    return retry;
  }
  if (pending && (completed.test(simple(q)) || /^(?:ok|entendi|obrigad[oa]|valeu|pronto|sim|claro|pode ser|nao sei|quero sim)(?: obrigad[oa]| valeu)?$/.test(simple(q)))) return ask();
  const explicit=periodOnly || again ? null : executionTarget(q,athletes);
  if (explicit?.target==="name" && !explicit.known && !pending && !metrics && !fresh && !bySession && !switching && !summary) return null;
  if (explicit?.ambiguous || (!explicit && prior?.target==="all" && /\b(?:ele|ela|dele|dela)\b/.test(q))) return ask();
  if (prior && explicit?.target==="name" && !explicit.known && !fresh && !metrics && !switching) return null;

  // A seleção individual é opcional. Uma referência indefinida nunca amplia a consulta.
  if (!explicit && !confirmed && !prior && (previous?.pendingExecution || /\b(?:ele|ela|dele|dela|um atleta|uma atleta|um aluno|uma aluna|desse aluno|deste atleta|esse atleta|essa atleta)\b/.test(q))) return ask();
  const selection=explicit || (confirmed?{target:"id",value:confirmed}:prior) || {target:"all"};
  return {request:{target:selection.target,value:selection.value,period,view,metric}};
}

const themes = [
  ["horario",/horario/,"horário","Confira quais sessões coincidiram com compromissos e converse com o treinador sobre os horários disponíveis."],
  ["disposicao",/disposicao/,"disposição","Registre como estava sua disposição antes da corrida e como se sentiu no fim. Observe se o padrão se repete."],
  ["movimento",/tempo em movimento/,"tempo em movimento","Compare a duração em movimento em percursos semelhantes e confira em que momento o esforço aumentou."],
  ["relogio",/relogio|sincroniz|dispositivo|garmin|strava/,"sincronização","Confira a conexão em **Relógios e apps** e a atividade no aplicativo de origem. Depois, sincronize novamente."],

  ["sustentar",/manter (?:o )?(?:ritmo|pace)|sustentar|ritmo ate o fim/,"manter o ritmo","Compare o começo e o fim de percursos parecidos. Veja se o ritmo caiu perto de uma subida ou se o esforço aumentou mesmo no plano."],
  ["ritmo",/velocidade|mais rapid|\bpace\b|\britmo\b/,"ritmo","Compare o tempo por quilômetro em percursos parecidos. Se o tempo diminuiu com esforço semelhante, isso pode indicar progresso."],
  ["distancia",/distancia|mais longe|resistencia|quilometr|tempo em movimento/,"resistência","Observe em que trecho fica difícil manter o esforço confortável. Compare esse ponto entre corridas de duração e percurso semelhantes."],
  ["esforco",/esforco|cansaco|fadiga/,"esforço","Compare como se sentiu no mesmo trecho de duas corridas parecidas. Anote se o esforço mudou no início, no meio ou no fim."],
  ["regularidade",/rotina|frequencia|regularidade|consistencia|horario|disposicao/,"regularidade","Compare o que estava na agenda com as sessões registradas. Separe os dias sem registro daqueles em que o treino não foi feito."],
  ["evolucao",/progresso|evolucao|desempenho|performance|melhorar/,"evolução","Escolha um indicador por vez. Compare o ritmo, a distância ou o esforço em condições semelhantes antes de concluir se houve mudança."],
  ["agenda",/agenda|proximo treino|semana|planejad/,"agenda","Abra a Agenda, selecione o dia e confira se há uma sessão publicada para essa data.","calendar"],
  ["registros",/execu|regist|treino|sessao|historico/,"execução de treinos","Confira o que estava previsto e o que foi registrado. Uma sessão sem registro não significa que o treino foi perdido.","records"],
  ["feedback",/feedback|comentario/,"feedback","Abra a conversa da sessão e descreva como o treino foi realizado e em que trecho o esforço mudou.","feedback"],
  ["recuperacao",/descanso|recupera|sono/,"recuperação","Anote como foi o descanso e compare o esforço em sessões parecidas. Discuta os registros com o treinador antes de ajustar a rotina."],
  ["planejamento",/calculadora|planejamento|prescricao|publicar/,"planejamento","Confira o objetivo da sessão e a semana selecionada antes de conferir a publicação na Agenda."],
  ["convite",/convite|vinculo|assessoria|carteira/,"vínculo","Confira a assessoria e se o convite ainda está pendente. Se o vínculo não aparecer, confirme com a equipe se foi usado o e-mail correto."],
  ["dados",/privacidade|permissao|consentimento|compartilhamento/,"privacidade","No cabeçalho do Vito, abra **Dados** para conferir o que está selecionado. Responder aqui não muda as permissões."],
  ["perfil",/perfil|conta/,"perfil","Abra o menu da conta e escolha Meu perfil para conferir as informações cadastradas.","profile"]
];
const findTheme = key=>themes.find(t=>t[0]===key);
const infer = text=>{
  if (/feedback|comentario/.test(text)) return findTheme("feedback");
  if (/privacidade|permissao|consentimento/.test(text)) return findTheme("dados");
  if (/registrar|registro de|execucao/.test(text)) return findTheme("registros");
  return themes.find(t=>t[1].test(text));
};
function askLine(answer) {
  const clean=String(answer||"").replace(/^>.*$/gm,"").replace(/\[([^\]]+)\]\(#[^)]+\)/g,"$1").trim();
  const end=clean.lastIndexOf("?");
  if (end<0) return "";
  const tail=fold(clean.slice(end+1));
  if (tail && !/^(?:confira se|lembre|converse com|se preferir|se for uma duvida)/.test(tail)) return "";
  return fold(clean.slice(0,end).split(/[.!;\n?]+/).at(-1));
}
// Só a etapa da instrução atravessa mensagens. Não inferir que um clique concluiu a ação.
const screens = [
  [/\bagenda\b/, "Agenda", "calendar", "Escolha o dia do treino e toque na sessão para ver os detalhes.", "agenda"],
  [/\bmeus treinos\b/, "Meus treinos", "workouts", "Selecione o treino para abrir os detalhes da sessão.", "registros"],
  [/\brelatorios\b/, "Relatórios", "reports", "Escolha o período que você quer acompanhar.", "evolucao"],
  [/\bfeedbacks?\b/, "Feedbacks", "feedback", "Abra a conversa referente ao treino.", "feedback"],
  [/\bmeu perfil\b/, "Meu perfil", "profile", "Confira os dados do seu perfil.", "perfil"],
  [/\bmeus atletas\b/, "Meus atletas", "athletes", "Escolha o atleta que você quer acompanhar.", "planejamento"]
];
const simple = text=>plain(text).replace(/[.,!?:;…\s]+/g," ").replace(/[👍✅🙏😊👏🏻🏼🏽🏾🏿]+$/u,"").trim();
const completed = /^(?:(?:sim|ok|agora|ja|eu|pronto|beleza|certo|otimo|finalmente) )*(?:achei|consegui|encontrei|abri|entrei|acessei|localizei|cheguei|deu certo|funcionou|agora foi|(?:estou|to) (?:aqui|la|nela|dentro)|resolvi|feito|fiz isso|acabei de (?:entrar|abrir))(?: sim| agora| aqui)?$/;
const negative = /^(?:(?:ok|mas|eu|ainda|nao|agora) )*nao(?: (?:consegui|consigo|achei|encontrei|localizei|vi|aparece|apareceu|sei|abri|entendi|deu certo|funcionou|abre|abriu|estou vendo))?(?: (?:achar|encontrar|localizar|abrir|acessar|entrar|ver))?(?: ainda)?$/;
const nextStep = /^(?:e agora|e depois|o que faco agora|qual (?:e )?o proximo passo|como prossigo|o que faco em seguida)$/;
function screenFrom(text,question) {
  const line=question || plain(text).split(/[.!?;\n]+/).map(s=>s.trim()).find(s=>/\b(?:abra|acesse|entre|toque em|selecione|va ate|va em|clique em)\b/.test(s));
  if (!line || /\b(?:quer|gostaria|prefere|posso|ou|deseja)\b/.test(line)) return;
  if (question && !/\b(?:localizar|localizou|encontrar|encontrou|achar|achou|abrir|abriu|acessar|acessou|visualizar|visualizou|ver|viu|entrou|entrar)\b/.test(line)) return;
  const matches=screens.filter(([pattern])=>pattern.test(line));
  if (matches.length===1) return matches[0][2];
}
function navigationReply(previous,q,role,question) {
  const state=previous.memory?.navigation;
  const route=state?.route || screenFrom(previous.text,question);
  const coach=role==="treinador(a)";
  if (!route || (route==="athletes" && !coach)) return null;
  const [,name,,next,topic]=screens.find(item=>item[2]===route);
  const stage=state?.stage || "open";
  const button={label:"Abrir "+name,route,closeChat:true};
  const respond=(text,stage,suggestions=[])=>({...say(text,suggestions),memory:{topic,options:[],navigation:{route,stage}}});
  const sessions=route==="calendar" || route==="workouts";
  const missing=()=>respond(coach
    ?"Confira a data, o atleta selecionado e se a semana foi publicada para ele. A sessão aparece como rascunho?"
    :"Confira se selecionou o dia certo. Se a sessão também não aparecer em **Meus treinos**, confirme com seu treinador se a semana foi publicada.",
    "missing",coach?[]:[{label:"Abrir Meus treinos",route:"workouts",closeChat:true}]);
  // Só remover o nome da própria tela. Uma pergunta nova precisa chegar intacta ao servidor.
  const target=fold(name);
  const removeTarget=s=>s.replace(new RegExp(" (?:(?:a|o|na|no|em|os|nos) )?(?:aba de |tela de |aba |tela )?"+target+"$"),"");
  if (/^(?:cliquei|toquei|voltei|apertei|cliquei no botao)$/.test(q))
    return respond("Você conseguiu abrir **"+name+"**?", "retry",[button]);
  if (/^(?:(?:entrei|abri|cliquei|toquei|consegui) (?:mas |e )?)?(?:a tela |o botao )?(?:nao carrega|nao carregou|travou|esta em branco|ta em branco|deu erro|nao acontece nada|fica carregando)$/.test(q))
    return respond("Tente abrir **"+name+"** novamente pelo menu. Se continuar assim, aparece uma mensagem de erro ou a tela fica em branco?", "support");
  const match=q.match(/^(.+?) (?:mas |porem |so que |e )?(?:ela |a agenda )?((?:o )?treino nao aparece|nao (?:achei|encontrei|aparece|apareceu|vejo|tem|consigo ver|vi).+|esta vazia|ta vazia|nao aparece|nao tem nada|e agora|agora o que faco|o que faco agora|qual o proximo passo|como (?:faco para )?(?:registrar|registro).*)$/);
  const prefix=removeTarget((match?.[1]||q).replace(/ (?:obrigad[oa]|valeu|agradeco)$/,""));
  const success=completed.test(prefix) || completed.test(prefix.replace(/ (?:abrir|acessar|entrar|ver|localizar|encontrar)$/,"")) ||
    /^(?:(?:ok|sim|agora|ja|eu) )*(?:estou|to)$/.test(prefix) && prefix!==q ||
    /^(?:sim|sim ja|ja sim|agora sim|sim consegui|consegui sim|apareceu|agora apareceu)$/.test(prefix);
  const detail=(match && success ? match[2] : q).replace(/^ainda nao /,"nao ");
  if (sessions && /^(?:(?:o )?treino nao aparece|(?:esta|ta) vazia|nao (?:achei|encontrei|aparece|apareceu|vejo|tem|consigo ver|vi)(?: (?:o |a |meu |minha |nenhum )?(?:treinos?|sessao|nada)(?: de hoje)?)?)$/.test(detail)
      && (stage==="inside" || match && success || /treino|sessao|vazia|nada/.test(detail))) return missing();
  if (sessions && /^(?:como (?:faco para )?(?:registrar|registro)|onde registro)(?: (?:o |meu |esse )?treino)?$/.test(detail))
    return say(coach?"O atleta registra a execução na sessão publicada. Você pode acompanhar o resultado nos registros dele.":"Abra a sessão em **Meus treinos**, escolha a opção de registrar o treino e informe como foi a execução.",coach?[]:[{label:"Abrir Meus treinos",route:"workouts",closeChat:true}]);
  if (match && success && !nextStep.test(detail) && detail!=="agora o que faco") return null;
  const failed=negative.test(prefix) || /^(?:onde fica|como faco|onde clico|como abro)$/.test(prefix);
  if (stage==="open" || stage==="retry") {
    if (failed) {
      if(stage==="retry") return respond("O que acontece ao tocar em **Abrir "+name+"**? O botão não aparece ou a tela não abre?", "blocked",[button]);
      return respond("Toque em **Abrir "+name+"** abaixo. Se preferir, abra o menu da Vetra e selecione **"+name+"**.", "retry",[button]);
    }
    if (success) return respond("Ótimo! "+next+(sessions?" **A sessão aparece para você?**":""),"inside");
    if (nextStep.test(q)) return respond("Ao abrir **"+name+"**, siga este passo. "+next,"inside");
  }
  if (stage==="blocked") {
    if (success) return respond("Ótimo! "+next,"inside");
    if (failed || /^(?:(?:o botao|a tela) )?nao (?:aparece|abre|abriu)$/.test(q))
      return respond("Tente abrir **"+name+"** pelo menu da Vetra. Se a tela continuar indisponível, informe à equipe qual tela aparece ao tentar abrir **"+name+"**.", "support");
  }
  if (sessions && (stage==="inside" || stage==="missing")) {
    if (failed && stage==="inside") return missing();
    if (stage==="missing" && coach && /^(?:sim|nao)$/.test(q)) return say(q==="sim"?"Revise a semana e confirme a publicação para o atleta correto.":"Confirme o atleta e a data da publicação e verifique se a sessão está na semana selecionada.");
    if (success || nextStep.test(q) || /^(?:sim )?(?:achei|encontrei|abri|vi|aparece)(?: (?:a sessao|o treino|sim))?$/.test(q))
      return respond(coach?"Confira a prescrição e o registro de execução do atleta na sessão.":"Nos detalhes da sessão, confira a duração ou a distância prevista. Depois do treino, registre como foi a execução.", "details");
  }
  if (stage==="missing" && (failed || /^(?:tambem nao|continua sem aparecer|ainda nada)$/.test(q)))
    return say(coach?"Confira com a equipe se a publicação está vinculada ao atleta selecionado.":"Peça ao treinador que confirme a publicação para a data selecionada. Você pode escrever “Não encontrei a sessão na Agenda nem em Meus treinos. Pode conferir a publicação?”");
  if (stage==="support" && /^(?:em branco|fica em branco|tela em branco|erro|mensagem de erro|aparece um erro)$/.test(q))
    return say("Informe à equipe da Vetra que isso acontece em **"+name+"**. Descreva a mensagem de erro ou a tela em branco, sem enviar dados pessoais.");
  if (success) return say("Que bom que deu certo! Se precisar de ajuda com **"+name+"**, é só perguntar.");
  return null;
}

function choiceKeys(question) {
  if (!question.includes(" ou ")) return [];
  const parts=question.split(/\s+[—–:]\s+|:\s+/).at(-1).split(/,|\bou\b/).map(s=>s.trim()).filter(Boolean);
  const keys=parts.map(s=>{
    if (/atividade do relogio/.test(s)) return "relogio";
    if (/treino planejado/.test(s)) return "agenda";
    if (/horario/.test(s)) return "horario";
    if (/disposicao/.test(s)) return "disposicao";
    if (/tempo em movimento/.test(s)) return "movimento";
    if (/entender um treino/.test(s)) return "registros";
    return infer(s)?.[0] || null;
  });
  // Nunca comprimir a lista e deslocar o índice de uma alternativa desconhecida.
  if (keys.length>2 && !keys[0] && /^(?:o que |qual |em que |quando )/.test(parts[0])) keys.shift();
  return keys;
}
function afterInstruction(previous,q,role) {
  const question=askLine(previous.text);
  const memory=previous.memory || remember({answer:previous.text},"");
  const topic=findTheme(memory.topic);
  if (!topic || previous.executionPeriod || previous.choosePeriod) return null;
  const coach=role==="treinador(a)";
  const success=completed.test(q) || /^(?:sim )?(?:ja )?(?:sincronizei|conectei|registrei|enviei|salvei|selecionei|publiquei|fiz isso)$/.test(q);
  const failed=negative.test(q);
  if (!success && !failed && !nextStep.test(q)) return null;
  if (question && /\b(?:quer|gostaria|posso|prefere|deseja|ou)\b/.test(question)) return null;
  if (!question && !/\b(?:abra|toque|confira|escolha|selecione|registre|envie|verifique|compare|acesse|conecte|sincronize|va em|publicar|registrar|sincronizar)\b/.test(plain(previous.text))) return null;
  const steps={
    relogio:["Confira se a atividade aparece na Vetra com a data e a duração esperadas.","A atividade aparece no aplicativo de origem do relógio?"],
    feedback:["Você pode acompanhar as respostas na conversa do treino.","Você conseguiu abrir a sessão ou a dificuldade está em enviar a mensagem?"],
    registros:[coach?"Confira se o resultado aparece para o atleta e o dia escolhidos.":"Confira se a sessão mostra o resultado que você informou.","A sessão aparece em **Meus treinos** ou falta a opção de registrar?"],
    planejamento:["Confira se a semana e o atleta selecionados estão corretos.","Em qual etapa você parou, na seleção do atleta ou na publicação da semana?"],
    dados:["Confira o estado exibido em **Dados**. Suas permissões só mudam pelo painel.","O botão **Dados** não aparece ou a dificuldade está na confirmação?"],
    convite:["Confira se o vínculo aparece na Vetra.","O convite não chegou ou houve um problema para aceitá-lo?"]
  };
  const step=steps[topic[0]];
  if (step && !previous.memory?.checked) return {...say((success?"Ótimo! ":"")+step[failed?1:0]),memory:{...memory,checked:true,options:[],originCheck:failed && topic[0]==="relogio"}};
  if (success) return say("Que bom que deu certo! Se quiser, podemos continuar falando sobre "+topic[2]+".");
  if (failed && !question) return say("Em que parte você teve dificuldade com "+topic[2]+"?");
  return null;
}

export function remember(result,text) {
  const question=askLine(result.answer);
  const options=choiceKeys(question);
  if (result.goal==="evolucao" && /qual desses pontos/.test(question) && /velocidade.*resistencia/.test(plain(result.answer))) options.push("ritmo","distancia");
  const theme=findTheme(result.goal)||findTheme(result.continuation)||findTheme(result.topic)||infer(plain(text))||infer(question)||infer(plain(result.answer));
  return {topic:theme?.[0],options,question:!!question};
}

export function continueReply(previous,text,role) {
  const help=trainingHelp(plain(text));
  if (help) {
    const result=say(help);
    if (role==="treinador(a)" && previous?.executionContext && !previous.endContext && !previous.retry)
      return {...result,executionPeriod:previous.executionPeriod,executionContext:previous.executionContext};
    return result;
  }
  if (!previous || previous.role!=="assistant" || previous.retry || previous.endContext || previous.pendingExecution || previous.choosePeriod || previous.executionPeriod) return null;
  // Um agradecimento ou um emoji não aceita uma proposta e não descarta a etapa pendente.
  if (previous.anchor) previous=previous.anchor;
  const clean=simple(text).replace(/^na verdade /,"").replace(/^n /,"nao ");
  const q=clean.replace(/ por favor$/,"");
  const question=askLine(previous.text);
  if (/^[👍✅🙏😊👏🏻🏼🏽🏾🏿]+$/u.test(text.trim()) || /^(?:ok|entendi|certo|beleza|show|perfeito|obrigad[oa]|valeu)(?: (?:obrigad[oa]|valeu))?$/.test(q))
    return {...say(/obrigad|valeu/.test(q)?"Por nada!":"Combinado!"),anchor:previous};
  if (/\?/.test(text) && completed.test(q))
    return say("Não consigo verificar sua tela. O que apareceu depois da última etapa?");
  if (/\b(?:dor|dores|doendo|lesao|sintomas?|remedio|medicamento|saude|febre|tontura|emergencia|diagnostico|senha|email|cpf|peito|doenca)\b|@/.test(q+" "+question)) return null;
  // Só lembrar a data. Cada nova pergunta revalida autorização e publicação no servidor.
  if (role==="atleta" && /^\d{4}-\d{2}-\d{2}$/.test(previous.planDate || "")) {
    const day=q.match(/^(?:e )?(?:para |pra |o de |no dia )?(hoje|amanha|depois de amanha)$/);
    if (day) return {requestText:"Quais dicas para o treino de "+day[1]+"?"};
    if (/^(?:(?:e |qual |quais |como |me |de |quero |mais |pode |tem |sao |sera |devo |o |a |os |as |que |esse |essa |nesse |neste |do |da |meu |minha )*(?:pace|ritmo|zona|intensidade|duracao|distancia|tempo|blocos?|etapas?|aquecimento|desaquecimento|intervalos?|tiros|recuperacao|dicas?|sugestoes|detalhes|objetivo|prescricao|repeticoes)(?: desse treino| previsto| prevista| para ele| devo seguir| do treino| recomendada)?|me explica|pode detalhar|como faco isso|como executar|e se for na subida)$/.test(q))
      return {requestText:text+" (treino de "+previous.planDate+")"};
  }
  const nav=navigationReply(previous,q,role,question);
  if (nav) return nav;
  if (previous.memory?.originCheck && /^(?:sim|nao|ainda nao|aparece|nao aparece)$/.test(q))
    return say(/nao/.test(q)?"Primeiro sincronize o relógio com o aplicativo de origem. Quando a atividade aparecer lá, atualize os dados na Vetra.":"Em **Relógios e apps**, confira a conexão com o serviço e use **Sincronizar dados**.");
  const instruction=!previous.memory?.navigation && afterInstruction(previous,q,role);
  if (instruction) return instruction;
  if (/^(?:tudo certo|deu certo|resolvido)$/.test(q)) return say("Que bom que deu certo!");
  const memory=previous.memory || remember({answer:previous.text},"");
  const choices=memory.options||[];
  const choice=q.replace(/^(?:(?:prefiro |quero )?a (?:primeira|segunda|terceira) (?:na verdade|quer dizer|melhor) )/,"")
    .replace(/^(?:volta na |so a |apenas a |vou de |fico com a |quero a |prefiro a |a |o )/,"")
    .replace(/ opcao$/,"").replace(/^([123])[ªº]$/,"$1");
  const ordinal=choice.match(/^(primeir[oa]|segund[oa]|terceir[oa]|1|2|3|ultim[ao])$/);
  const yes=/^(?:sim|claro|pode|pode ser|quero|quero sim|ja consegui|consegui|sim por favor|sim, por favor|isso|pode mostrar|por favor)$/.test(q);
  const no=negative.test(q) || /^(?:ainda nao|nao|nao consegui|nao sei|nao achei|nao encontrei|nem sempre|nao quero)$/.test(q);
  const explain=/^(?:me da um exemplo|pode dar um exemplo|por que|como assim|como faco|como fazer|mais detalhes|explique(?: melhor)?|me explica|pode explicar|nao entendi|de um exemplo|um exemplo|e depois|detalhe|pode detalhar|e agora)$/.test(q);
  const brief=/^(?:(?:quero|prefiro|e|o|a|mais|melhorar|ganhar) )*(?:velocidade|rapido|mais rapido|correr mais rapido|correr mais longe|ir mais longe|longe|distancia|resistencia|ritmo|pace|manter o ritmo(?: ate o fim)?|menos esforco|esforco|regularidade|consistencia|desempenho|evolucao|descanso|recuperacao|agenda|horario|disposicao|treino planejado|atividade do relogio|no inicio|no meio|no fim|no final|na subida|tempo em movimento)$/.test(q);
  // Somente o assunto reconhecido é retomado. Não interpolar nomes ou texto da resposta anterior.
  const ongoing=findTheme(memory.topic);
  if (ongoing && !previous.executionPeriod && /^(?:e se |e (?:para|no|na|nos|nas|com|em) |como (?:faco|posso) (?:isso|esse|essa)|isso (?:vale|muda|funciona)|pode (?:explicar|detalhar) )/.test(q)
      && !/\b(?:dor|lesao|saude|sintoma|febre|senha|medicamento|doenca|cpf|outro assunto|agenda|treinador|atleta|perfil|conta|feedback|treinos|historico|registros|semana|ontem|hoje)\b|@/.test(q)
      && (!infer(q) || infer(q)[0]===ongoing[0]) && text.length<240) {
    return {requestText:text,continuation:ongoing[0]};
  }
  if (choices.length>1) {
    const distinct=choices.every(Boolean) && new Set(choices).size===choices.length;
    if (/^(?:nenhum[ao](?: d[oa]s duas)?|nenhum dos dois|outra coisa|mudei de ideia|nenhuma dessas)$/.test(q))
      return say("Tudo bem. O que você gostaria de fazer em vez disso?");
    if (/^(?:(?:quero|pode ser|prefiro) )?(?:as duas|os dois|ambas|ambos|a primeira e a segunda|todas|todos)$/.test(q)) {
      if (!distinct || !choices.every(k=>["sustentar","ritmo","esforco","distancia","horario","disposicao","movimento","regularidade"].includes(k)))
        return say("Por qual alternativa você quer começar?");
      const selected=/^(todas|todos)$/.test(q)?choices:choices.slice(0,2);
      return {...say(selected.map(k=>{const t=findTheme(k);return "**"+t[2]+"** — "+t[3]}).join("\n\n")),memory};
    }
    if (distinct && /^(?:nao sei|tanto faz|por onde comeco|qual voce recomenda|qual e melhor)$/.test(q))
      return {...say("Podemos começar por **"+findTheme(choices[0])[2]+"**. "+findTheme(choices[0])[3]),memory};
  }
  if (completed.test(q) && !yes) return say("Que bom que deu certo!");
  if (!(yes||no||ordinal||brief||explain||/^(?:os |nos |dos )?(?:ultimos )?(?:7|28)(?: dias)?$/.test(q))) return null;
  if ((yes||no||ordinal) && !question && !(ordinal && choices.length)) {
    if (!ongoing || !previous.memory || !infer(plain(previous.text))) return null;
    if (yes && completed.test(q)) return say("Que bom que deu certo!");
    return say("Qual parte de **"+ongoing[2]+"** você quer retomar?");
  }

  const periods = [...question.matchAll(/\b(7|28)\b/g)].map(m=>m[1]);
  const periodChoice = q.match(/^(?:os |nos |dos )?(?:ultimos )?(7|28)(?: dias)?$/);
  if (question && !(ordinal && /terceir|3/.test(choice)) && /dias/.test(question) && /compar|periodo|execu|treino/.test(question) &&
      (periodChoice || (ordinal && periods.length===2))) {
    const days = periodChoice?.[1] || periods[/primeir|1/.test(choice)?0:1];
    return {requestText:"Compare as execuções dos últimos "+days+" dias com os "+days+" dias anteriores."};
  }
  if (periodChoice) return null;
  if (periods.length===2 && /dias/.test(question) && (yes || ordinal || no))
    return say("Qual período você quer comparar, "+periods[0]+" ou "+periods[1]+" dias?",periods.map(n=>({label:n+" dias",prompt:n+" dias"})));
  if (ordinal && (choices.length<2 || choices.some(k=>!k) || new Set(choices).size!==choices.length))
    return say("Pode escrever o nome da opção que você escolheu? Assim consigo identificar qual delas você quer explorar.");
  const idx=ordinal && /^ultim/.test(choice)?choices.length-1:ordinal && ["primeiro","primeira","1"].includes(ordinal[1])?0:ordinal && ["segundo","segunda","2"].includes(ordinal[1])?1:2;
  const selected=ordinal?findTheme(choices[idx]):brief?infer(q.replace(/^mais rapido$/,"velocidade").replace(/^longe$/,"mais longe")):null;
  const theme=selected||infer(question)||findTheme(memory.topic);
  if (!theme || (!question && brief && !memory.topic)) return null;
  const coach=role==="treinador(a)";
  const [key,,title,tip,route]=theme;
  const answer=(body,suggestions=[])=>({...say(body,suggestions),memory:{topic:key,options:[]}});
  if (choices.length>1 && (yes||no||ordinal&&!selected)) {
    if (choices.some(k=>!k) || new Set(choices).size!==choices.length) return say("Qual das alternativas você prefere? Escreva o nome da opção.");
    const labels=choices.map(t=>findTheme(t)[2]);
    return {...answer("Qual opção você prefere: "+labels.join(" ou ")+"?",labels.map(label=>({label,prompt:label}))),memory};
  }
  const offer=/\b(quer|gostaria|posso|prefere|deseja)\b/.test(question);
  if (yes && offer && /abrir|localizar|encontrar|acessar/.test(question) && route) {
    return answer("Use o botão abaixo para abrir a tela.",[{label:"Abrir "+(route==="calendar"?"Agenda":title),route,closeChat:true}]);
  }
  if (no && offer && q!=="nao sei") return answer("Tudo bem. Podemos deixar esse ponto de lado. O que você quer explorar agora?");
  if (yes && offer && /compar/.test(question) && /ritmo|pace|distancia|esforco/.test(question))
    return answer(tip);
  if (yes && completed.test(q) && offer) return say("Que bom que deu certo!");
  if (yes && offer && /\b(analisar|comparar|consultar|buscar|mostrar|ver)\b/.test(question) && /\b(seus|suas|historico|registros|atleta|semana|periodos|treinos)\b/.test(question)) {
    const prompt=/compar/.test(question)?(question.includes("28")?"Compare as execuções dos últimos 28 dias com os 28 dias anteriores.":"Compare as execuções dos últimos 7 dias com os 7 dias anteriores."):coach?"Quero ver as execuções dos treinos.":"Mostre meus treinos recentes.";
    return {requestText:prompt};
  }
  if (/terreno e o ritmo de entrada/.test(question) && (yes||no))
    return answer(yes?"Com terreno e ritmo de entrada parecidos, compare como o esforço mudou nesse trecho nas duas corridas.":"Escolha trechos com inclinação e ritmo de entrada semelhantes antes de comparar o esforço.");
  if (/\b(no inicio|no meio|no fim|no final|na subida)\b/.test(q)) {
    return answer("Como a mudança aconteceu "+q+", compare esse trecho com o mesmo ponto de outra corrida. O terreno e o ritmo de entrada eram parecidos?");
  }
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
