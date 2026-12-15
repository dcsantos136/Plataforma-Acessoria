import {test} from 'node:test'
import assert from 'node:assert/strict'
import {tableIntent,tableAnswer} from '../functions/_lib/vito-tables.js'

test('agenda exclui rascunhos e mostra uma única sessão sem grade',()=>{
 const agenda=['publicado','rascunho do treinador','publicado'].map((status,i)=>({date:'2026-12-17',status,session:'Treino '+i,prescribedDurationMinutes:30}))
 const kind=tableIntent('mostre meus treinos')
 assert.equal(kind,'agenda')
 const result=tableAnswer({agenda},kind,'mostre meus treinos')
 assert.deepEqual(result.table.rows.map(x=>x[1]),['Treino 0','Treino 2'])
 assert.equal(tableAnswer({agenda:agenda.slice(0,2)},kind,'').table,undefined)
 assert.equal(tableIntent('onde vejo meus treinos?'),null)
})
test('histórico combina sessões com datas e respeita o limite',()=>{
 const workouts=[{date:'2026-12-13',session:'Leve',outcome:'partial'}]
 const runningReports=[{date:'2026-12-14',session:'Base',outcome:'completed'}]
 const result=tableAnswer({workouts,runningReports},tableIntent('mostre meus ultimos treinos'),'')
 assert.deepEqual(result.table.rows,[['14/12','Base','Concluído'],['13/12','Leve','Parcial']])
})
test('períodos completos distinguem ausência de registro de valor zero',()=>{
 const empty={completed:0,missed:0,replaced:0,partial:0,start:'2026-12-01',end:'2026-12-07'}
 const history={previousSevenDays:empty,lastSevenCompletedDays:{...empty,start:'2026-12-08',end:'2026-12-14',missed:1}}
 const result=tableAnswer({history},tableIntent('compare os ultimos 7 dias'),'')
 assert.deepEqual(result.table.rows[0],['Concluídos','Sem registro',0])
 assert.equal(tableIntent('compare os ultimos 28 dias'),'28')
 assert.equal(tableIntent('compare os ultimos 30 dias'),null)
})

import {paceExample,weekly} from "../functions/_lib/vito-tables.js"
test("Pace ilustrativo e descanso explícito",()=>{
 const table=paceExample()
 assert.deepEqual(table.rows.at(-1),["6:00","30:00","5:00"])
 assert.match(table.note,/Simulação/)
 const week=weekly("2026-12-15",[{date:"2026-12-14",modality:"Descanso"}])
 assert.equal(week.table.rows[0][1],"Descanso")
 assert.equal(week.table.rows[1][1],"Sem treino programado")
})
