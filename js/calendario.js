/* Polypus · Calendário de compras e pagamentos — tela da ferramenta.
   Os dias de pagamento, os feriados, o 5º dia útil, as datas de compra de cada produto (o mesmo
   cálculo do Consumo de produtos), os períodos entre pagamentos e o arquivo .ics vêm prontos do
   núcleo em Rust (rust/calendario, compilado para wasm/). Este arquivo só desenha a tela, informa
   a data de hoje e guarda os dias de pagamento no localStorage. */
import init, { Calendario } from '../wasm/calendario.js';

const CHAVE = 'pp-calendario-v1';
const CHAVE_TELA = 'pp-calendario-tela';   // aba escolhida no celular
const CHAVE_CONSUMO = 'pp-cosmeticos-v1';  // a lista do Consumo de produtos (só leitura)
const raiz = document.getElementById('cl-app');
let c;

/* ---------- Ajudantes ---------- */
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
const SVG = (corpo) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${corpo}</svg>`;
const ICONE_X = SVG('<path d="M6 6l12 12M18 6L6 18"/>');
const ICONE_ESQ = SVG('<path d="M15 6l-6 6 6 6"/>');
const ICONE_DIR = SVG('<path d="M9 6l6 6-6 6"/>');

function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function lerConsumo() {
  try { return localStorage.getItem(CHAVE_CONSUMO) || ''; } catch (e) { return ''; }
}
function guardar() {
  try { localStorage.setItem(CHAVE, c.exportar()); } catch (e) { /* modo privado: segue só na memória */ }
}

/* ---------- Estado da tela ---------- */
const [ANO0, MES0] = hoje().split('-').map(Number);
const vista = { ano: ANO0, mes: MES0, dia: hoje() };
let aba = 'pagamentos'; // primeira visita: começa cadastrando os dias de pagamento
try { const a = localStorage.getItem(CHAVE_TELA); if (['calendario', 'periodos', 'pagamentos'].includes(a)) aba = a; } catch (e) { /* ok */ }
// As tabelas embaixo do calendário: na tela inteira (uma embaixo da outra) ou lado a lado.
const CHAVE_TABELAS = 'pp-calendario-tabelas';
let tabelas = 'lado';
try { if (localStorage.getItem(CHAVE_TABELAS) === 'inteira') tabelas = 'inteira'; } catch (e) { /* ok */ }
function mudarTabelas(modo) {
  tabelas = modo === 'inteira' ? 'inteira' : 'lado';
  try { localStorage.setItem(CHAVE_TABELAS, tabelas); } catch (e) { /* ok */ }
  raiz.querySelector('.cl-colunas').dataset.tabelas = tabelas;
  raiz.querySelectorAll('[data-tabelas-bt]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tabelasBt === tabelas)));
}
let mesAtual = null;   // o último JSON do mês desenhado

/* ---------- Calendário do mês ---------- */
const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function desenharMes() {
  const m = JSON.parse(c.mes(vista.ano, vista.mes, hoje(), lerConsumo()));
  mesAtual = m;
  $('cl-titulo').textContent = m.titulo;
  $('cl-voltar-hoje').hidden = vista.ano === ANO0 && vista.mes === MES0;
  // Aviso só quando o Consumo ainda não tem produtos (as compras vêm de lá).
  let temProdutos = false;
  try { temProdutos = (JSON.parse(lerConsumo() || '{}').produtos || []).length > 0; } catch (e) { /* nada */ }
  $('cl-aviso-exemplo').hidden = temProdutos;

  const diasDoMes = m.semanas.flat().filter((d) => !d.fora).map((d) => d.iso);
  if (!diasDoMes.includes(vista.dia)) vista.dia = diasDoMes.includes(hoje()) ? hoje() : null;

  const grade = $('cl-grade');
  grade.replaceChildren(
    ...SEMANA.map((s) => h('span', { class: 'cl-semana', 'aria-hidden': 'true' }, s)),
    ...m.semanas.flat().map((d) => celula(d)));

  const t = m.totais;
  $('cl-totais').replaceChildren(
    total('Recebe no mês', t.n_pagamentos ? t.recebe : '—', t.n_pagamentos ? (t.n_pagamentos === 1 ? '1 pagamento' : `${t.n_pagamentos} pagamentos`) : 'nenhum dia de pagamento', 'pagamento'),
    total('Compras previstas', t.compras, t.n_compras === 1 ? '1 compra' : `${t.n_compras} compras`, 'compra'),
    t.saldo && total('Sobra no mês', t.saldo, 'recebe menos compras', t.saldo_negativo ? 'negativo' : 'sobra'));
  desenharDia();
}
function total(rotulo, valor, detalhe, tipo) {
  return h('div', { class: 'cl-total', 'data-tipo': tipo }, h('span', { class: 'cl-rotulo' }, rotulo), h('span', { class: 'cl-total-valor' }, valor), h('span', { class: 'cl-total-detalhe' }, detalhe));
}
function celula(d) {
  const partes = [];
  if (d.pagamentos.length) partes.push(`${d.pagamentos.length === 1 ? 'pagamento' : d.pagamentos.length + ' pagamentos'}: ${d.pagamentos.join(', ')}`);
  if (d.compras.length) partes.push(`${d.compras.length === 1 ? 'comprar' : d.compras.length + ' compras'}: ${d.compras.map((x) => x.nome).join(', ')}`);
  if (d.feriado) partes.push(d.feriado);
  const [a, mm, dd] = d.iso.split('-');
  const rotulo = `${Number(dd)}/${Number(mm)}/${a}${d.hoje ? ', hoje' : ''}${partes.length ? '. ' + partes.join('. ') : ''}`;
  const marcas = [
    ...d.pagamentos.map((n) => h('span', { class: 'cl-marca', 'data-tipo': 'pagamento' }, n)),
    ...d.compras.map((x) => h('span', { class: 'cl-marca', 'data-tipo': x.atrasada ? 'atrasada' : 'compra' }, x.nome)),
  ];
  const visiveis = 2;
  return h('button', {
    type: 'button', class: 'cl-dia', 'data-iso': d.iso, 'aria-label': rotulo, 'aria-pressed': String(d.iso === vista.dia),
    'data-fora': d.fora ? 'true' : null, 'data-hoje': d.hoje ? 'true' : null, 'data-passado': d.passado ? 'true' : null,
    'data-fds': d.fds ? 'true' : null, 'data-feriado': d.feriado ? (d.nacional ? 'nacional' : 'facultativo') : null,
    title: d.feriado || null,
    onclick: () => {
      if (d.fora) { const [ano, mes] = d.iso.split('-').map(Number); vista.ano = ano; vista.mes = mes; vista.dia = d.iso; desenharMes(); focarDia(d.iso); return; }
      vista.dia = d.iso; desenharMes(); focarDia(d.iso);
    },
  },
  h('span', { class: 'cl-num' }, d.dia),
  h('span', { class: 'cl-marcas' }, marcas.slice(0, visiveis), marcas.length > visiveis && h('span', { class: 'cl-mais' }, `+${marcas.length - visiveis}`)),
  // no celular as marcas viram pontinhos
  h('span', { class: 'cl-pontos', 'aria-hidden': 'true' },
    d.pagamentos.length > 0 && h('i', { 'data-tipo': 'pagamento' }),
    d.compras.some((x) => !x.atrasada) && h('i', { 'data-tipo': 'compra' }),
    d.compras.some((x) => x.atrasada) && h('i', { 'data-tipo': 'atrasada' })));
}
function focarDia(iso) {
  const b = document.querySelector(`.cl-dia[data-iso="${iso}"]`);
  if (b) b.focus({ preventScroll: true });
}
function mudarMes(delta) {
  const [ano, mes] = delta < 0 ? mesAtual.anterior : mesAtual.proximo;
  vista.ano = ano; vista.mes = mes; vista.dia = null;
  desenharMes();
}

/* Eventos do dia escolhido, ou do mês inteiro se nenhum dia estiver escolhido */
function desenharDia() {
  const todos = mesAtual.eventos;
  const doDia = vista.dia ? todos.filter((e) => e.data === vista.dia) : todos;
  const dia = vista.dia && mesAtual.semanas.flat().find((d) => d.iso === vista.dia);
  const [a, mm, dd] = (vista.dia || '').split('-');
  const nomeDia = vista.dia ? new Date(Number(a), Number(mm) - 1, Number(dd)).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }) : '';
  $('cl-dia-titulo').textContent = vista.dia ? `${nomeDia.charAt(0).toUpperCase()}${nomeDia.slice(1)}${dia && dia.hoje ? ' · hoje' : ''}` : `Tudo em ${mesAtual.titulo.toLowerCase()}`;
  $('cl-dia-todos').hidden = !vista.dia;
  const lista = $('cl-eventos');
  const itens = doDia.map(itemEvento);
  if (dia && dia.feriado) itens.unshift(h('li', { class: 'cl-evento', 'data-tipo': 'feriado' }, h('div', null, h('strong', null, dia.feriado), h('small', null, dia.nacional ? 'Feriado nacional: não conta como dia útil' : 'Ponto facultativo: conta como dia útil'))));
  if (!itens.length) itens.push(h('li', { class: 'cl-vazio' }, vista.dia ? 'Nada marcado neste dia.' : 'Nada marcado neste mês.'));
  lista.replaceChildren(...itens);
}
function itemEvento(e) {
  return h('li', { class: 'cl-evento', 'data-tipo': e.atrasada ? 'atrasada' : e.tipo },
    h('span', { class: 'cl-evento-data' }, e.data_txt),
    h('div', null, h('strong', null, e.titulo), h('small', null, e.detalhe)),
    e.valor && h('span', { class: 'cl-evento-valor' }, e.valor));
}

/* ---------- Períodos entre pagamentos ---------- */
function desenharPeriodos() {
  const ps = JSON.parse(c.periodos(hoje(), lerConsumo(), 4));
  const alvo = $('cl-periodos');
  if (!ps.length) {
    alvo.replaceChildren(h('p', { class: 'cl-vazio' }, 'Cadastre um dia de pagamento para ver quanto das compras cai em cada período.'),
      h('button', { type: 'button', class: 'bt-leve', onclick: () => { mudarAba('pagamentos', true); novoPagamento(); } }, '+ Adicionar dia de pagamento'));
    return;
  }
  alvo.replaceChildren(...ps.map((p) => h('article', { class: 'cl-periodo', 'data-atual': p.atual ? 'true' : null },
    h('div', { class: 'cl-periodo-topo' },
      h('div', null, h('h3', null, p.titulo), h('small', null, p.datas)),
      p.atual && h('span', { class: 'cl-selo' }, 'Agora')),
    h('dl', { class: 'cl-periodo-nums' },
      p.recebe && h('div', null, h('dt', null, 'Recebe'), h('dd', null, p.recebe)),
      h('div', null, h('dt', null, p.compras.length === 1 ? '1 compra' : `${p.compras.length} compras`), h('dd', null, p.total)),
      p.sobra && h('div', { 'data-negativo': p.sobra_negativa ? 'true' : null }, h('dt', null, 'Sobra'), h('dd', null, p.sobra))),
    p.compras.length
      ? h('ul', { class: 'cl-periodo-lista' }, p.compras.map((x) => h('li', { 'data-atrasada': x.atrasada ? 'true' : null },
        h('span', null, x.data_txt), h('span', null, x.nome, x.atrasada && h('em', null, ' · atrasada')), h('span', null, x.preco))))
      : h('p', { class: 'cl-vazio' }, 'Nenhuma compra prevista neste período.'))));
}

/* ---------- Dias de pagamento ---------- */
/* Novo dia de pagamento: primeiro um rascunho (só na tela); entra na lista ao confirmar. */
let rascunho = null;
function novoPagamento() {
  if (!rascunho) rascunho = { nome: '', tipo: 'util', dia: '5', ajuste: 'antecipar', sabado: true, valor: '' };
  desenharRascunho();
  const n = $('cl-novo-nome');
  if (n) { n.focus(); n.scrollIntoView({ block: 'center' }); }
}
function desenharRascunho() {
  const alvo = $('cl-novo');
  $('cl-novo-pagamento').setAttribute('aria-expanded', String(!!rascunho));
  if (!rascunho) { alvo.replaceChildren(); alvo.hidden = true; return; }
  const r = rascunho;
  const nome = h('input', { type: 'text', id: 'cl-novo-nome', class: 'cl-nome', placeholder: 'Nome (ex.: Salário)', 'aria-label': 'Nome do pagamento', autocomplete: 'off', maxlength: '60' });
  nome.value = r.nome;
  nome.addEventListener('input', () => { r.nome = nome.value; });
  const tipo = h('select', { id: 'cl-novo-tipo', 'aria-label': 'Como é o dia' },
    h('option', { value: 'fixo' }, 'Dia fixo do mês'),
    h('option', { value: 'util' }, 'Nº dia útil do mês'),
    h('option', { value: 'ultimo' }, 'Último dia útil do mês'));
  tipo.value = r.tipo;
  tipo.addEventListener('change', () => { r.tipo = tipo.value; desenharRascunho(); $('cl-novo-tipo')?.focus(); });
  const max = r.tipo === 'util' ? c.limite_dia_util() : 31;
  const dia = h('input', { type: 'number', id: 'cl-novo-dia', inputmode: 'numeric', min: '1', max: String(max), step: '1' });
  dia.value = r.dia;
  dia.addEventListener('input', () => { r.dia = dia.value; });
  const ajuste = h('select', { 'aria-label': 'Se cair em fim de semana ou feriado' },
    h('option', { value: 'antecipar' }, 'Antecipa para o dia útil anterior'),
    h('option', { value: 'adiar' }, 'Adia para o próximo dia útil'),
    h('option', { value: 'manter' }, 'Fica no mesmo dia'));
  ajuste.value = r.ajuste;
  ajuste.addEventListener('change', () => { r.ajuste = ajuste.value; });
  const sabado = h('input', { type: 'checkbox' });
  sabado.checked = r.sabado;
  sabado.addEventListener('change', () => { r.sabado = sabado.checked; });
  const valor = h('input', { type: 'text', id: 'cl-novo-valor', inputmode: 'decimal', placeholder: 'opcional', autocomplete: 'off', 'aria-label': 'Valor recebido em reais' });
  valor.value = r.valor;
  valor.addEventListener('input', () => { r.valor = valor.value; });
  const erro = h('p', { class: 'cl-novo-erro', id: 'cl-novo-erro', role: 'alert', hidden: true });
  const campo = (rotulo, controle, extra) => h('label', { class: `cl-campo ${extra || ''}` }, h('span', { class: 'cl-rotulo' }, rotulo), controle);
  const form = h('form', { class: 'cl-pagamento cl-rascunho', 'aria-labelledby': 'cl-novo-titulo', novalidate: true },
    h('p', { class: 'cl-rascunho-titulo', id: 'cl-novo-titulo' }, 'Novo dia de pagamento'),
    h('div', { class: 'cl-pagamento-grade' },
      campo('Nome', nome),
      campo('Quando', tipo),
      r.tipo !== 'ultimo' && campo(r.tipo === 'util' ? 'Qual dia útil' : 'Dia do mês', dia),
      r.tipo === 'fixo' && campo('Em fim de semana ou feriado', ajuste),
      r.tipo === 'util' && h('label', { class: 'cl-check' }, sabado, ' Contar o sábado como dia útil (regra da CLT para o salário)'),
      campo('Valor (R$)', valor)),
    erro,
    h('div', { class: 'cl-rascunho-acoes' },
      h('button', { type: 'submit', class: 'btn', id: 'cl-confirmar-pagamento' }, 'Confirmar dia de pagamento'),
      h('button', { type: 'button', class: 'bt-leve', onclick: () => { rascunho = null; desenharRascunho(); $('cl-novo-pagamento').focus(); } }, 'Cancelar')));
  form.addEventListener('submit', (e) => { e.preventDefault(); confirmarPagamento(); });
  alvo.replaceChildren(form);
  alvo.hidden = false;
}
function confirmarPagamento() {
  const r = rascunho;
  const erro = $('cl-novo-erro');
  const max = r.tipo === 'util' ? c.limite_dia_util() : 31;
  const n = Number(r.dia);
  if (r.tipo !== 'ultimo' && !(Number.isInteger(n) && n >= 1 && n <= max)) {
    erro.textContent = r.tipo === 'util' ? `Informe qual dia útil, de 1 a ${max}.` : 'Informe o dia do mês, de 1 a 31.';
    erro.hidden = false; $('cl-novo-dia')?.focus(); return;
  }
  const id = c.adicionar();
  if (!id) { erro.textContent = 'A lista de pagamentos já está cheia.'; erro.hidden = false; return; }
  c.definir_nome(id, r.nome.trim());
  c.definir_tipo(id, r.tipo);
  if (r.tipo !== 'ultimo') c.definir_dia(id, String(n));
  c.definir_ajuste(id, r.ajuste);
  c.definir_sabado(id, r.sabado);
  c.definir_valor(id, r.valor);
  rascunho = null;
  guardar(); desenharRascunho(); atualizarTudo();
  const cartao = $(`cl-pagamento-${id}`);
  if (cartao) { cartao.classList.add('cl-novo-ok'); cartao.scrollIntoView({ block: 'nearest' }); }
  $('cl-novo-pagamento').focus({ preventScroll: true });
}

function cartaoPagamento(p) {
  const id = p.id;
  const nome = h('input', { type: 'text', id: `cl-nome-${id}`, class: 'cl-nome', placeholder: 'Nome (ex.: Salário)', 'aria-label': 'Nome do pagamento', autocomplete: 'off', maxlength: '60' });
  nome.value = p.nome;
  const tipo = h('select', { 'aria-label': 'Como é o dia' },
    h('option', { value: 'fixo' }, 'Dia fixo do mês'),
    h('option', { value: 'util' }, 'Nº dia útil do mês'),
    h('option', { value: 'ultimo' }, 'Último dia útil do mês'));
  tipo.value = p.tipo;
  const dia = h('input', { type: 'number', inputmode: 'numeric', min: '1', max: p.tipo === 'util' ? String(c.limite_dia_util()) : '31', step: '1' });
  dia.value = p.dia;
  const ajuste = h('select', { 'aria-label': 'Se cair em fim de semana ou feriado' },
    h('option', { value: 'antecipar' }, 'Antecipa para o dia útil anterior'),
    h('option', { value: 'adiar' }, 'Adia para o próximo dia útil'),
    h('option', { value: 'manter' }, 'Fica no mesmo dia'));
  ajuste.value = p.ajuste;
  const sabado = h('input', { type: 'checkbox' });
  sabado.checked = p.sabado;
  const valor = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'opcional', autocomplete: 'off', 'aria-label': 'Valor recebido em reais' });
  valor.value = p.valor;

  const mudou = () => { guardar(); atualizarTudo(id); };
  nome.addEventListener('input', () => { c.definir_nome(id, nome.value); guardar(); desenharMes(); desenharPeriodos(); });
  tipo.addEventListener('change', () => { c.definir_tipo(id, tipo.value); mudou(); });
  dia.addEventListener('change', () => { c.definir_dia(id, dia.value); mudou(); });
  ajuste.addEventListener('change', () => { c.definir_ajuste(id, ajuste.value); mudou(); });
  sabado.addEventListener('change', () => { c.definir_sabado(id, sabado.checked); mudou(); });
  valor.addEventListener('change', () => { c.definir_valor(id, valor.value); mudou(); });

  const campo = (rotulo, controle, extra) => h('label', { class: `cl-campo ${extra || ''}` }, h('span', { class: 'cl-rotulo' }, rotulo), controle);
  return h('article', { class: 'cl-pagamento', id: `cl-pagamento-${id}` },
    h('div', { class: 'cl-pagamento-topo' }, nome,
      h('button', { type: 'button', class: 'cl-del', 'aria-label': `Remover ${p.nome || 'este pagamento'}`, title: 'Remover', html: ICONE_X,
        onclick: () => { c.remover(id); guardar(); atualizarTudo(); } })),
    h('div', { class: 'cl-pagamento-grade' },
      campo('Quando', tipo),
      p.tipo !== 'ultimo' && campo(p.tipo === 'util' ? 'Qual dia útil' : 'Dia do mês', dia),
      p.tipo === 'fixo' && campo('Em fim de semana ou feriado', ajuste, 'cl-campo-largo'),
      p.tipo === 'util' && h('label', { class: 'cl-check cl-campo-largo' }, sabado, ' Contar o sábado como dia útil (regra da CLT para o salário)'),
      campo('Valor (R$)', valor)),
    h('p', { class: 'cl-pagamento-desc' }, p.descricao, p.proximo && h('strong', null, p.proximo)));
}
function desenharPagamentos() {
  const ps = JSON.parse(c.pagamentos(hoje()));
  $('cl-pagamentos').replaceChildren(...(ps.length ? ps.map(cartaoPagamento) : [h('div', { class: 'cl-como' },
    h('p', null, h('strong', null, 'Nenhum dia de pagamento ainda.'), ' Use “+ Adicionar dia de pagamento”, preencha e clique em “Confirmar”. Cadastre um para cada dinheiro que entra: salário, adiantamento, freela, benefício.'),
    h('ol', null,
      h('li', null, h('b', null, 'Quando: '), '“Dia fixo” se cai sempre no mesmo dia (ex.: dia 20); “Nº dia útil” se é contado em dias úteis (o salário CLT costuma ser o 5º dia útil); “Último dia útil” se é no fim do mês.'),
      h('li', null, h('b', null, 'Fim de semana ou feriado: '), 'no dia fixo, diga se o dinheiro entra antes, depois ou no mesmo dia.'),
      h('li', null, h('b', null, 'Valor: '), 'o que cai na conta (líquido). É opcional, mas sem ele o Caminho das finanças não sabe quanto entra.')))]));
  $('cl-guia-n-pagamentos').textContent = ps.length ? String(ps.length) : '';
}
/** Redesenha tudo; com `id`, devolve o foco ao mesmo campo do cartão daquele pagamento. */
function atualizarTudo(id) {
  let foco = null;
  if (id && document.activeElement) {
    const cartao = document.activeElement.closest('.cl-pagamento');
    if (cartao) foco = [...cartao.querySelectorAll('input, select')].indexOf(document.activeElement);
  }
  desenharPagamentos(); desenharMes(); desenharPeriodos();
  if (id && foco != null && foco >= 0) {
    const campos = document.querySelectorAll(`#cl-pagamento-${id} input, #cl-pagamento-${id} select`);
    const alvo = campos[Math.min(foco, campos.length - 1)];
    if (alvo) alvo.focus({ preventScroll: true });
  }
}

