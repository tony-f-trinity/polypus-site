/* Polypus · Consumo de cosméticos — tela da ferramenta.
   A lista, a leitura dos valores, as contas (duração, data de compra, gasto) e os textos do
   resultado ficam no núcleo em Rust (rust/cosmeticos, compilado para wasm/). Este arquivo só
   desenha a tela, informa a data de hoje e guarda a lista no localStorage do navegador. */
import init, { Necessaire } from '../wasm/cosmeticos.js';

const CHAVE = 'pp-cosmeticos-v1';
const raiz = document.getElementById('cs-app');
let n;

/* ---------- Ajudantes de DOM ---------- */
function h(tag, attrs, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat()) if (f != null && f !== false) el.append(f.nodeType ? f : String(f));
  return el;
}
const $ = (id) => document.getElementById(id);
const ICONE_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

/* Data de hoje no fuso de quem está usando ("aaaa-mm-dd"). */
function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function guardar() {
  try { localStorage.setItem(CHAVE, n.exportar()); } catch (e) { /* modo privado: segue só na memória */ }
}

/* ---------- Lista editável ---------- */
let UNIDADES = [];
let PERIODOS = [];

function campo(rotulo, controle, extra) {
  return h('label', { class: `cs-campo ${extra || ''}` }, h('span', { class: 'cs-rotulo' }, rotulo), controle);
}

function cartaoProduto(p) {
  const id = p.id;
  const entrada = (cls, attrs) => h('input', { type: 'text', class: cls, autocomplete: 'off', ...attrs });
  const nome = entrada('cs-nome', { id: `cs-nome-${id}`, 'aria-label': 'Nome do produto', placeholder: 'Nome do produto (ex.: Shampoo)' });
  const preco = entrada('cs-num', { inputmode: 'decimal', placeholder: '0,00' });
  const embalagem = entrada('cs-num', { inputmode: 'decimal', placeholder: '0' });
  const unidade = h('select', { 'aria-label': 'Unidade' }, UNIDADES.map((u) => h('option', { value: u.chave }, u.nome)));
  const porUso = entrada('cs-num', { inputmode: 'decimal', placeholder: '0' });
  const sufixo = h('span', { class: 'cs-sufixo', 'aria-hidden': 'true' });
  const vezes = entrada('cs-num', { inputmode: 'numeric', placeholder: '0' });
  const periodo = h('select', { 'aria-label': 'Período' }, PERIODOS.map((o) => h('option', { value: o.chave }, `por ${o.nome}`)));
  const aberto = h('input', { type: 'date', max: '9999-12-31' });

  const preencher = (c) => {
    nome.value = c.nome; preco.value = c.preco; embalagem.value = c.embalagem; unidade.value = c.unidade;
    porUso.value = c.por_uso; vezes.value = c.vezes; periodo.value = c.periodo; aberto.value = c.aberto;
    sufixo.textContent = c.unidade;
  };
  preencher(p);
  const normalizar = () => preencher(JSON.parse(n.campos(id)));

  const ligar = (el, definir, ev = 'input') => {
    el.addEventListener(ev, () => { definir(el.value); atualizar(); });
    if (ev === 'input') el.addEventListener('blur', normalizar);
  };
  ligar(nome, (v) => n.definir_nome(id, v));
  ligar(preco, (v) => n.definir_preco(id, v));
  ligar(embalagem, (v) => n.definir_embalagem(id, v));
  ligar(unidade, (v) => { n.definir_unidade(id, v); sufixo.textContent = v; }, 'change');
  ligar(porUso, (v) => n.definir_por_uso(id, v));
  ligar(vezes, (v) => n.definir_vezes(id, v));
  ligar(periodo, (v) => n.definir_periodo(id, v), 'change');
  ligar(aberto, (v) => n.definir_aberto(id, v), 'change');

  const del = h('button', { type: 'button', class: 'cs-del', 'aria-label': `Remover ${p.nome || 'produto'}`, title: 'Remover', html: ICONE_X,
    onclick: () => { n.remover(id); desenharLista(); atualizar(); } });
  const novo = h('button', { type: 'button', class: 'bt-leve', title: 'A embalagem nova começa a contar hoje',
    onclick: () => { n.comprei_novo(id, hoje()); normalizar(); atualizar(); } }, 'Comprei um novo');

  return h('div', { class: 'cs-produto', id: `cs-produto-${id}` },
    h('div', { class: 'cs-linha-nome' }, nome, del),
    h('div', { class: 'cs-grade' },
      campo('Preço (R$)', preco),
      campo('Embalagem', h('div', { class: 'cs-junto' }, embalagem, unidade)),
      campo('Usa de cada vez', h('div', { class: 'cs-junto' }, porUso, sufixo)),
      campo('Quantas vezes', h('div', { class: 'cs-junto' }, vezes, periodo)),
      campo('Embalagem aberta em', aberto),
      h('div', { class: 'cs-campo cs-campo-bt' }, novo)));
}

