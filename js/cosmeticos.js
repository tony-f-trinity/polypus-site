/* Polypus · Consumo de produtos — tela da ferramenta (cosméticos, limpeza, higiene, pet…
   tudo o que acaba e precisa ser comprado de novo, menos comida).
   A lista, a leitura dos valores, as contas (duração, data de compra, gasto) e os textos do
   resultado ficam no núcleo em Rust (rust/cosmeticos, compilado para wasm/). Este arquivo só
   desenha a tela, informa a data de hoje e guarda a lista no localStorage do navegador. */
import init, { Necessaire } from '../wasm/cosmeticos.js';
import { montarContas } from './contas-fixas.js';
import { montarFora } from './fora.js';

const CHAVE = 'pp-cosmeticos-v1';
const CHAVE_TELA = 'pp-cosmeticos-tela';   // aba escolhida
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
const ICONE_SETA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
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
let CATEGORIAS = [];
let filtroCategoria = '';   // '' = todas
const abertos = new Set();  // produtos com o cartão aberto para editar

const EXEMPLOS = {
  pessoal: 'Shampoo', limpeza: 'Detergente', lavanderia: 'Sabão para roupas', casa: 'Refil do filtro de água',
  saude: 'Lente de contato', bebe: 'Fraldas', pet: 'Areia higiênica', escritorio: 'Papel A4', outros: 'Produto',
};

function campo(rotulo, controle, extra) {
  return h('label', { class: `cs-campo ${extra || ''}` }, h('span', { class: 'cs-rotulo' }, rotulo), controle);
}

