# Privacidade e captura de tela

O Oracle Quiz Assistant foi pensado para sessões de estudo iniciadas conscientemente pelo usuário.

## O que acontece durante a captura

1. O usuário confirma que o material é de estudo ou prática.
2. O usuário escolhe uma janela ou monitor na lista exibida pelo aplicativo.
3. O aplicativo inicia uma sessão de compartilhamento de tela do Electron. O indicador de captura permanece visível na janela.
4. Os quadros são processados localmente para detectar mudanças visuais.
5. Por padrão, as imagens permanecem locais. O usuário pode clicar em **Analisar captura** ou ativar explicitamente **Analisar automaticamente quando detectar uma mudança relevante**. Nesse segundo caso, cada nova captura que passar pelo filtro local de mudanças é enviada ao OpenRouter.

A captura contínua não envia imagens continuamente. Não há captura escondida, inicialização automática com o Windows, gravação de áudio, keylogging, cliques automatizados ou preenchimento de respostas.

## Dados enviados

Quando o usuário solicita uma análise, o aplicativo envia ao backend local:
- o texto de contexto digitado, se houver;
- uma imagem JPEG da captura mais recente;
- o modelo selecionado e o modo individual ou comparação.

O backend encaminha esses dados ao provedor OpenRouter com a chave configurada localmente em server/.env. Consulte as políticas do provedor antes de enviar conteúdo pessoal, privado ou de terceiros.

## Dados armazenados

O histórico é salvo no localStorage do perfil Electron neste dispositivo. Ele guarda texto de contexto, resposta, nome do modelo e data. A imagem original não é adicionada ao histórico.

## Controles

- **Pausar:** interrompe novas capturas sem encerrar a sessão de compartilhamento.
- **Retomar:** volta a observar a fonte escolhida.
- **Parar:** encerra as faixas de captura.
- **Análise automática:** vem desativada e pode ser ligada/desligada pelo usuário; só funciona após a confirmação de uso em estudo/prática.
- **Fechar:** encerra a janela e a sessão.

## Uso responsável

Não use o aplicativo durante provas, avaliações em andamento, ambientes monitorados ou atividades que proíbam assistência externa. Se o material exibido indicar uma avaliação ativa, o tutor deve evitar fornecer a resposta direta e priorizar uma explicação geral do conceito.