function desenharLista() {
  const lista = $('cs-lista');
  const produtos = JSON.parse(n.produtos());
  if (!produtos.length) {
    lista.replaceChildren(h('p', { class: 'cs-vazio' }, 'Nenhum produto. Use “Adicionar produto” para começar.'));
    return;
  }
  lista.replaceChildren(...produtos.map(cartaoProduto));
}

/* ---------- Resultado ---------- */
function atualizar() {
  guardar();
  const r = JSON.parse(n.resultado(hoje()));
  $('cs-resumo').replaceChildren(...r.resumo.map((b) => h('div', null,
    h('span', { class: 'cs-rotulo' }, b.rotulo),
    h('span', { class: 'cs-valor' }, b.valor),
    b.detalhe && h('span', { class: 'cs-detalhe' }, b.detalhe))));

  const out = $('cs-resultado');
  const itens = r.itens.map((i) => h('article', { class: 'cs-item', 'data-estado': i.estado },
    h('div', { class: 'cs-item-topo' },
      h('h3', null, i.nome),
      h('span', { class: `cs-selo ${i.estado}` }, i.selo)),
    h('p', { class: 'cs-quando' }, i.quando),
    i.datas && h('p', { class: 'cs-datas' }, i.datas),
    i.restante != null && h('div', { class: 'cs-restante' },
      h('div', { class: 'cs-trilho', role: 'img', 'aria-label': i.restante_txt },
        h('i', { class: i.estado, style: `width:${(i.restante * 100).toFixed(2)}%` })),
      h('span', null, i.restante_txt)),
    h('dl', { class: 'cs-gastos' },
      h('div', null, h('dt', null, 'Por mês'), h('dd', null, i.mensal)),
      h('div', null, h('dt', null, 'Por ano'), h('dd', null, i.anual)),
      h('div', null, h('dt', null, 'Cada uso'), h('dd', null, i.por_uso.replace(' por uso', '')))),
    i.parte_txt && h('div', { class: 'cs-parte' },
      h('div', { class: 'cs-trilho fino' }, h('i', { style: `width:${(i.parte * 100).toFixed(2)}%` })),
      h('span', null, i.parte_txt)),
    h('p', { class: 'cs-rendimento' }, i.rendimento)));

  const faltando = r.incompletos.length && h('div', { class: 'cs-incompletos' },
    h('h3', null, 'Faltam dados'),
    r.incompletos.map((i) => h('p', null,
      h('button', { type: 'button', class: 'cs-ir', onclick: () => { const c = $(`cs-nome-${i.id}`); if (c) { c.scrollIntoView({ block: 'center' }); c.focus(); } } }, i.nome),
      ' ', i.falta)));

  if (r.vazio && !faltando) {
    out.replaceChildren(h('p', { class: 'cs-vazio' }, 'Cadastre produtos com embalagem, quantidade por uso e frequência para ver quando comprar e quanto gasta.'));
    return;
  }
  out.replaceChildren(...itens, faltando || '');
}

/* ---------- Arquivos: exportar e importar ----------
   O conteúdo dos arquivos (JSON e planilha CSV), a validação e as mensagens de erro vêm do Rust. */
function baixar(conteudo, nome, tipo) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = h('a', { href: url, download: nome });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function avisoArquivo(texto, erro) {
  const m = $('cs-arquivo-msg');
  m.textContent = texto;
  m.classList.toggle('erro', !!erro);
  m.hidden = !texto;
}
function importar(arquivo, aoTrocar) {
  if (arquivo.size > 2_000_000) { avisoArquivo('O arquivo é grande demais (mais de 2 MB).', true); return; }
  arquivo.text().then((texto) => {
    let novo;
    try { novo = n.importar(texto); } catch (e) {
      avisoArquivo(`Não foi possível importar “${arquivo.name}”. ${(e && e.message) || e}`, true);
      return;
    }
    if (n.total_produtos() && !confirm(`Trocar a lista atual (${n.resumo()}) pela do arquivo (${novo.resumo()})?`)) { novo.free(); return; }
    n.free(); n = novo;
    aoTrocar();
    avisoArquivo(`Lista importada de “${arquivo.name}”: ${n.resumo()}.`);
  }, () => avisoArquivo('Não foi possível ler o arquivo.', true));
}