function cartaoProduto(p) {
  const id = p.id;
  const entrada = (cls, attrs) => h('input', { type: 'text', class: cls, autocomplete: 'off', ...attrs });
  const nome = entrada('cs-nome', { id: `cs-nome-${id}`, 'aria-label': 'Nome do produto', placeholder: `Nome do produto (ex.: ${EXEMPLOS[p.categoria] || 'Detergente'})` });
  const categoria = h('select', { class: 'cs-categoria', 'aria-label': 'Categoria' }, CATEGORIAS.map((c) => h('option', { value: c.chave }, c.nome)));
  const preco = entrada('cs-num', { inputmode: 'decimal', placeholder: '0,00' });
  const embalagem = entrada('cs-num', { inputmode: 'decimal', placeholder: '0' });
  const unidade = h('select', { 'aria-label': 'Unidade' }, UNIDADES.map((u) => h('option', { value: u.chave }, u.nome)));
  const porUso = entrada('cs-num', { inputmode: 'decimal', placeholder: '0' });
  const sufixo = h('span', { class: 'cs-sufixo', 'aria-hidden': 'true' });
  const vezes = entrada('cs-num', { inputmode: 'numeric', placeholder: '0' });
  const periodo = h('select', { 'aria-label': 'Período' }, PERIODOS.map((o) => h('option', { value: o.chave }, `por ${o.nome}`)));
  const aberto = h('input', { type: 'date', max: '9999-12-31' });

  // Linha de resumo do cartão fechado: nome, categoria e os números principais
  const tituloResumo = h('strong', { class: 'cs-abre-nome' });
  const textoResumo = h('span', { class: 'cs-abre-txt' });
  const resumir = (c) => {
    tituloResumo.textContent = c.nome || 'Produto sem nome';
    const cat = CATEGORIAS.find((x) => x.chave === c.categoria)?.nome || '';
    const per = PERIODOS.find((x) => x.chave === c.periodo)?.nome || c.periodo;
    const partes = [cat];
    if (c.preco) partes.push(`R$ ${c.preco}`);
    if (c.embalagem) partes.push(`${c.embalagem} ${c.unidade}`);
    if (c.por_uso && c.vezes) partes.push(`${c.por_uso} ${c.unidade} × ${c.vezes}/${per}`);
    textoResumo.textContent = partes.filter(Boolean).join(' · ');
  };
  const preencher = (c) => {
    nome.value = c.nome; categoria.value = c.categoria; preco.value = c.preco; embalagem.value = c.embalagem; unidade.value = c.unidade;
    porUso.value = c.por_uso; vezes.value = c.vezes; periodo.value = c.periodo; aberto.value = c.aberto;
    sufixo.textContent = c.unidade;
    resumir(c);
  };
  preencher(p);
  const normalizar = () => preencher(JSON.parse(n.campos(id)));

  const ligar = (el, definir, ev = 'input') => {
    el.addEventListener(ev, () => { definir(el.value); atualizar(); resumir(JSON.parse(n.campos(id))); });
    if (ev === 'input') el.addEventListener('blur', normalizar);
  };
  ligar(nome, (v) => n.definir_nome(id, v));
  categoria.addEventListener('change', () => {
    n.definir_categoria(id, categoria.value);
    nome.placeholder = `Nome do produto (ex.: ${EXEMPLOS[categoria.value] || 'Detergente'})`;
    $(`cs-produto-${id}`).dataset.categoria = categoria.value;
    desenharFiltro(); aplicarFiltro(); atualizar(); resumir(JSON.parse(n.campos(id)));
  });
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

  const corpo = h('div', { class: 'cs-produto-corpo', id: `cs-corpo-${id}` });
  const abre = h('button', { type: 'button', class: 'cs-abre', 'aria-controls': `cs-corpo-${id}`,
    onclick: () => abrirProduto(id, !abertos.has(id)) },
    h('span', { class: 'cs-abre-texto' }, tituloResumo, textoResumo),
    h('span', { class: 'cs-abre-seta', html: ICONE_SETA }));
  const cartao = h('div', { class: 'cs-produto', id: `cs-produto-${id}`, 'data-categoria': p.categoria }, abre, corpo);
  corpo.append(
    h('div', { class: 'cs-linha-nome' }, nome, categoria, del),
    h('div', { class: 'cs-grade' },
      campo('Preço (R$)', preco),
      campo('Embalagem', h('div', { class: 'cs-junto' }, embalagem, unidade)),
      campo('Usa de cada vez', h('div', { class: 'cs-junto' }, porUso, sufixo)),
      campo('Quantas vezes', h('div', { class: 'cs-junto' }, vezes, periodo)),
      campo('Embalagem aberta em', aberto),
      h('div', { class: 'cs-campo cs-campo-bt' }, novo)),
    h('button', { type: 'button', class: 'bt-leve cs-fechar', onclick: () => { abrirProduto(id, false); abre.focus(); } }, 'Pronto'));
  marcarAberto(cartao, abertos.has(id));
  return cartao;
}
function marcarAberto(cartao, sim) {
  cartao.classList.toggle('aberto', sim);
  cartao.querySelector('.cs-abre').setAttribute('aria-expanded', String(sim));
  cartao.querySelector('.cs-produto-corpo').hidden = !sim;
}
function abrirProduto(id, sim) {
  if (sim) abertos.add(id); else abertos.delete(id);
  const c = $(`cs-produto-${id}`);
  if (c) marcarAberto(c, sim);
}
/* Mostra um produto para editar: troca para a aba Produtos, abre o cartão e foca o nome. */
function editarProduto(id) {
  mudarAba('produtos');
  if (filtroCategoria) { const p = JSON.parse(n.produtos()).find((x) => x.id === id); if (p && p.categoria !== filtroCategoria) { filtroCategoria = ''; desenharFiltro(); aplicarFiltro(); } }
  abrirProduto(id, true);
  const c = $(`cs-nome-${id}`);
  if (c) { c.scrollIntoView({ block: 'center' }); c.focus({ preventScroll: true }); }
}

/* ---------- Abas: Contas fixas | Comer fora | Produtos | Quando comprar ----------
   No computador "Produtos" mostra as duas colunas lado a lado (produtos e quando comprar) e a
   aba "Quando comprar" fica escondida (CSS); no celular cada aba mostra uma coluna. */
