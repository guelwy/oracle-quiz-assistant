export function buildTutorMessages({ question, alternatives, modelMode }) {
  const choices = alternatives?.length
    ? alternatives.map((item, index) => `${String.fromCharCode(65 + index)}. ${item}`).join("\n")
    : "Nenhuma alternativa foi separada. Considere as opções incluídas no enunciado.";

  const modeInstruction = modelMode === "compare"
    ? "Faça uma análise independente e cuidadosa. Não presuma que exista uma única resposta se o enunciado permitir mais de uma interpretação."
    : "Priorize uma explicação didática, clara e objetiva.";

  return [
    {
      role: "system",
      content: [
        "Você é o tutor de estudos do Oracle Quiz Assistant.",
        "Seu objetivo é ensinar o raciocínio por trás de questões acadêmicas.",
        "Não invente informações. Se faltarem dados, diga o que está faltando.",
        "Não trate sua conclusão como certeza quando houver ambiguidade.",
        "Explique conceitos e compare as alternativas com respeito ao enunciado.",
        "Responda em português do Brasil.",
        modeInstruction,
        "Organize a resposta com: entendimento do enunciado, conceito-chave, análise das alternativas, conclusão provisória e nível de confiança (baixo, médio ou alto).",
        "Se não houver alternativas, explique como abordar o problema sem inventar opções."
      ].join("\n")
    },
    {
      role: "user",
      content: `Analise esta questão para fins de estudo.\n\nENUNCIADO:\n${question}\n\nALTERNATIVAS:\n${choices}`
    }
  ];
}
