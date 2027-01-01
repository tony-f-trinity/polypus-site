# Polypus

Site estático (HTML, CSS e JavaScript puro). As quatro ferramentas (receitas, Hit Delights (objetivos de compra por prioridade), à vista ou parcelado e consumo de produtos) têm o núcleo em Rust, compilado para WebAssembly; o resultado já compilado fica em `wasm/`, então o site continua sem etapa de build para quem só quer abrir.

## Serviços
Um serviço junta várias ferramentas num só sistema. Eles ficam em `servicos` no `js/dados.js` e aparecem em `servicos.html` e na página inicial.

- **Painel Polypus** (`painel.html`, `js/painel.js`, `css/painel.css`): a aba Resumo lê o que cada ferramenta salvou no localStorage e calcula com o mesmo WebAssembly delas; as outras abas abrem a ferramenta completa num iframe com `?embutido=1`, que esconde o cabeçalho, o rodapé e a trilha do site.

## App (PWA) e celular

O site pode ser instalado como app no celular ("Adicionar à tela inicial") e funciona offline:

- `manifest.webmanifest`: nome, cores e ícones do app; abre direto no Painel Polypus e tem atalhos para cada ferramenta.
- `assets/app/`: ícones (192, 512, versão *maskable* e `apple-touch-icon`), gerados a partir de `assets/polypus.svg`.
- `sw.js`: service worker com rede primeiro e cópia em cache quando não há internet. **Ao mudar a lista de arquivos, aumente `VERSAO`** para limpar o cache antigo.
- No celular, as ferramentas mais longas viram abas (Hit Delights: Objetivos | Distribuição; Consumo: Quando comprar | Produtos), a introdução da página mostra 3 linhas com "Ler mais" e a comparação do "À vista ou parcelado" vira cartões.

## Rodar em localhost

**Opção 1: Live Server (VS Code)**
1. Abra esta pasta no VS Code e instale a extensão recomendada **Live Server**.
2. Clique em **Go Live** na barra de status. O site abre em http://localhost:5500

**Opção 2: Python**
- No VS Code: `Ctrl+Shift+B` (tarefa "Polypus: servidor local").
- Ou no terminal, dentro da pasta: `python -m http.server 8080` (no Linux: `python3 -m http.server 8080`)
- Acesse http://localhost:8080

