// Perguntas de definição não precisam de registros, independentemente do perfil.
export function trainingHelp(q) {
  if (/\b(?:dor|dores|lesao|peito|sintomas?|febre|tontura|senha|cpf|email|telefone|medicamento|tratamento|diagnostico|hoje|ontem|amanha|ultimos|semana passada|mes passado)\b|@|\d{5,}/.test(q)) return null;
  const concept=/\b(?:significa|quer dizer|diferenca|diferenciar|qual a distincao|o que e|o que sao|qual o significado|explique|me explica|interpretar|interpreto|entender|equivale|conta como|e o mesmo|indica|e igual|como funciona)\b/.test(q);
  if (/\bsem registro\b/.test(q) && (concept || /\b(?:faltou|e falta|e ausencia|nao treinou|nao fez)\b/.test(q)))
    return "**Sem registro** indica que a Vetra não tem um resultado lançado para a sessão. Isso não confirma falta. **Não realizado** indica que alguém registrou que o treino não foi feito.";
  if (concept && /\b(?:previst|planejad|prescrit|programad)\w*\b/.test(q) && /\b(?:registrad|realizad|executad|cumprid|execuca|feit)\w*\b/.test(q))
    return "**Previsto** é o que o treinador planejou. **Registrado** é o que o atleta informou ter feito. Se o plano era de 40 min e o atleta registrou 32 min, o tempo de execução é 32 min. Sem uma medição, o Vito mostra um traço.";
  if (concept && /\bparcial\b/.test(q) && /\b(treino|execucao|sessao|resultado|concluido)\b/.test(q))
    return "**Parcial** indica que só parte do treino foi realizada. O tempo e a distância entram no resumo quando foram registrados. A sessão continua separada dos treinos concluídos.";
  if (/\b(?:pace|ritmo)\b/.test(q) && (concept || /\bcomo (?:se )?(?:calcular|calculo|calcula|e calculado|faco para calcular)\b/.test(q))) {
    if (/velocidade/.test(q))
      return "**Pace** é o tempo por quilômetro. **Velocidade** é a distância por hora. A 10 km/h, o pace é 6:00 min/km. Quanto menor o pace, maior a velocidade.";
    return "Para calcular o **pace médio**, divida o tempo total pela distância total. Use apenas sessões com as duas medições. Por exemplo, 20 min em 4 km e 40 min em 6 km somam 60 min em 10 km. O pace médio é **6:00 min/km**. Fazer a média simples dos dois ritmos daria outro resultado.";
  }
  if (concept && /\besforco percebido\b/.test(q))
    return "O **esforço percebido** é a dificuldade que o atleta sentiu, numa escala de 1 a 10. Compare a mesma pessoa em sessões de ritmo e percurso semelhantes. Se a nota subiu, pergunte em qual trecho ficou mais difícil. Uma nota isolada não explica a causa.";
  return null;
}