const GUIAS = [['contas', 'Contas fixas'], ['fora', 'Comer fora'], ['produtos', 'Produtos'], ['resultado', 'Quando comprar']];
const PAINEL = { contas: 'cs-painel-contas', fora: 'cs-painel-fora' };
const largo = window.matchMedia('(min-width: 901px)');
let aba = 'contas'; // primeira visita: a primeira aba, na ordem do Caminho
try { const t = localStorage.getItem(CHAVE_TELA); if (GUIAS.some(([g]) => g === t)) aba = t; } catch (e) { /* sem armazenamento */ }
/* Pelo endereço (#contas, #fora, #produtos) ou pela trilha do Caminho: cada etapa abre a sua aba. */
const DO_HASH = { '#contas': 'contas', '#fora': 'fora', '#produtos': 'produtos' };
const DA_ETAPA = { contas: 'contas', fora: 'fora', recompras: 'produtos' };
try {
  const passo = JSON.parse(localStorage.getItem('pp-caminho-passo') || '{}');
  if (DO_HASH[location.hash]) aba = DO_HASH[location.hash];
  else if (passo.ativo && DA_ETAPA[passo.estacao] && !(passo.estacao === 'recompras' && aba === 'resultado')) aba = DA_ETAPA[passo.estacao];
  // O endereço só serve para chegar: depois a aba escolhida é que vale.
  if (DO_HASH[location.hash]) history.replaceState(null, '', location.pathname + location.search);
} catch (e) { /* nada */ }
const visiveis = () => GUIAS.filter(([g]) => !(largo.matches && g === 'resultado'));
/* A aba marcada: no computador "Quando comprar" está dentro de "Produtos". */
const marcada = () => (largo.matches && aba === 'resultado' ? 'produtos' : aba);
function guias() {
  const barra = h('div', { class: 'cs-guias', id: 'cs-guias', role: 'tablist', 'aria-label': 'Consumo de produtos' },
    GUIAS.map(([id, rotulo]) => h('button', { type: 'button', role: 'tab', class: 'cs-guia', id: `cs-guia-${id}`, 'aria-controls': PAINEL[id] || `cs-painel-${id}`,
      onclick: () => mudarAba(id, true) }, rotulo, h('span', { class: 'cs-guia-n', id: `cs-guia-n-${id}` }))));
  barra.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const vs = visiveis();
    const k = vs.findIndex(([g]) => g === marcada());
    const outra = vs[(k + (e.key === 'ArrowRight' ? 1 : -1) + vs.length) % vs.length][0];
    mudarAba(outra); $(`cs-guia-${outra}`).focus();
  });
  return barra;
}
function mudarAba(id, rolar) {
  aba = GUIAS.some(([g]) => g === id) ? id : 'resultado';
  try { localStorage.setItem(CHAVE_TELA, aba); } catch (e) { /* sem armazenamento */ }
  const m = marcada();
  for (const [g] of GUIAS) {
    const b = $(`cs-guia-${g}`);
    if (!b) continue;
    b.setAttribute('aria-selected', String(g === m));
    b.tabIndex = g === m ? 0 : -1;
  }
  raiz.dataset.aba = aba;
  // no celular as abas rolam de lado: mostra a escolhida
  const faixa = $('cs-guias'); const bt = $(`cs-guia-${m}`);
  if (faixa && bt && faixa.scrollWidth > faixa.clientWidth) faixa.scrollLeft = bt.offsetLeft - (faixa.clientWidth - bt.offsetWidth) / 2;
  const col = raiz.querySelector('.cs-colunas');
  if (col) col.dataset.aba = PAINEL[aba] ? 'produtos' : aba;
  if (rolar) {
    const topo = $('cs-guias');
    if (topo && topo.getBoundingClientRect().top < 0) topo.scrollIntoView({ block: 'start' });
  }
}
largo.addEventListener('change', () => mudarAba(aba));
// O Painel pode pedir uma aba (ex.: o cartão do Comer fora) quando esta página já está aberta.
window.addEventListener('storage', (e) => { if (e.key === CHAVE_TELA && e.newValue && e.newValue !== aba && raiz.querySelector('.cs-colunas')) mudarAba(e.newValue); });
window.addEventListener('hashchange', () => { if (DO_HASH[location.hash]) { mudarAba(DO_HASH[location.hash]); history.replaceState(null, '', location.pathname + location.search); } });