/* ---------- Início ---------- */
async function iniciar() {
  try {
    await init();
  } catch (e) {
    raiz.replaceChildren(h('div', { class: 'cs-erro-geral' }, 'Não foi possível carregar o motor de cálculo (WebAssembly). Abra o site por um servidor local, não direto pelo arquivo. ', (e && e.message) || String(e)));
    return;
  }
  let salvo = null;
  try { salvo = localStorage.getItem(CHAVE); } catch (e) { /* sem armazenamento */ }
  try { n = salvo ? Necessaire.carregar(salvo) : Necessaire.exemplo(hoje()); } catch (e) { n = Necessaire.exemplo(hoje()); }
  UNIDADES = JSON.parse(n.unidades());
  PERIODOS = JSON.parse(n.periodos());

  const antecedencia = h('input', { type: 'number', id: 'cs-antecedencia', min: '0', max: '365', step: '1', inputmode: 'numeric' });
  antecedencia.value = n.antecedencia();
  antecedencia.addEventListener('input', () => { n.definir_antecedencia(antecedencia.value); atualizar(); });
  antecedencia.addEventListener('blur', () => { antecedencia.value = n.antecedencia(); });

  const recarregar = () => { antecedencia.value = n.antecedencia(); desenharLista(); atualizar(); };
  const escolher = h('input', { type: 'file', accept: '.json,.csv,.txt,application/json,text/csv', hidden: true });
  escolher.addEventListener('change', () => { if (escolher.files[0]) importar(escolher.files[0], recarregar); escolher.value = ''; });

  raiz.replaceChildren(h('div', { class: 'cs-colunas' },
    h('section', { class: 'cs-painel', 'aria-label': 'Seus produtos' },
      h('h2', null, 'Seus produtos'),
      h('div', { class: 'cs-antecedencia' },
        h('label', { for: 'cs-antecedencia' }, 'Avisar para comprar quantos dias antes de acabar'),
        h('div', { class: 'cs-junto' }, antecedencia, h('span', { class: 'cs-sufixo' }, 'dias'))),
      h('div', { id: 'cs-lista', class: 'cs-lista' }),
      h('div', { class: 'cs-acoes' },
        h('button', { type: 'button', class: 'btn', onclick: () => {
          const id = n.adicionar(hoje()); desenharLista(); atualizar(); const c = $(`cs-nome-${id}`); if (c) c.focus();
        } }, '+ Adicionar produto'),
        h('button', { type: 'button', class: 'bt-leve', onclick: () => {
          if (n.total_produtos() && !confirm('Trocar a lista atual pelo exemplo?')) return;
          n.restaurar_exemplo(hoje()); desenharLista(); atualizar();
        } }, 'Restaurar exemplo'),
        h('button', { type: 'button', class: 'bt-leve bt-perigo', onclick: () => {
          if (n.total_produtos() && !confirm('Apagar todos os produtos da lista?')) return;
          n.limpar(); desenharLista(); atualizar();
        } }, 'Limpar lista')),
      h('div', { class: 'cs-arquivo' },
        h('span', { class: 'cs-rotulo' }, 'Arquivo'),
        h('div', { class: 'cs-acoes' },
          h('button', { type: 'button', class: 'bt-leve', onclick: () => { baixar(n.exportar(), `cosmeticos-polypus-${hoje()}.json`, 'application/json'); avisoArquivo(''); } }, 'Exportar lista (.json)'),
          h('button', { type: 'button', class: 'bt-leve', onclick: () => { baixar(n.exportar_csv(), `cosmeticos-polypus-${hoje()}.csv`, 'text/csv;charset=utf-8'); avisoArquivo(''); } }, 'Exportar planilha (.csv)'),
          h('button', { type: 'button', class: 'bt-leve', onclick: () => escolher.click() }, 'Importar…'),
          escolher),
        h('p', { class: 'cs-arquivo-msg', id: 'cs-arquivo-msg', role: 'status', hidden: true }),
        h('p', { class: 'cs-arquivo-dica' }, 'O .json guarda a lista exatamente como está. A planilha abre no Excel ou no Google Planilhas com as colunas Produto, Preço, Embalagem, Unidade, Por uso, Vezes, Período e Aberto em; dá para editar lá e importar de volta.'))),
    h('section', { class: 'cs-painel', 'aria-label': 'Resultado', 'aria-live': 'polite' },
      h('h2', null, 'Quando comprar e quanto gasta'),
      h('div', { class: 'cs-resumo', id: 'cs-resumo' }),
      h('div', { id: 'cs-resultado', class: 'cs-resultado' }),
      h('p', { class: 'cs-nota' }, 'A duração é o tamanho da embalagem dividido pelo quanto você usa por dia (quantidade de cada vez × vezes ÷ dias do período). A data em que acaba conta a partir do dia em que a embalagem foi aberta; a data de compra é essa menos a antecedência escolhida. O gasto mensal considera o mês médio de 30,4 dias, então 12 meses somam exatamente um ano. Use “Comprei um novo” ao abrir uma embalagem nova.'))));

  desenharLista();
  atualizar();
}

iniciar();
