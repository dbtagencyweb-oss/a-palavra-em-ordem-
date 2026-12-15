# Arquitetura do Atlas Bíblico

## Auditoria inicial

O projeto usa React e TypeScript, com Vite, Tailwind e estado de navegação em `App.tsx`. Estudos Bíblicos é a tela `GuideScreen`, enquanto `StudiesScreen` é a loja de estudos. O Atlas é aberto sob demanda por uma `Sheet`, com o acesso `guia-atlas`. A ida a uma lição usa a rota atual da Jornada e suspende a mesma instância do Atlas para permitir o retorno.

O catálogo base está em `content/personagens.json`; os dados ampliados, lugares e relações familiares estão em `content/personagens-atlas.json`. As genealogias, conexões, trajetórias e cronologias individuais usam `CharacterInfographics`. Os retratos têm manifesto próprio, três tamanhos WebP e carregamento sob demanda implementado por `Portrait`. A auditoria não encontrou motivo para modificar o catálogo, importar retratos ou reconstruir componentes de mapa.

O mapa de `src/pilgrimage` usa territórios oficiais da Jornada, camadas de exploração e três câmeras: mundo, região e localidade. Os pontos indicam coordenadas relativas às ilustrações. O texto é resolvido pelo parser de referências e pelo `BibleReader`, que também hospeda anotações, linguagem original, reprodução e leitura offline. A expansão deve se limitar à composição ao redor desse leitor.

A identidade usa Playfair Display nos títulos e nas leituras e Arimo na interface. O app e a landing carregam as mesmas fontes locais de `public/fonts/`.

## Implementação

- `atlasKnowledge.ts` adapta os 120 personagens e indexa entidades com chave composta `tipo:slug`. A referência no leitor continua sendo interpretada por `parsePassage`.
- `AtlasKnowledgeViews.tsx` compartilha filtros, cartões, galeria, linha do tempo, ficha, relações e atalhos de lição entre as coleções. `CharacterAtlas` preserva a lista e a galeria dos personagens e estende a pilha de telas existente.
- `AtlasIntegration.tsx` conecta mapa, Estudos e leitor à mesma abertura autorizada. O leitor recebe um botão independente acima do texto, somente em trechos com curadoria.
- A posição de rolagem de cada página é guardada em uma `WeakMap`. Filtros são guardados por coleção. Identidades de páginas repetidas voltam à posição anterior da pilha, que tem limite de 24 entradas.
- `territories`, `TravelRoute`, `PersonalTimeline`, `ScriptureButton`, `Portrait`, `Sheet`, `PilgrimageMap` e `BibleReader` mantêm suas responsabilidades. Não há novo backend, biblioteca gráfica nem esquema de dados de usuários.
- O mapa externo permanece montado debaixo do Atlas. Ao retornar a um mapa aberto dentro do Atlas, o mapa retoma o alvo da ficha; o pan manual e o estado da cena interna são transitórios.

## Disponibilidade e publicação

Em DEV, o carregador combina os dados existentes com `content/atlas/conhecimento.json`. O import dessa amostra é eliminado do build de produção. No ambiente de produção, uma extensão opcional `knowledge` pode vir do mesmo dataset protegido em `premium_lessons`. O índice inclui apenas registros publicados nesse ambiente e elimina ligações para fichas indisponíveis. A interface oferece apenas coleções com registros acessíveis. O comando de upload existente recusa demonstrações quando alguém tenta incluí-las no payload protegido.

| Biblioteca | Fichas demonstrativas |
| --- | --- |
| Povos e civilizações | Egípcios, Cananeus, Hebreus e israelitas, Babilônios, Romanos |
| Cidades e regiões | Canaã, Jerusalém, Egito, Babilônia, Galileia |
| Acontecimentos | Chamado de Abraão, Êxodo, Exílio babilônico, Ressurreição de Jesus, Pentecostes |

## Estrutura adicionada

- `content/atlas/conhecimento.json` reúne quinze fichas das novas bibliotecas, dez modelos futuros, 28 vínculos explícitos e cinco contextos de leitura.
- `src/content/atlasKnowledge.ts` define as entidades, relações e consultas.
- `src/atlas/AtlasKnowledgeViews.tsx`, `src/atlas/AtlasIntegration.tsx` e `src/atlas/knowledge.css` implementam as visualizações e os pontos de entrada.
- `scripts/content/atlas-knowledge.test.mjs` valida o catálogo, as referências, as ligações e a publicação.
- `docs/atlas/ROADMAP.md`, `docs/atlas/CONTENT_GUIDE.md`, `docs/atlas/IMAGE_MANIFEST.json` e `docs/atlas/RELATIONSHIPS.md` registram a continuidade editorial, os recursos visuais e o cadastro.

