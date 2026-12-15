import {trainingHelp} from "../../assets/vito-training-help.mjs"
import {retrieve,answer} from "../../marketing/vito-base.mjs"

// Perguntas sensíveis e instruções de uso são resolvidas sem enviar o texto ao modelo.
export function localHelp(q,role) {
  const coach=role==="treinador(a)"
  const registration=/\b(registrar|registro|anotar|anoto|comento|comentar|relatar|relato|informar|informo|escrever|avisar|aviso|contar)\b/.test(q)
  if(/\b(dor (?:no |de |em )?peito|falta de ar|desmai\w*|dificuldade (?:para|de) respirar)\b/.test(q))
    return "Se isso está acontecendo agora, **procure atendimento de emergência imediatamente**. No Brasil, ligue **192 (SAMU)**. A conversa sobre o treino pode esperar."
  if(/\b(dores|dor|doendo|doi|dolorid\w*|lesao|lesoes|lesionad\w*|machuc\w*|sintomas?|febre|tontura|remedios?|medicamentos?|diagnostico|doenca|pressao|incomodo|desconforto|observacao de saude|tratamento|exames?|medic[oa]|saude)\b/.test(q)){
    if(coach) return "💬 **Como responder ao atleta**\n\nVocê pode começar assim\n\n> Obrigado por me contar. Em que momento do treino você percebeu o desconforto? Vamos conversar sobre como foi a sessão.\n\nOriente o atleta a procurar um profissional de saúde para avaliar o que sentiu. Na Vetra, use a **conversa do treino** para acompanhar o relato com privacidade."
    return (registration?"Você pode usar o **comentário do treino** para explicar o que sentiu.":"Sinto muito se você está sentindo desconforto. Para entender a causa, vale procurar um **profissional de saúde**.")+
      "\n\n💬 **Como falar com seu treinador**\n\nAbra a sessão em **Meus treinos** e conte quando o desconforto começou e se precisou interromper a atividade. Se preferir, use a conversa do treino sem registrar uma execução."+
      (registration?"\n\nPara avaliar o sintoma, procure um profissional de saúde.":"")
  }
  if(/\b(senha|login|acesso a conta)\b/.test(q))
    return "🔐 Na tela de entrada, escolha **Esqueci minha senha** e informe o e-mail cadastrado. Confira também a pasta de spam.\n\nPor segurança, guarde sua senha e o link de recuperação só para você."
  if(/\b(batimentos|frequencia cardiaca|cardiacos?|bpm|pressao)\b/.test(q))
    return "⌚ **Quer conferir os dados do relógio?**\n\nAbra a atividade no aplicativo de origem e veja se há uma leitura de frequência cardíaca. Depois, em **Relógios e apps**, confira a conexão e sincronize os dados.\n\nO Vito não recebe as medições do relógio nesta conversa. Para interpretar seus valores pessoais, converse com um profissional de saúde."
  if(/\b(cpf|telefone|email|e-mail)\b/.test(q) || /@|\d{5,}|(?:\d[ ().-]*){10}/.test(q))
    return "🔒 Vamos proteger sua privacidade. Você pode me dizer em qual tela precisa de ajuda sem enviar e-mail, telefone, senha ou documentos?\n\nSe está esperando um convite, confira também a pasta de spam e peça ao treinador para verificar o endereço usado."
  if(/\b(como|onde)\b/.test(q)&&/dados|permissao|privacidade|consentimento|autorizacao/.test(q)&&/vito|compartilh|revog|autoriz/.test(q))
    return coach?"O Vito consulta por padrão todos os alunos vinculados que autorizaram o uso dos dados. Para consultar apenas uma pessoa, diga o nome ou use **Equipe**.":"Abra **Dados** no Vito para revisar ou revogar sua autorização. Você pode continuar fazendo perguntas gerais sem compartilhar seu histórico."
  const explanation=trainingHelp(q)
  if(explanation) return explanation
  if(/\b(falta|faltou|sumiu|nao aparece|nao apareceu|nao chegou)\b/.test(q)&&/treino|agenda|sessao/.test(q))
    return coach?"📅 Confira se a semana foi **publicada** para o atleta correto. Abra a agenda dele e verifique a data da sessão. Se ela aparecer apenas como rascunho, revise a semana antes de publicar.":"📅 **Vamos localizar esse treino.**\n\n- Confira a data na **Agenda** e abra **Meus treinos**.\n- Se a sessão continuar ausente, pergunte ao treinador se a semana já foi publicada para sua conta.\n\nVocê procura um treino planejado ou uma atividade do relógio?"
  if(registration && /esforco|cansaco|cansad|feedback|comentario/.test(q) && !coach)
    return "📝 Abra a sessão em **Meus treinos** e escolha a opção de registrar o treino. Informe como foi a execução e marque o esforço percebido na escala exibida.\n\nNo comentário, você pode escrever algo como *“Mantive o ritmo no início, mas o trecho final exigiu mais esforço.”* Adapte ao que realmente aconteceu."
  if(/\b(calculadora|publicar a semana|publico a semana|publicar treinos)\b/.test(q))
    return coach?"📅 Em **Calculadora**, selecione o atleta e confira a avaliação e as zonas. Organize as sessões nos dias disponíveis, revise o resumo e confirme **Publicar para o atleta**.":"📅 Seu treinador organiza a semana na **Calculadora**. Depois da publicação, você pode abrir as sessões na **Agenda** e conversar com ele sobre cada treino."
  if(/^(oi|ola|bom dia|boa tarde|boa noite|obrigad[oa]|valeu)\b[!?. ]*$/.test(q))
    return /obrigad|valeu/.test(q)?"Por nada! 😊 Quando quiser, podemos retomar a conversa.":"Olá! 👋 "+(coach?"Quer revisar a semana de um atleta ou tirar uma dúvida sobre a carteira?":"Quer conferir sua agenda, entender um treino ou conversar sobre seu ritmo?")
  return null
}

export function productHelp(q,role) {
  const match=retrieve(q,{profile:role==="atleta"?"atleta":"treinador"})
  const result=answer(match)
  if(["limite","desconhecido","saudacao","agradecimento"].includes(result.topic))return null
  if(result.topic==="privacidade" || result.topic==="vito") return role==="atleta"?"No Vito, abra **Dados** para revisar sua autorização de uso dos indicadores. Você pode perguntar sobre a plataforma sem compartilhar seus treinos.":"A consulta inclui todos os alunos vinculados que autorizaram o Vito. Você pode filtrar pelo nome ou pelo botão **Equipe**."
  return result.text.includes("chat público") ? null : result.text
}
