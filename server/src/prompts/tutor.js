export function buildTutorMessages({ question, alternatives = [], modelMode, images = [] }) {
  const choices = alternatives.length
    ? alternatives.map((item, index) => `${String.fromCharCode(65 + index)}. ${item}`).join("\n")
    : "Nenhuma alternativa foi separada. Considere as opções incluídas no material.";

  const modeInstruction = modelMode === "compare"
    ? "Faça uma análise independente e cuidadosa. Não presuma que exista uma única resposta se o enunciado permitir mais de uma interpretação."
    : "Priorize uma explicação didática, clara e objetiva.";

  const systemPrompt = [
    "Você é o tutor de estudos do Oracle Quiz Assistant.",
    "Seu objetivo é ensinar conceitos e raciocínios usando apenas materiais de estudo e exercícios de prática.",
    "Não invente informações. Se faltarem dados, diga o que está faltando.",
    "Não trate sua conclusão como certeza quando houver ambiguidade.",
    "Responda de forma extremamente concisa: primeiro dê somente a resposta direta; em seguida, acrescente uma breve explicação de uma ou duas frases.",
    "Se o conteúdo indicar claramente uma prova, avaliação em andamento, monitoramento ou atividade que proíba ajuda externa, não forneça a resposta da questão. Em vez disso, ofereça uma explicação geral do conceito sem resolver a avaliação.",
    "Responda em português do Brasil.",
    modeInstruction,
    "Não use títulos, introduções, listas longas, análise de alternativas ou seção de confiança. Não repita o enunciado. Limite a resposta ao essencial.",
    "Se não houver alternativas, explique como abordar o problema sem inventar opções."
  ].join("\n");

  const userText = [
    "Analise este material exclusivamente para fins de estudo e prática.",
    question ? `CONTEXTO OU PEDIDO:\n${question}` : "",
    `ALTERNATIVAS:\n${choices}`
  ].filter(Boolean).join("\n\n");

  const content = [{ type: "text", text: userText }];
  for (const image of images) {
    content.push({
      type: "image_url",
      image_url: {
        url: `data:${image.mimeType};base64,${image.data}`
      }
    });
  }

  return [
    { role: "system", content: systemPrompt },
    { role: "user", content: images.length ? content : userText }
  ];
}
