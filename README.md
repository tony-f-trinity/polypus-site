# Polypus

Site estático (HTML, CSS e JavaScript puro). As quatro ferramentas (receitas, distribuidor de verba, à vista ou parcelado e consumo de cosméticos) têm o núcleo em Rust, compilado para WebAssembly; o resultado já compilado fica em `wasm/`, então o site continua sem etapa de build para quem só quer abrir.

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

Depois de mudar o Rust, recompile (no VS Code: tarefa "Polypus: compilar receitas (Rust)"):
```
powershell -ExecutionPolicy Bypass -File rust/receitas/build.ps1   # Windows
bash rust/receitas/build.sh                                         # Linux/macOS
```
Precisa de `rustup target add wasm32-unknown-unknown` e `cargo install wasm-bindgen-cli --version 0.2.100`.
Testes: `cargo test` dentro de `rust/receitas`.

Os dados de cada pessoa ficam no localStorage do navegador (chave `pp-receitas-v1`); os botões Exportar/Importar trocam por um arquivo `.json`.

## Distribuidor de verba (Rust)
- `verba.html`, `js/verba.js`, `css/verba.css`: tela da ferramenta.
- `rust/verba/src/distribuir.rs`: divisão da verba pela prioridade de cada produto.
- `rust/verba/src/arquivo.rs` e `formato.rs`: arquivo salvo/importado e números em pt-BR.
- `rust/verba/src/lib.rs`: o que o JavaScript enxerga.
- Recompilar: tarefa "Polypus: compilar distribuidor de verba (Rust)" ou `rust/verba/build.ps1` (Windows) / `rust/verba/build.sh` (Linux/macOS). Os dados ficam no localStorage (chave `pp-verba-v1`).

## À vista ou parcelado (Rust)
- `parcelas.html`, `js/parcelas.js`, `css/parcelas.css`: tela da ferramenta.
- `rust/parcelas/src/calculo.rs`: rendimento no CDI, IR regressivo proporcional ao rendimento de cada resgate, valor necessário hoje e juros embutido.
- `rust/parcelas/src/lib.rs`: o que o JavaScript enxerga (classe `Comparador`), com os textos do resultado.
- Recompilar: tarefa "Polypus: compilar à vista ou parcelado (Rust)" ou `rust/parcelas/build.ps1` (Windows) / `rust/parcelas/build.sh` (Linux/macOS). Os valores ficam no localStorage (chave `pp-parcelas-v1`).

## Consumo de cosméticos (Rust)
- `cosmeticos.html`, `js/cosmeticos.js`, `css/cosmeticos.css`: tela da ferramenta.
- `rust/cosmeticos/src/calculo.rs`: duração da embalagem, data em que acaba, data de compra (com antecedência) e gasto por uso, mês e ano.
- `rust/cosmeticos/src/formato.rs`: dinheiro, quantidades (ml, g, unidades) e datas em pt-BR.
- `rust/cosmeticos/src/arquivo.rs`: arquivo salvo/importado (.json e planilha .csv).
- `rust/cosmeticos/src/lib.rs`: o que o JavaScript enxerga (classe `Necessaire`), com os textos do resultado.
- Recompilar: tarefa "Polypus: compilar consumo de cosméticos (Rust)" ou `rust/cosmeticos/build.ps1` (Windows) / `rust/cosmeticos/build.sh` (Linux/macOS). Os dados ficam no localStorage (chave `pp-cosmeticos-v1`).
