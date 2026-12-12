export const offer = {base:99, included:20, extra:4, upgrade:45, team:199, limit:50, weeks:4}
const {base,included,extra,upgrade,team,limit,weeks}=offer
export const benefits = `Proposta em validação: ${weeks} semanas de experiência assistida, sem taxa de ativação. Vito IA e acesso dos atletas incluídos. A simulação não gera cobrança.`
export const plans = [
 ['Treinador',base,`Até ${included} atletas ativos`,`Acrescente atletas por R$ ${extra} cada ao mês. A partir de ${upgrade} atletas, recomendamos o plano Assessoria.`],
 ['Assessoria',team,`Até ${limit} atletas ativos`,'Uma mensalidade fixa para acompanhar sua turma, sem pagar por atleta adicional dentro do limite.'],
 ['Equipe ampliada',null,`Mais de ${limit} atletas ativos`,'Converse com a equipe sobre uma proposta personalizada.']
]
export function quote(n){
 if(!Number.isSafeInteger(n)||n<1)return null
 const i=n>limit?2:n>=upgrade?1:0
 const price=i===2?null:i===1?team:base+Math.max(0,n-included)*extra
 return {i,price,label:plans[i][0]+' · '+(price?'R$ '+price+'/mês':'Sob consulta')}
}
export const topics={
 inicio:['Como começar a usar a Vetra?','Crie sua conta de treinador, convide os atletas e organize a primeira semana na agenda. O vínculo depende do aceite do convite.'],
 teste:['Como funciona o período de teste?',benefits],
 pagamento:['Os atletas pagam?','O acesso dos atletas está incluído na proposta para a assessoria.'],
 vito:['O que o Vito faz?','O Vito IA explica a plataforma e resume registros de treino autorizados no aplicativo. O treinador revisa e decide o que prescrever.'],
 preco:['Quanto custa se a turma crescer?',`Na proposta em validação, até ${included} atletas custam R$ ${base}/mês. Cada adicional custa R$ ${extra} até ${upgrade-1} atletas. De ${upgrade} a ${limit}, o valor é R$ ${team}/mês. Acima disso, sob consulta.`],
 relogios:['Como integrar relógios?','Em Meu espaço → Relógios e apps, o atleta pode autorizar a conexão com serviços como Garmin Connect, Polar e Strava. A sincronização depende do provedor.'],
 privacidade:['Como a Vetra protege meus dados?','O acesso aos registros depende de autenticação, vínculo e permissões. Este chat comercial não consulta contas. Evite enviar dados pessoais.'],
 assinatura:['Como funcionam as assinaturas?','A proposta mensal depende da quantidade de atletas ativos. Esta página apenas simula valores. Para discutir contratação ou uma proposta personalizada, fale com a equipe.'],
 treino:['Como prescrever um treino?','Na agenda semanal, selecione um atleta vinculado e um dia disponível. Defina os blocos, a duração e o objetivo. Revise e publique para o atleta registrar a execução.'],
 evolucao:['Como acompanhar a evolução dos atletas?','Consulte os indicadores de evolução e os relatórios de desempenho. Compare o que foi planejado com as sessões registradas e responda ao feedback no contexto do treino.'],
 plataforma:['Como a Vetra pode ajudar minha assessoria?','A Vetra reúne gestão de atletas, prescrição, agenda semanal, registros e feedback. O Vito ajuda a interpretar os registros autorizados.'],
}