/* Lista comum: produtos que quase toda casa recompra, com embalagem e uso típicos e sem preço.
   [nome, categoria, embalagem, unidade, usa de cada vez, vezes, período] */
const COMUNS = [
  ['Shampoo', 'pessoal', '350', 'ml', '10', '4', 'semana'],
  ['Sabonete', 'pessoal', '90', 'g', '4', '1', 'dia'],
  ['Pasta de dente', 'pessoal', '90', 'g', '1', '2', 'dia'],
  ['Desodorante', 'pessoal', '150', 'ml', '2', '1', 'dia'],
  ['Papel higiênico', 'casa', '12', 'un', '1', '2', 'semana'],
  ['Detergente', 'limpeza', '500', 'ml', '10', '2', 'dia'],
  ['Sabão de roupa', 'lavanderia', '3000', 'ml', '100', '2', 'semana'],
];
function listaComum() {
  const tem = new Set(JSON.parse(n.produtos()).map((p) => (p.nome || '').trim().toLowerCase()));
  let novos = 0;
  for (const [nome, cat, emb, un, uso, vezes, per] of COMUNS) {
    if (tem.has(nome.toLowerCase())) continue;
    const id = n.adicionar(hoje());
    if (!id) break;
    n.definir_nome(id, nome); n.definir_categoria(id, cat); n.definir_embalagem(id, emb); n.definir_unidade(id, un);
    n.definir_por_uso(id, uso); n.definir_vezes(id, vezes); n.definir_periodo(id, per);
    novos++;
  }
  desenharLista();
  atualizar();
  const aviso = $('cs-recado-comuns');
  if (aviso) {
    aviso.textContent = novos
      ? `${novos} produtos comuns adicionados, sem preço e com uso típico. Preencha o preço, confira embalagem e uso no rótulo, e remova o que não usa.`
      : 'Os produtos comuns já estão na lista.';
    aviso.hidden = false;
    clearTimeout(listaComum.espera);
    listaComum.espera = setTimeout(() => { aviso.hidden = true; }, 9000);
  }
}

/* Lista vazia: como adicionar e como preencher cada campo. */
function comoAdicionar() {
  return h('div', { class: 'cs-como' },
    h('p', null, h('strong', null, 'Nenhum produto ainda.'), ' Use “+ Adicionar produto” para cada coisa que acaba e precisa ser comprada de novo (menos comida): shampoo, detergente, sabão de roupa, ração, papel A4… Ou use “Começar por uma lista comum” para pôr os mais comuns, já com embalagem e uso típicos, e só preencher o preço.'),
    h('ol', null,
      h('li', null, h('b', null, 'Nome e categoria: '), 'o produto e onde ele entra (cuidados pessoais, limpeza, pet…).'),
      h('li', null, h('b', null, 'Preço: '), 'quanto paga por uma embalagem.'),
      h('li', null, h('b', null, 'Embalagem: '), 'o tamanho, com a unidade do rótulo (ex.: 400 ml, 1 kg, 30 unidades).'),
      h('li', null, h('b', null, 'Usa de cada vez: '), 'quanto sai em um uso, na mesma unidade (ex.: 10 ml de shampoo, 1 comprimido).'),
      h('li', null, h('b', null, 'Quantas vezes: '), 'por dia, semana, mês ou ano (ex.: 4 por semana). Para o que se troca de tempos em tempos (refil, pilha), use 1 por vez e as vezes por ano.'),
      h('li', null, h('b', null, 'Embalagem aberta em: '), 'o dia em que começou a usar a embalagem atual. É daí que sai a data de comprar a próxima.')),
    h('p', null, 'Se não souber um número, comece por uma estimativa e ajuste depois: o resultado aparece assim que preço, embalagem, uso e vezes estiverem preenchidos.'));
}

function desenharLista() {
  const lista = $('cs-lista');
  const produtos = JSON.parse(n.produtos());
  desenharFiltro(produtos);
  if (!produtos.length) {
    lista.replaceChildren(comoAdicionar());
    return;
  }
  lista.replaceChildren(...produtos.map(cartaoProduto), h('p', { class: 'cs-vazio', id: 'cs-sem-filtro', hidden: true }));
  aplicarFiltro();
}

