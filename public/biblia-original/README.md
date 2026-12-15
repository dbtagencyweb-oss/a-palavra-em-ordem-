# Consulta da Bíblia no idioma original

Os arquivos em `v1/` são dados adaptados da [Bíblia Interlinear de josafams](https://github.com/josafams/biblia-interlinear/tree/2f53eafc80a98f1f3dab0e7d838f93ad451c5ff0), sob [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Atribuição ao projeto Bíblia Interlinear e a seus colaboradores. Consulte a [lista de fontes do projeto](https://josafams.github.io/biblia-interlinear/ler.html), que inclui Open Scriptures Hebrew Bible, SBLGNT, MorphGNT e a edição digital do léxico de James Strong.

Adaptamos os índices de palavra para o leitor da Bíblia Livre de 2018. Mantivemos somente os alinhamentos automáticos com uma correspondência clara de posições numa sequência portuguesa idêntica, com filtros adicionais para palavras gramaticais e numerais. Os dados incluem o lema, a transliteração e a glosa do léxico. O leitor identifica essas correspondências como automáticas.

Para gerar novamente, obtenha os diretórios públicos `dados/cap` e `dados/lex` da revisão acima e execute `node scripts/content/import-bible-lexicon.mjs <pasta-do-repositorio>` na raiz do app.