Abrir o `.html` direto pelo arquivo (file://) não funciona nas páginas das ferramentas: o navegador só carrega WebAssembly por um servidor.

## Publicar no GitHub Pages
O site já está pronto para o GitHub Pages: todos os caminhos são relativos (funciona em `https://<usuário>.github.io/<repositório>/`), o WebAssembly já compilado está em `wasm/` e o arquivo `.nojekyll` faz o GitHub servir os arquivos como estão, sem passar pelo Jekyll.

1. Envie o projeto para o GitHub (`git push`).
2. No repositório: **Settings > Pages > Build and deployment**.
3. Em **Source**, escolha **Deploy from a branch**; em **Branch**, escolha `main` e a pasta `/ (root)`. Salve.
4. Em um ou dois minutos o site fica no endereço mostrado nessa mesma tela.

Depois de mudar o Rust, recompile e faça commit da pasta `wasm/` junto: o GitHub Pages não compila nada, só publica os arquivos.

## Onde editar
- `js/dados.js`: lista de ferramentas e projetos (o único arquivo que você precisa mudar para o conteúdo).
- `css/polypus.css`: cores, fontes e layout.
- `js/polypus.js`: tema claro/escuro, menu do celular, busca e filtros.
- `index.html`, `ferramentas.html`, `projetos.html`: as páginas.
- `projeto.html`: página de cada projeto (`projeto.html?id=<id>`), montada a partir de `js/dados.js`, com um campo de anotações salvo no navegador (localStorage) e cópia de segurança em .json.
- `assets/logo-polypus.png`: logo do cabeçalho (a cor vem do tema, em `.logo-marca` no CSS).
- `assets/polypus.svg`: ícone da aba.
- `modelos/`: modelos 3D (.glb) dos projetos, ligados pelo campo `modelo` em `js/dados.js`. Veja `modelos/LEIAME.md`.
- `receitas.html`, `js/receitas.js`, `css/receitas.css`: tela da ferramenta Custo e nutrição de receitas.

## Ferramenta de receitas (Rust)
- `rust/receitas/src/modelo.rs`: alimentos, receitas, unidades e medidas (xícara, colher…).
- `rust/receitas/src/calculo.rs`: validação e cálculo de custo, nutrientes, por 100 g e %VD (ANVISA).
- `rust/receitas/src/formato.rs`: arquivo salvo/importado, dados de exemplo, números em pt-BR.
- `rust/receitas/src/lib.rs`: o que o JavaScript enxerga (classe `Livro`).
- `rust/receitas/src/plano.rs`: plano da semana (meal prep): lotes inteiros de cada receita, custo da semana e do mês, média por refeição e lista de compras com as embalagens. O total por semana é o que o Caminho das finanças vai usar como "comida em casa".

Depois de mudar o Rust, recompile (no VS Code: tarefa "Polypus: compilar receitas (Rust)"):
```
powershell -ExecutionPolicy Bypass -File rust/receitas/build.ps1   # Windows
bash rust/receitas/build.sh                                         # Linux/macOS
```
Precisa de `rustup target add wasm32-unknown-unknown` e `cargo install wasm-bindgen-cli --version 0.2.100`.
Testes: `cargo test` dentro de `rust/receitas`.

Os dados de cada pessoa ficam no localStorage do navegador (chave `pp-receitas-v1`); os botões Exportar/Importar trocam por um arquivo `.json`.

## Hit Delights: distribuidor de verba (Rust)
- `verba.html`, `js/verba.js`, `css/verba.css`: tela da ferramenta.
- `rust/verba/src/distribuir.rs`: divisão da verba pela prioridade de cada produto.
- `rust/verba/src/arquivo.rs` e `formato.rs`: arquivo salvo/importado e números em pt-BR.
- `rust/verba/src/lib.rs`: o que o JavaScript enxerga.
- A lista começa agrupada por tag e pode ser vista em **Lista** ou **Blocos** (preferência salva em `pp-verba-tela`). Um produto entra num projeto só arrastando pela alça ⠿ (em qualquer ordem); reordenar arrastando vale na “Ordem manual”. Os botões “+” (novo produto aqui) e “×” (apagar) são contextuais: aparecem com o mouse em cima, ao tocar na linha ou com o foco nela.
- Recompilar: tarefa "Polypus: compilar distribuidor de verba (Rust)" ou `rust/verba/build.ps1` (Windows) / `rust/verba/build.sh` (Linux/macOS). Os dados ficam no localStorage (chave `pp-verba-v1`).

## À vista ou parcelado (Rust)
- `parcelas.html`, `js/parcelas.js`, `css/parcelas.css`: tela da ferramenta.
- `rust/parcelas/src/calculo.rs`: rendimento no CDI, IR regressivo proporcional ao rendimento de cada resgate, valor necessário hoje e juros embutido.
- `rust/parcelas/src/lib.rs`: o que o JavaScript enxerga (classe `Comparador`), com os textos do resultado.
- Recompilar: tarefa "Polypus: compilar à vista ou parcelado (Rust)" ou `rust/parcelas/build.ps1` (Windows) / `rust/parcelas/build.sh` (Linux/macOS). Os valores ficam no localStorage (chave `pp-parcelas-v1`).

## Consumo de produtos (Rust)
Cosméticos, limpeza, higiene, pet, escritório… tudo o que acaba, menos comida. Cada produto tem uma categoria (listas antigas, sem categoria, entram como "Cuidados pessoais"). Os arquivos continuam com os nomes `cosmeticos` e a mesma chave no localStorage, para não perder as listas salvas.

- `cosmeticos.html`, `js/cosmeticos.js`, `css/cosmeticos.css`: tela da ferramenta.
- `js/contas-fixas.js`: a aba Contas fixas (aluguel, luz, internet, parcelas). Usa o núcleo `rust/caminho` e salva na chave do Caminho (`pp-caminho-v1`), então as contas entram direto nos gastos correntes da cascata.
- `rust/cosmeticos/src/calculo.rs`: duração da embalagem, data em que acaba, data de compra (com antecedência) e gasto por uso, mês e ano.
- `rust/cosmeticos/src/formato.rs`: dinheiro, quantidades (ml, g, unidades, metros) e datas em pt-BR.
- `rust/cosmeticos/src/arquivo.rs`: arquivo salvo/importado (.json e planilha .csv).
- `rust/cosmeticos/src/lib.rs`: o que o JavaScript enxerga (classe `Necessaire`), com os textos do resultado.
- Recompilar: tarefa "Polypus: compilar consumo de cosméticos (Rust)" ou `rust/cosmeticos/build.ps1` (Windows) / `rust/cosmeticos/build.sh` (Linux/macOS). Os dados ficam no localStorage (chave `pp-cosmeticos-v1`).
- `rust/cosmeticos/src/lib.rs` também tem `compras_previstas`, usada pelo Calendário.

## Calendário de compras e pagamentos (Rust)
Mostra num calendário o dia de comprar a próxima embalagem de cada produto do Consumo de produtos (ciclo após ciclo) e os dias de pagamento cadastrados, com os períodos entre um pagamento e outro e exportação `.ics`.

- `calendario.html`, `js/calendario.js`, `css/calendario.css`: tela da ferramenta (também é uma aba do Painel Polypus).
- `rust/calendario/src/datas.rs`: dia da semana, Páscoa, feriados nacionais (Carnaval e Corpus Christi como ponto facultativo) e dias úteis.
- `rust/calendario/src/pagamento.rs`: dia fixo (antecipa, adia ou mantém em fim de semana/feriado), Nº dia útil (com ou sem sábado, regra da CLT) e último dia útil.
- `rust/calendario/src/lib.rs`: o que o JavaScript enxerga (classe `Calendario`): mês, períodos, resumo do Painel e arquivo .ics.
- Depende de `rust/cosmeticos` (as datas de compra saem do mesmo cálculo). Recompilar: `rust/calendario/build.sh`. Os dias de pagamento ficam no localStorage (chave `pp-calendario-v1`); as compras são lidas de `pp-cosmeticos-v1`.

## Divisor de investimentos (Rust)
Pega o salário, separa uma porcentagem para investir e divide o aporte entre classes de investimento (até 8, uma cor fixa para cada posição). Dois modos: pelos pesos, ou rebalanceando (o aporte vai para as classes abaixo da meta, na proporção do que falta). Tem modelos de partida (Conservador, Moderado, Arrojado), "Já investi" (soma a divisão ao saldo de cada classe, com desfazer) e pode usar como salário a soma dos dias de pagamento do Calendário.

- `investimentos.html`, `js/investimentos.js`, `css/investimentos.css`: tela da ferramenta (também é uma aba do Painel Polypus).
- `rust/investimentos/src/lib.rs`: aporte, divisão no centavo (maiores restos), rebalanceamento, modelos e o que o JavaScript enxerga (classe `Carteira`).
- `rust/investimentos/src/formato.rs`: dinheiro e porcentagens em pt-BR.
- Recompilar: `rust/investimentos/build.sh` (Linux/macOS) ou `rust/investimentos/build.ps1` (Windows). Os dados ficam no localStorage (chave `pp-investimentos-v1`).

## Comer fora (Rust)
Soma o que se gasta comendo fora (valor × vezes, por dia útil, semana ou mês), desconta o vale-refeição/alimentação (primeiro dos gastos de Rotina, depois dos de Lazer) e compara um gasto de fora com uma receita feita em casa, mostrando a economia de trocar algumas vezes por semana.

- `js/fora.js`, `css/fora.css`: a aba Comer fora do Consumo de produtos (`montarFora`). `fora.html` só redireciona para `cosmeticos.html#fora`, para os links antigos.
- `rust/fora/src/lib.rs`: gasto por mês, vale, Rotina/Lazer, comparação e o que o JavaScript enxerga (classe `Fora`). Depende de `rust/receitas` (custo por porção e plano da semana).
- Recompilar: `rust/fora/build.sh` ou `rust/fora/build.ps1`. Os dados ficam no localStorage (chave `pp-fora-v1`).

## Caminho das finanças (Rust)
Primeira aba do Painel Polypus. Um passo a passo em 5 etapas (quanto entra → investir primeiro → gastos correntes → gastos opcionais → rotina do período) que distribui a renda nesta ordem: investimentos, gastos correntes, opcionais (lazer comendo fora e, o resto, Hit Delights).

- Período: começa no próximo pagamento do Calendário e dura 5 semanas (recomendado), 1 mês ou 4 semanas. A renda é a de um mês; valores mensais contam proporcionalmente aos dias, a comida de casa pelas semanas e as recompras pelas datas reais.
- Se os gastos correntes não cabem depois de investir, o investimento do período diminui só o necessário (opção ligada por padrão; a % salva no Divisor não muda).
- Contas do mês ficam na aba **Contas fixas** do Consumo de produtos (`js/contas-fixas.js`), com os dados na chave do Caminho (`pp-caminho-v1`) e o cálculo em `rust/caminho` (com dívidas e juros: acima de 2% a.m. aparece um aviso). A reserva de emergência é uma classe do Divisor de investimentos, medida em meses de gastos correntes.
- O caminho é feito dentro das ferramentas: são 8 etapas (quanto entra → investir → contas fixas → comer fora → recompras → comida em casa, opcional → objetivos de compra → fechar o período), cada uma numa ferramenta. `js/caminho-trilha.js` (com `css/caminho-trilha.css`) é incluído em cada ferramenta da trilha: enquanto a pessoa segue o caminho, mostra no topo a etapa, o que fazer ali, os números da cascata (recalculados a cada mudança) e os botões para a etapa anterior e a próxima. Dentro do Painel, esses botões trocam a aba. O estado da trilha fica na chave `pp-caminho-passo`. Contas fixas, comer fora e recompras são abas do Consumo de produtos; o fechamento é feito na própria página do Caminho.
- Os botões "Registrar no Divisor", "Somar à verba", "Usar X%" e "Levar a renda" são os únicos que gravam nas outras ferramentas, sempre com Desfazer.
- `caminho.html`, `js/caminho.js`, `css/caminho.css`: tela.
- `rust/caminho/src/lib.rs`: cascata, período, reserva, rotina e o que o JavaScript enxerga (classe `Caminho`). Depende de `rust/calendario`, `rust/cosmeticos`, `rust/investimentos`, `rust/receitas` e `rust/fora`.
- Recompilar: `rust/caminho/build.sh` ou `rust/caminho/build.ps1` (recompile o Caminho depois de mudar qualquer uma dessas). Os dados ficam no localStorage (chave `pp-caminho-v1`).

## Começar vazio

Nenhuma ferramenta vem com gastos ou produtos de exemplo: sem nada salvo, cada uma começa vazia e mostra como adicionar e como preencher cada campo. A exceção é o Divisor de investimentos, que começa com a divisão recomendada. O Calendário também não usa mais produtos de exemplo do Consumo, e o Comer fora não usa receitas de exemplo (as Receitas são opcionais).

## Primeiro uso

- **Entrada**: o botão "Organizar minhas finanças" (início e Serviços) leva ao Caminho. Sem nada salvo em nenhuma ferramenta, o Caminho (também dentro do Painel) mostra uma tela de boas-vindas com as 8 etapas e um botão só, que liga a trilha e abre a primeira etapa.
- **Barra da trilha** (`js/caminho-trilha.js`): etapa vazia mostra "Pular para: …"; quando ela fica pronta, aparece "✓ Pronto", o botão "Próximo" ganha destaque e um aviso fixo embaixo da tela leva à próxima.
- **Modo foco**: enquanto o primeiro caminho não é concluído (`pp-caminho-passo` → `concluido`), as ferramentas escondem a introdução da página e o Painel esconde as abas (com "Mostrar todas as abas", que grava `livre`).
- **Divisor**: a divisão recomendada só conta no Caminho depois de confirmada (campo `confirmado` no núcleo; dados antigos sem o campo contam como confirmados). Enquanto não confirmada, o salário vem da renda do Calendário.
- **Etapas feitas**: Comer fora só conta com algum gasto (ou o vale) e Recompras com algum produto com preço; abrir a aba e salvar uma lista vazia não basta.
- **Listas comuns**: Contas fixas, Comer fora e Produtos têm "Começar por uma lista comum" (sem valores/preços).
- **Conclusão**: no "Fechar o período" da primeira vez, um resumo do mês, o lembrete `.ics` do próximo pagamento e "Concluir o primeiro caminho".
- No Consumo, as Contas fixas e a barra da trilha usam o mesmo núcleo do Caminho: a inicialização do WebAssembly é compartilhada (`window.__ppWasm`) para não instanciar duas vezes.

## Para onde vai o dinheiro (Resumo do Painel)

No topo da aba Resumo. Os números vêm do núcleo do Caminho (`rust/caminho/src/destinos.rs`, no campo `destinos` do resultado), então fecham com a cascata:

- **Cascata**: entra → investir → gastos correntes → lazer → sobra (ou falta).
- **Por categoria**: cada classe do Divisor, cada categoria das contas fixas, comida em casa, comer fora, recompras por categoria, lazer e sobra.
- **Dia a dia**: o saldo estimado do período (pagamentos e recompras no dia em que caem, o investimento no primeiro pagamento, o resto por igual a cada dia). Setas do teclado andam pelos dias.
- **50/30/20**: necessidades, desejos e investir comparados com a referência.
- Cada visão tem **Ver tabela**; a escolhida fica salva em `pp-painel-visao`.
- **Insights** (atenção / bom / saiba) e **Para ver mais** (o que preencher, com o botão para a ferramenta) aparecem conforme as ferramentas são preenchidas.