/* ---------- Filtro por categoria (vale para a lista e para o resultado) ---------- */
function desenharFiltro(produtos = JSON.parse(n.produtos())) {
  const conta = new Map();
  for (const p of produtos) conta.set(p.categoria, (conta.get(p.categoria) || 0) + 1);
  if (filtroCategoria && !conta.has(filtroCategoria)) filtroCategoria = '';
  const chip = (chave, nome, total) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(filtroCategoria === chave),
    onclick: () => { filtroCategoria = chave; desenharFiltro(); aplicarFiltro(); } }, `${nome} · ${total}`);
  const alvo = $('cs-filtro');
  alvo.hidden = conta.size < 2 && !filtroCategoria;
  alvo.replaceChildren(chip('', 'Todas', produtos.length),
    ...CATEGORIAS.filter((c) => conta.has(c.chave)).map((c) => chip(c.chave, c.nome, conta.get(c.chave))));
}
function aplicarFiltro() {
  const passa = (cat) => !filtroCategoria || cat === filtroCategoria;
  let visiveis = 0;
  document.querySelectorAll('#cs-lista .cs-produto').forEach((c) => { c.hidden = !passa(c.dataset.categoria); if (!c.hidden) visiveis++; });
  document.querySelectorAll('#cs-resultado .cs-item').forEach((c) => { c.hidden = !passa(c.dataset.categoria); });
  document.querySelectorAll('#cs-categorias .cs-cat').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.categoria === filtroCategoria)));
  const vazio = $('cs-sem-filtro');
  if (vazio) {
    const nome = CATEGORIAS.find((c) => c.chave === filtroCategoria)?.nome || '';
    vazio.hidden = visiveis > 0;
    vazio.textContent = `Nenhum produto em ${nome}.`;
  }
  const info = $('cs-filtro-info');
  if (info) {
    const nome = CATEGORIAS.find((c) => c.chave === filtroCategoria)?.nome;
    info.hidden = !nome;
    info.textContent = nome ? `Mostrando só ${nome}. O resumo acima soma todas as categorias.` : '';
  }
}