## Arquivos existentes ajustados

- `src/App.tsx`, `src/screens/GuideScreen.tsx`, `src/screens/studies.css` e `src/ui/StudyShortcuts.tsx` conectam a central a Estudos e preservam os demais atalhos.
- `src/atlas/AtlasDataContext.tsx`, `src/atlas/CharacterAtlas.tsx`, `src/atlas/CharacterInfographics.tsx` e `src/content/characters.ts` conectam as fichas e os dados legados ao índice.
- `src/pilgrimage/PilgrimageMap.tsx`, `src/pilgrimage/pilgrimage.css`, `src/screens/LessonScreen.tsx` e `src/ui/BibleReader.tsx` oferecem a exploração contextual. `src/ui/Sheet.tsx` respeita o foco já posicionado dentro da janela.
- `scripts/content/upload.mjs` verifica o status e a integridade dos vínculos do dataset protegido antes do envio.
- `e2e/atlas.spec.ts` cobre o fluxo demonstrativo, busca, mapa e leitura. `scripts/content/characters.test.mjs` mantém a verificação dos retratos e dá margem para a leitura dos 363 arquivos WebP na suíte paralela.

## Validação

### Prova de conceito do Templo de Salomão

O leitor e o mapa geográfico usam o índice do Atlas para abrir fichas de personagens, povos e lugares. A expansão usa a mesma entrada autorizada do Atlas quando houver vínculos editoriais. As rotas e cronologias já têm visualizações nas fichas dos personagens. Estudos usa `GuideScreen` e a landing já tem o bloco `AtlasAndRoadmap`. A publicação de acervo pago segue o dataset protegido e as permissões existentes.

Em DEV, Estudos oferece a Bíblia Imersiva. Ao abrir o Templo, o navegador solicita o GLB a uma rota restrita ao servidor local. O visualizador carrega Three.js sob demanda e aceita somente recursos internos ao arquivo. Ele oferece órbita, zoom e reenquadramento. A resolução é limitada e a renderização ocorre quando a cena muda. O protótipo fica fora do build de produção.

O SKP inspecionado tem cabeçalho 26.1.194, 33 materiais e 25 imagens JPEG. Os metadados indicam polegadas e contêm nomes como Holy Place, Temple Outer Area e Altar. A escala física, a geometria, os interiores e a proveniência aguardam verificação. A fonte fica em `private/immersive/templo-de-salomao/`, fora do Git e bloqueada pelo servidor local.

Abra o SKP numa versão compatível do SketchUp e use **Arquivo → Exportar → Modelo 3D → GLTF Binary File (.glb)**. Se essa opção não estiver disponível, exporte COLLADA com as texturas, importe no Blender e exporte em glTF Binary com os recursos incorporados. Preserve grupos e nomes para localizar os pontos interativos após a inspeção. Use 5 MB como meta inicial de otimização para celular, a confirmar com medições do modelo real. [Exportação glTF no SketchUp](https://help.sketchup.com/en/sketchup/working-gltf-files)

Antes da publicação, registre autor, origem e permissão para uso comercial, adaptação e distribuição web. A prévia pública e o modelo completo terão escopos próprios. Mantenha binários não aprovados fora de `public/`.

O DAE recebido foi convertido localmente com ColladaLoader e GLTFExporter. O GLB resultante tem 9.379.796 bytes e 21 texturas incorporadas. O GLTFLoader abriu o arquivo sem dependências externas e leu 109.409 triângulos na cena, contando instâncias. A revisão visual, a identificação de interiores e a comparação com a meta mobile continuam pendentes.

- O build TypeScript, Vite e PWA concluiu. O JavaScript carregado sob demanda para a janela do Atlas mede cerca de 34 kB, ou 10 kB com gzip. O aviso de tamanho do Vite refere-se ao componente `PrayerHands3D`.
- A verificação do catálogo, dos retratos e dos destinos do mapa passou nos dez testes focados.
- A suíte unitária geral registrou 296 aprovações e 11 falhas. Elas estão nos testes de status dos estudos por livro, desbloqueio da Trilha 2 e renderização isolada dos cartões que abrem o leitor sem `ProgressProvider`.
- A rodada de regressão passou nos 33 testes de Chromium. Ela cobre o percurso obrigatório, retorno com filtros, mapa, áudio, anotações, a estante e o catálogo. Em 320 px, foram verificados o foco por teclado e a ampliação de texto a 200% na biblioteca de acontecimentos. O retrato de José de Nazaré também foi carregado na galeria em uma verificação separada.
- Os conteúdos novos foram verificados no ambiente local. A revisão editorial, as ilustrações definitivas e a validação com um dataset publicado permanecem pendentes.