/* ---------- Exportar para o calendário do celular (.ics) ---------- */
function baixarIcs() {
  const url = URL.createObjectURL(new Blob([c.ics(hoje(), lerConsumo(), 6)], { type: 'text/calendar;charset=utf-8' }));
  const a = h('a', { href: url, download: `polypus-calendario-${hoje()}.ics` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- Abas do celular ---------- */
const GUIAS = [['pagamentos', 'Pagamentos'], ['calendario', 'Calendário'], ['periodos', 'Períodos']];
function guias() {
  const barra = h('div', { class: 'cl-guias', id: 'cl-guias', role: 'tablist', 'aria-label': 'Calendário' },
    GUIAS.map(([id, rotulo]) => h('button', { type: 'button', role: 'tab', class: 'cl-guia', id: `cl-guia-${id}`, 'aria-controls': `cl-painel-${id}`,
      onclick: () => mudarAba(id, true) }, rotulo, h('span', { class: 'cl-guia-n', id: `cl-guia-n-${id}` }))));
  barra.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const k = GUIAS.findIndex(([g]) => g === aba);
    const outra = GUIAS[(k + (e.key === 'ArrowRight' ? 1 : GUIAS.length - 1)) % GUIAS.length][0];
    mudarAba(outra); $(`cl-guia-${outra}`).focus();
  });
  return barra;
}
function mudarAba(id, rolar) {
  aba = GUIAS.some(([g]) => g === id) ? id : 'calendario';
  try { localStorage.setItem(CHAVE_TELA, aba); } catch (e) { /* ok */ }
  for (const [g] of GUIAS) {
    const b = $(`cl-guia-${g}`);
    b.setAttribute('aria-selected', String(g === aba));
    b.tabIndex = g === aba ? 0 : -1;
  }
  raiz.querySelector('.cl-colunas').dataset.aba = aba;
  if (rolar) { const t = $('cl-guias'); if (t.getBoundingClientRect().top < 0) t.scrollIntoView({ block: 'start' }); }
}

/* ---------- Início ---------- */
async function iniciar() {
  try {
    await init();
  } catch (e) {
    raiz.replaceChildren(h('div', { class: 'cl-erro-geral' }, 'Não foi possível carregar o motor de cálculo (WebAssembly). Abra o site por um servidor local, não direto pelo arquivo. ', (e && e.message) || String(e)));
    return;
  }
  let salvo = null;
  try { salvo = localStorage.getItem(CHAVE); } catch (e) { /* sem armazenamento */ }
  try { c = salvo ? Calendario.carregar(salvo) : new Calendario(); } catch (e) { c = new Calendario(); }

  const modoTabelas = (modo, texto) => h('button', { type: 'button', 'data-tabelas-bt': modo, 'aria-pressed': String(tabelas === modo), onclick: () => mudarTabelas(modo) }, texto);
  raiz.replaceChildren(guias(), h('div', { class: 'cl-colunas', 'data-tabelas': tabelas },
    // 1. Dias de pagamento, no topo
    h('section', { class: 'cl-painel cl-painel-pagamentos', id: 'cl-painel-pagamentos', role: 'tabpanel', 'aria-labelledby': 'cl-guia-pagamentos' },
      h('div', { class: 'cl-pag-topo' },
        h('h2', null, 'Dias de pagamento'),
        h('button', { type: 'button', class: 'btn', id: 'cl-novo-pagamento', 'aria-controls': 'cl-novo', 'aria-expanded': 'false', onclick: novoPagamento }, '+ Adicionar dia de pagamento')),
      h('div', { class: 'cl-novo', id: 'cl-novo', hidden: true }),
      h('div', { class: 'cl-lista', id: 'cl-pagamentos' }),
      h('div', { class: 'cl-acoes' },
        h('button', { type: 'button', class: 'bt-leve', onclick: baixarIcs, title: 'Arquivo .ics com os próximos 6 meses: abre no Google Agenda, no calendário do celular ou no Outlook' }, 'Levar para o calendário do celular (.ics)')),
      h('p', { class: 'cl-nota' }, 'Feriados nacionais e fins de semana são considerados; feriados estaduais e municipais não. Carnaval e Corpus Christi são pontos facultativos e contam como dia útil. No “Nº dia útil” com o sábado contando (regra da CLT), se o prazo cair num sábado, o dinheiro entra na sexta.')),
    // 2. O calendário, na largura toda
    h('section', { class: 'cl-painel cl-painel-calendario', id: 'cl-painel-calendario', role: 'tabpanel', 'aria-labelledby': 'cl-guia-calendario' },
      h('div', { class: 'cl-mes-topo' },
        h('button', { type: 'button', class: 'cl-seta', 'aria-label': 'Mês anterior', html: ICONE_ESQ, onclick: () => mudarMes(-1) }),
        h('h2', { id: 'cl-titulo', 'aria-live': 'polite' }),
        h('button', { type: 'button', class: 'cl-seta', 'aria-label': 'Próximo mês', html: ICONE_DIR, onclick: () => mudarMes(1) }),
        h('button', { type: 'button', class: 'bt-leve cl-hoje', id: 'cl-voltar-hoje', onclick: () => { vista.ano = ANO0; vista.mes = MES0; vista.dia = hoje(); desenharMes(); } }, 'Hoje')),
      h('p', { class: 'cl-legenda' },
        h('span', { 'data-tipo': 'pagamento' }, 'Pagamento'), h('span', { 'data-tipo': 'compra' }, 'Comprar'),
        h('span', { 'data-tipo': 'atrasada' }, 'Compra atrasada'), h('span', { 'data-tipo': 'feriado' }, 'Feriado')),
      h('div', { class: 'cl-grade', id: 'cl-grade', role: 'group', 'aria-label': 'Dias do mês' }),
      h('p', { class: 'cl-aviso', id: 'cl-aviso-exemplo', hidden: true },
        'Nenhuma compra no calendário: cadastre no ', h('a', { href: 'cosmeticos.html' }, 'Consumo de produtos'),
        ' os produtos que você usa (com a data em que abriu cada embalagem) e o dia de comprar de novo aparece aqui.'),
      h('div', { class: 'cl-totais', id: 'cl-totais' })),
    // 3. As tabelas, embaixo: na tela inteira ou lado a lado
    h('div', { class: 'cl-tabelas-opcao', role: 'group', 'aria-label': 'Como mostrar as tabelas' },
      h('span', { class: 'cl-rotulo' }, 'Tabelas'),
      h('div', { class: 'cl-seg' }, modoTabelas('inteira', 'Tela inteira'), modoTabelas('lado', 'Lado a lado'))),
    h('section', { class: 'cl-painel cl-painel-dia', id: 'cl-painel-dia', 'aria-labelledby': 'cl-dia-titulo' },
      h('div', { class: 'cl-dia-caixa' },
        h('div', { class: 'cl-dia-topo' }, h('h3', { id: 'cl-dia-titulo' }),
          h('button', { type: 'button', class: 'bt-leve', id: 'cl-dia-todos', onclick: () => { vista.dia = null; desenharMes(); } }, 'Ver o mês todo')),
        h('ul', { class: 'cl-eventos', id: 'cl-eventos', 'aria-live': 'polite' }))),
    h('section', { class: 'cl-painel cl-painel-periodos', id: 'cl-painel-periodos', role: 'tabpanel', 'aria-labelledby': 'cl-guia-periodos' },
      h('h2', null, 'De um pagamento ao outro'),
      h('p', { class: 'cl-nota' }, 'Cada período vai de um dia de pagamento até a véspera do seguinte, com as compras que caem nele.'),
      h('div', { class: 'cl-periodos', id: 'cl-periodos' }))));

  mudarAba(aba);
  desenharPagamentos();
  desenharMes();
  desenharPeriodos();

  // setas do teclado andam pelos dias da grade
  $('cl-grade').addEventListener('keydown', (e) => {
    const passo = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!passo || !e.target.matches('.cl-dia')) return;
    e.preventDefault();
    const dias = [...document.querySelectorAll('.cl-dia')];
    const alvo = dias[dias.indexOf(e.target) + passo];
    if (alvo) alvo.focus();
  });
  // o Consumo (em outra aba ou no Painel) mudou a lista: as compras mudam aqui também
  window.addEventListener('storage', (e) => {
    if (e.key === CHAVE_CONSUMO) { desenharMes(); desenharPeriodos(); }
    if (e.key === CHAVE && e.newValue) { try { c = Calendario.carregar(e.newValue); atualizarTudo(); } catch (_) { /* ok */ } }
  });
}

iniciar();
