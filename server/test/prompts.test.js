import test from "node:test";
import assert from "node:assert/strict";
import { buildTutorMessages } from "../src/prompts/tutor.js";

test("builds a text-only study prompt", () => {
  const messages = buildTutorMessages({
    question: "Explique a fotossíntese.",
    alternatives: ["Produção de glicose", "Respiração celular"],
    modelMode: "tutor"
  });

  assert.equal(messages.length, 2);
  assert.equal(messages[1].content.includes("Explique a fotossíntese."), true);
  assert.match(messages[0].content, /prova, avaliação em andamento, monitoramento/);
});

test("builds a multimodal message for a confirmed practice capture", () => {
  const messages = buildTutorMessages({
    question: "Explique o conteúdo desta imagem.",
    alternatives: [],
    modelMode: "tutor",
    images: [{ mimeType: "image/jpeg", data: "ZmFrZQ==" }]
  });

  assert.equal(Array.isArray(messages[1].content), true);
  assert.equal(messages[1].content[1].type, "image_url");
  assert.match(messages[1].content[1].image_url.url, /^data:image\/jpeg;base64,/);
});