/* ---------- Resultado ---------- */
function atualizar() {
  guardar();
  const r = JSON.parse(n.resultado(hoje()));
  $('cs-resumo').replaceChildren(...r.resumo.map((b) => h('div', null,
    h('span', { class: 'cs-rotulo' }, b.rotulo),
    h('span', { class: 'cs-valor' }, b.valor),
    b.detalhe && h('span', { class: 'cs-detalhe' }, b.detalhe))));

  // gasto de cada categoria; tocar filtra a lista e o resultado
  const cats = $('cs-categorias');
  cats.hidden = r.por_categoria.length < 2;
  cats.replaceChildren(h('h3', null, 'Gasto por categoria'),
    ...r.por_categoria.map((c) => h('button', { type: 'button', class: 'cs-cat', 'data-categoria': c.chave, 'aria-pressed': String(filtroCategoria === c.chave),
      title: `Mostrar só ${c.nome}`,
      onclick: () => { filtroCategoria = filtroCategoria === c.chave ? '' : c.chave; desenharFiltro(); aplicarFiltro(); } },
      h('span', { class: 'cs-cat-nome' }, c.nome, h('small', null, ` · ${c.produtos === 1 ? '1 produto' : c.produtos + ' produtos'}`)),
      h('span', { class: 'cs-cat-valor' }, `${c.mensal}/mês`, h('small', null, ` · ${c.parte_txt}`)),
      h('span', { class: 'cs-trilho fino', 'aria-hidden': 'true' }, h('i', { style: `width:${(c.parte * 100).toFixed(2)}%` })))));

  const urgentes = r.itens.filter((i) => i.estado === 'comprar' || i.estado === 'acabou').length;
  $('cs-guia-n-resultado').textContent = urgentes ? String(urgentes) : '';
  $('cs-guia-n-resultado').title = urgentes ? `${urgentes} para comprar` : '';
  $('cs-guia-n-produtos').textContent = String(n.total_produtos() || '');

  const out = $('cs-resultado');
  const itens = r.itens.map((i) => h('article', { class: 'cs-item', 'data-estado': i.estado, 'data-categoria': i.categoria },
    h('div', { class: 'cs-item-topo' },
      h('h3', null, i.nome, h('small', { class: 'cs-item-cat' }, i.categoria_nome)),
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
    h('p', { class: 'cs-rendimento' }, i.rendimento),
    h('div', { class: 'cs-item-acoes' },
      (i.estado === 'comprar' || i.estado === 'acabou') && h('button', { type: 'button', class: 'bt-leve', title: 'A embalagem nova começa a contar hoje',
        onclick: () => { n.comprei_novo(i.id, hoje()); desenharLista(); atualizar(); } }, 'Comprei um novo'),
      h('button', { type: 'button', class: 'bt-leve', 'aria-label': `Editar ${i.nome}`, onclick: () => editarProduto(i.id) }, 'Editar'))));

  const faltando = r.incompletos.length && h('div', { class: 'cs-incompletos' },
    h('h3', null, 'Faltam dados'),
    r.incompletos.map((i) => h('p', null,
      h('button', { type: 'button', class: 'cs-ir', onclick: () => editarProduto(i.id) }, i.nome),
      ' ', i.falta)));

  if (r.vazio && !faltando) {
    out.replaceChildren(h('p', { class: 'cs-vazio' }, n.total_produtos() ? 'Complete embalagem, quantidade por uso e frequência dos produtos para ver quando comprar e quanto gasta.' : 'Nada por aqui ainda. Cadastre os seus produtos na aba Produtos (no computador, na coluna ao lado) e aqui aparece quando comprar cada um e quanto você gasta por mês.'));
    return;
  }
  out.replaceChildren(...itens, faltando || '');
  aplicarFiltro();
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
  try { n = salvo ? Necessaire.carregar(salvo) : new Necessaire(); } catch (e) { n = new Necessaire(); }
  UNIDADES = JSON.parse(n.unidades());
  PERIODOS = JSON.parse(n.periodos());
  CATEGORIAS = JSON.parse(n.categorias());

  const antecedencia = h('input', { type: 'number', id: 'cs-antecedencia', min: '0', max: '365', step: '1', inputmode: 'numeric' });
  antecedencia.value = n.antecedencia();
  antecedencia.addEventListener('input', () => { n.definir_antecedencia(antecedencia.value); atualizar(); });
  antecedencia.addEventListener('blur', () => { antecedencia.value = n.antecedencia(); });

  const recarregar = () => { antecedencia.value = n.antecedencia(); desenharLista(); atualizar(); };
  const escolher = h('input', { type: 'file', accept: '.json,.csv,.txt,application/json,text/csv', hidden: true });
  escolher.addEventListener('change', () => { if (escolher.files[0]) importar(escolher.files[0], recarregar); escolher.value = ''; });

  const contas = h('section', { class: 'cs-painel cs-painel-contas', id: 'cs-painel-contas', role: 'tabpanel', 'aria-labelledby': 'cs-guia-contas' },
    h('p', { class: 'cs-vazio' }, 'Carregando as contas…'));
  const fora = h('section', { class: 'cs-painel-fora', id: 'cs-painel-fora', role: 'tabpanel', 'aria-labelledby': 'cs-guia-fora' },
    h('p', { class: 'cs-vazio' }, 'Carregando o Comer fora…'));
  raiz.replaceChildren(guias(), contas, fora, h('div', { class: 'cs-colunas' },
    h('section', { class: 'cs-painel cs-painel-produtos', id: 'cs-painel-produtos', role: 'tabpanel', 'aria-labelledby': 'cs-guia-produtos' },
      h('h2', null, 'Seus produtos'),
      h('div', { class: 'cs-antecedencia' },
        h('label', { for: 'cs-antecedencia' }, 'Avisar para comprar quantos dias antes de acabar'),
        h('div', { class: 'cs-junto' }, antecedencia, h('span', { class: 'cs-sufixo' }, 'dias'))),
      h('div', { class: 'chips cs-filtro', id: 'cs-filtro', role: 'group', 'aria-label': 'Filtrar por categoria' }),
      h('div', { id: 'cs-lista', class: 'cs-lista' }),
      h('div', { class: 'cs-acoes' },
        h('button', { type: 'button', class: 'btn', onclick: () => {
          const id = n.adicionar(hoje());
          if (filtroCategoria) n.definir_categoria(id, filtroCategoria); // entra na categoria que está à vista
          abertos.add(id); desenharLista(); atualizar(); editarProduto(id);
        } }, '+ Adicionar produto'),
        h('button', { type: 'button', class: 'bt-leve', id: 'cs-comuns', onclick: listaComum }, 'Começar por uma lista comum'),
        h('button', { type: 'button', class: 'bt-leve bt-perigo', onclick: () => {
          if (n.total_produtos() && !confirm('Apagar todos os produtos da lista?')) return;
          n.limpar(); desenharLista(); atualizar();
        } }, 'Limpar lista')),
      h('p', { class: 'cs-recado-comuns', id: 'cs-recado-comuns', role: 'status', hidden: true }),
      h('div', { class: 'cs-arquivo' },
        h('span', { class: 'cs-rotulo' }, 'Arquivo'),
        h('div', { class: 'cs-acoes' },
          h('button', { type: 'button', class: 'bt-leve', onclick: () => { baixar(n.exportar(), `consumo-polypus-${hoje()}.json`, 'application/json'); avisoArquivo(''); } }, 'Exportar lista (.json)'),
          h('button', { type: 'button', class: 'bt-leve', onclick: () => { baixar(n.exportar_csv(), `consumo-polypus-${hoje()}.csv`, 'text/csv;charset=utf-8'); avisoArquivo(''); } }, 'Exportar planilha (.csv)'),
          h('button', { type: 'button', class: 'bt-leve', onclick: () => escolher.click() }, 'Importar…'),
          escolher),
        h('p', { class: 'cs-arquivo-msg', id: 'cs-arquivo-msg', role: 'status', hidden: true }),
        h('p', { class: 'cs-arquivo-dica' }, 'O .json guarda a lista exatamente como está. A planilha abre no Excel ou no Google Planilhas com as colunas Produto, Preço, Embalagem, Unidade, Por uso, Vezes, Período, Aberto em e Categoria; dá para editar lá e importar de volta.'))),
    h('section', { class: 'cs-painel cs-painel-resultado', id: 'cs-painel-resultado', role: 'tabpanel', 'aria-labelledby': 'cs-guia-resultado' },
      h('h2', null, 'Quando comprar e quanto gasta'),
      h('div', { class: 'cs-resumo', id: 'cs-resumo' }),
      h('div', { class: 'cs-categorias', id: 'cs-categorias', hidden: true }),
      h('p', { class: 'cs-filtro-info', id: 'cs-filtro-info', role: 'status', hidden: true }),
      h('div', { id: 'cs-resultado', class: 'cs-resultado' }),
      h('p', { class: 'cs-nota' }, 'A duração é o tamanho da embalagem dividido pelo quanto você usa por dia (quantidade de cada vez × vezes ÷ dias do período: dia, semana, mês ou ano). A data em que acaba conta a partir do dia em que a embalagem foi aberta; a data de compra é essa menos a antecedência escolhida. O gasto mensal considera o mês médio de 30,4 dias, então 12 meses somam exatamente um ano. Use “Comprei um novo” ao abrir uma embalagem nova. Para coisas que se trocam de tempos em tempos (refil de filtro, pilhas, escova de dente), use 1 unidade por vez e as vezes por ano.'))));

  mudarAba(aba);
  desenharLista();
  atualizar();
  montarContas(contas, (total) => { const c = $('cs-guia-n-contas'); if (c) c.textContent = total ? String(total) : ''; });
  montarFora(fora, (total) => { const c = $('cs-guia-n-fora'); if (c) c.textContent = total ? String(total) : ''; });
}

iniciar();
