# Cadastro de conteúdo do Atlas

1. Em DEV, acrescente um registro em `content/atlas/conhecimento.json`. Em `id`, use um slug estável em minúsculas, sem acentos e com hífens. A chave pública do registro tem o formato `tipo:id`.
2. Inclua título, classificação, resumo, testamentos, referências do leitor e uma ou mais eras oficiais quando houver uma associação. Para validar os nomes das eras, consulte `characterEras` em `src/content/characters.ts`. Use `days` apenas quando houver lições correspondentes.
3. Escreva as seções como título e texto. Identifique a natureza da afirmação no campo `evidence`, como `Relato bíblico`, `Tradição religiosa`, `Documentado historicamente`, `Hipótese acadêmica`, `Localização aproximada` ou `Cronologia debatida`. Inclua fontes efetivamente consultadas. Quando faltar base para uma data ou localização, registre a incerteza.
4. Use `date.order` para ordenar fichas cronológicas e `date.kind` para marcar um episódio ou período. `date.label` é o texto exibido e pode ser relativo à narrativa.
5. Acrescente os vínculos em `relations` e os recortes de leitura em `contexts`. Contextos de leitura são explícitos, não extraídos automaticamente do texto.
6. O status começa em `demonstrativo` para protótipos, ou `rascunho` para conteúdo editorial. Depois, use `em-revisao`, `aprovado` e, após autorização editorial de publicação, `publicado`.

### Imagens

#### Artes dos mapas

- Preserve os originais em `media-bruta/mapas/`. Gere WebP em 640 e 1600 px para visão geral e regiões, e em 360 e 1280 px para vistas aéreas. O manifesto `content/atlas/mapas-media.json` registra a origem, as dimensões, o tamanho e os arquivos que a interface abre sob demanda.
- Em `src/content/atlasMapArtwork.ts`, cada recorte aponta para uma arte, um retângulo na visão geral e suas posições de referência. Use coordenadas normalizadas relativas à própria imagem, com origem no canto superior esquerdo. Recalibre os pontos e teste a imagem em celular ao substituir uma arte.
- Utilize as chaves de lugar do Atlas nas rotas. Vincule a passagem bíblica e indique quando a linha representa apenas a ligação narrativa entre os pontos. Cenas de localização indefinida, como o Éden, entram como ilustrações sem marcador geográfico.

#### Ilustrações das fichas

O manifesto lista o destino esperado, a proporção e o estado de cada ilustração. Os desenhos temporários são SVGs geométricos embutidos na interface e não fazem downloads. Os retratos continuam sob `public/media/personagens/`.

Para substituir um desenho, salve o WebP aprovado sob `public/media/atlas/<categoria>/<slug>.webp`. No registro, acrescente `image` com `path` (URL relativa a `public`), `width`, `height` e `alt`. Um `thumbnail` opcional deve usar a mesma proporção. Atualize o manifesto e rode os testes. Para o material de produção, prepare a imagem com direitos e atribuição definidos. As imagens das fichas são rotuladas como ilustrativas.

### Ativação de coleções

Aparece em DEV quem tem ao menos uma ficha demonstrativa ou publicada. Fora de DEV, a coleção aparece ao haver um registro publicado no dataset protegido. Para liberar, copie somente os registros aprovados para publicação no campo `knowledge` de uma cópia revisada de `content/personagens-atlas.json`, com status `publicado`, seus vínculos válidos e os contextos habilitados. Preserve os campos legados. Execute os testes e faça o envio explícito pelo fluxo já existente de `content:upload -- guia-atlas` no ambiente apropriado. O arquivo de demonstrações não é fonte de upload.

### Verificação

```powershell
npm.cmd test -- scripts/content/atlas-knowledge.test.mjs scripts/content/characters.test.mjs
npm.cmd run test:e2e -- e2e/atlas.spec.ts
npm.cmd run build
```
