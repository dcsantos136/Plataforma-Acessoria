const day = date => date.slice(5).split('-').reverse().join('/')
const range = p => day(p.start)+' a '+day(p.end)
const number = n => n.toLocaleString('pt-BR',{maximumFractionDigits:2})
const status = {completed:'Concluído',partial:'Parcial',missed:'Não realizado',replaced:'Substituído'}
const measured = (v,unit) => v?.measured && Number.isFinite(v.total) ? number(v.total)+' '+unit+' ('+v.measured+')' : 'Sem medição'

export function tableIntent(q) {
  if (/\d{1,2}\/\d|\d{4}-\d|\b(mes|ontem|amanha|hoje|passada|proxima semana)\b/.test(q)) return null
  if (/compar|versus|\bvs\b/.test(q)) {
    if (/\d+/.test(q) && !/\b(7|28) dias/.test(q)) return null
    if (/periodos|semana|dias|registros|treinos|execucoes/.test(q)) return /\b28 dias/.test(q)?'28':'7'
    return null
  }
  if (!/treinos|sessoes|agenda|historico|corridas/.test(q) || /como |onde |quant|melhor|sugest|analise|performance/.test(q)) return null
  if (/ultim|historico|recentes|realizad|concluid|anteriores|meu[s]? treinos passados/.test(q)) return 'recent'
  if (/mostr|liste|listar|quais|tabela|proximos|proximas|agenda|ver |^meus treinos/.test(q)) return 'agenda'
  return null
}

export function tableAnswer(c,kind,q) {
  if (kind==='7'||kind==='28') {
    const h=c.history
    const periods=kind==='7'?[h.previousSevenDays,h.lastSevenCompletedDays]:[h.previousTwentyEightDays,h.lastTwentyEightCompletedDays]
    const [a,b]=periods
    const total=p=>p.completed+p.partial+p.missed+p.replaced
    if(!periods.some(total)) return {answer:'Não encontrei registros nesses períodos. **Confira as datas na agenda** antes de comparar.'}
    const rows=[['Concluídos',...periods.map(p=>total(p)?p.completed:'Sem registro')]]
    for(const [key,label] of [['partial','Parciais'],['missed','Não realizados'],['replaced','Substituídos']])
      if(periods.some(p=>p[key])) rows.push([label,...periods.map(p=>total(p)?p[key]:'Sem registro')])
    for(const [key,label,unit] of [['actualDistanceKm','Distância','km'],['actualDurationMinutes','Duração','min']])
      if(periods.some(p=>p[key]?.measured)) rows.push([label,...periods.map(p=>measured(p[key],unit))])
    const comment=!total(a)||!total(b)?'Há registros em apenas um período. Isso não significa que não houve treino no outro.':
      a.completed===b.completed?'A quantidade de treinos concluídos se manteve.':'As conclusões mudaram de **'+a.completed+' para '+b.completed+'**. Só essa diferença não mostra se o desempenho mudou.'
    return {answer:'## 📊 Comparação de períodos\n\n'+comment,table:{caption:'Períodos de '+kind+' dias completos',headers:['Indicador',range(a),range(b)],rows,
      note:rows.some(r=>['Distância','Duração'].includes(r[0]))?'Entre parênteses, a quantidade de sessões com medição.':'O dia de hoje não entra na comparação.'}}
  }
  const recent=kind==='recent'
  const data=recent?[...c.workouts,...c.runningReports].sort((a,b)=>b.date.localeCompare(a.date)).filter(x=>!q.includes('concluid')||x.outcome==='completed'):c.agenda.filter(x=>x.status==='publicado')
  const limit=Math.min(8,Number(q.match(/\b(\d+) (?:treinos|corridas|sessoes)/)?.[1])||8)
  const rows=data.slice(0,limit).map(x=>[day(x.date),x.session,recent?status[x.outcome]||'Não informado':
    [Number.isFinite(x.prescribedDurationMinutes)?number(x.prescribedDurationMinutes)+' min':'',Number.isFinite(x.prescribedDistanceKm)?number(x.prescribedDistanceKm)+' km':''].filter(Boolean).join(' · ')||'Não informado'])
  if(!rows.length)return {answer:recent?'Não encontrei esse tipo de registro no histórico disponível. Confira **Meus treinos**.':'Não encontrei sessões publicadas nessa janela. Confira a **Agenda** ou fale com seu treinador.'}
  const caption=recent?'Registros recentes':'Treinos publicados'
  const answer='## '+(recent?'🏃 ':'📅 ')+caption
  if(rows.length===1)return {answer:answer+'\n\n**'+rows[0][0]+'** · '+rows[0][1].replace(/[|*_#<>\[\]`~\\]/g,'')+' · '+rows[0][2]}
  return {answer,table:{caption,headers:['Data','Treino',recent?'Situação':'Previsto'],rows}}
}
