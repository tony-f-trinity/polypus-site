/* Polypus · Comer fora — fica numa aba do Consumo de produtos (js/cosmeticos.js chama montarFora).
   O gasto por mês, o vale, a divisão Rotina/Lazer e a comparação com a comida de casa ficam no
   núcleo em Rust (rust/fora, compilado para wasm/). Este arquivo só desenha a tela e guarda os
   valores no localStorage do navegador. O custo das receitas vem do que a ferramenta de Receitas
   salvou (chave pp-receitas-v1). */
import init, { Fora } from '../wasm/fora.js';

const CHAVE = 'pp-fora-v1';
const CHAVE_RECEITAS = 'pp-receitas-v1';
let raiz;
let f;
let aoMudar = () => {};

function h(tag, attrs, ...filhos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'html') n.innerHTML = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const x of filhos.flat()) if (x != null && x !== false) n.append(x.nodeType ? x : String(x));
  return n;
}
const $ = (id) => document.getElementById(id);
/** replaceChildren que ignora null/false (filhos condicionais). */
const por = (n, ...filhos) => n.replaceChildren(...filhos.flat().filter((x) => x != null && x !== false));
const ICONE_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

function guardar() {
  try { localStorage.setItem(CHAVE, f.exportar()); } catch (e) { /* modo privado */ }
}
function receitasSalvas() {
  try { return localStorage.getItem(CHAVE_RECEITAS) || ''; } catch (e) { return ''; }
}

function entrada({ id, rotulo, prefixo, valor, definir, campo, classe, placeholder }) {
  const input = h('input', { type: 'text', id, inputmode: 'decimal', autocomplete: 'off', 'aria-label': rotulo, placeholder });
  input.value = valor;
  input.addEventListener('input', () => { definir(input.value); atualizar(); });
  if (campo) input.addEventListener('blur', () => { input.value = campo(); });
  return h('div', { class: `cf-entrada ${classe || ''}` }, prefixo && h('span', null, prefixo), input);
}

/* ---------- Lista de gastos ---------- */
function desenharItens(focar) {
  const itens = JSON.parse(f.itens());
  const lista = $('cf-itens');
  if (!itens.length) {
    por(lista, h('div', { class: 'cf-vazio' },
      h('p', null, h('strong', null, 'Nenhum gasto comendo fora ainda.'), ' Use “+ Adicionar gasto” para cada coisa que você compra pronta para comer, ou “Começar por uma lista comum” para pôr os mais comuns (sem valor) e apagar os que não tem:'),
      h('ol', null,
        h('li', null, h('b', null, 'Nome: '), 'o que é (ex.: almoço perto do trabalho, café da manhã, delivery de sexta).'),
        h('li', null, h('b', null, 'Valor de cada vez: '), 'quanto custa uma vez, arredondado para cima (R$ 27,90 → R$ 30).'),
        h('li', null, h('b', null, 'Quantas vezes: '), 'por dia útil, por semana ou por mês (ex.: 1 por dia útil; 2 por semana).'),
        h('li', null, h('b', null, 'Rotina ou Lazer: '), 'Rotina é o que faz parte da semana e entra nos gastos correntes; Lazer é o que dá para cortar e só usa o que sobrar.')),
      h('p', null, 'Se você recebe vale-refeição ou alimentação, coloque o valor por mês no campo embaixo: ele paga a Rotina primeiro.')));
  } else {
    por(lista, ...itens.map((i, k) => {
      const nome = i.nome || `gasto ${k + 1}`;
      const vezes = h('input', { type: 'number', min: '0', max: '99', step: '1', inputmode: 'numeric', value: i.vezes, class: 'cf-vezes', id: `cf-vezes-${i.id}`, 'aria-label': `Quantas vezes: ${nome}` });
      vezes.addEventListener('input', () => { const v = Math.max(0, Math.min(99, Math.floor(Number(vezes.value) || 0))); f.definir_vezes(i.id, v); atualizar(); });
      const freq = h('select', { class: 'cf-freq', 'aria-label': `Frequência: ${nome}`, onchange: (e) => { f.definir_freq(i.id, e.target.value); atualizar(); } },
        [['dia', 'por dia útil'], ['semana', 'por semana'], ['mes', 'por mês']].map(([v, t]) => h('option', { value: v, selected: i.freq === v }, t)));
      const tipo = (t, texto) => h('button', { type: 'button', 'aria-pressed': String(i.tipo === t), onclick: (e) => {
        f.definir_tipo(i.id, t);
        e.currentTarget.parentElement.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
        atualizar();
      } }, texto);
      return h('div', { class: 'cf-item', 'data-id': i.id },
        h('div', { class: 'cf-item-topo' },
          h('input', { type: 'text', class: 'cf-nome', id: `cf-nome-${i.id}`, value: i.nome, maxlength: '60', placeholder: 'Ex.: almoço perto do trabalho', 'aria-label': `Nome do gasto ${k + 1}`, autocomplete: 'off',
            oninput: (e) => { f.definir_nome(i.id, e.target.value); atualizar(); } }),
          h('button', { type: 'button', class: 'cf-del', 'aria-label': `Remover ${nome}`, title: 'Remover', html: ICONE_X,
            onclick: () => { f.remover(i.id); desenharItens(); atualizar(); } })),
        h('div', { class: 'cf-item-campos' },
          entrada({ id: `cf-valor-${i.id}`, rotulo: `Valor de cada vez: ${nome}`, prefixo: 'R$', valor: i.valor, classe: 'cf-valor', placeholder: '0,00',
            definir: (t) => f.definir_valor(i.id, t), campo: () => f.valor_campo(i.id) }),
          h('span', { class: 'cf-x', 'aria-hidden': 'true' }, '×'),
          vezes, freq,
          h('div', { class: 'cf-tipo', role: 'group', 'aria-label': `Tipo: ${nome}` }, tipo('rotina', 'Rotina'), tipo('lazer', 'Lazer'))),
        h('p', { class: 'cf-item-mes', id: `cf-mes-${i.id}` }));
    }));
  }
  $('cf-adicionar').disabled = f.total_itens() >= Fora.limite();
  aoMudar(f.total_itens());
  if (focar) { const n = $(focar); if (n) n.focus(); }
}

/* ---------- Lista comum ----------
   Os gastos mais comuns, sem valor: a pessoa preenche o que tem e remove o resto. */
const COMUNS = [
  ['Almoço no trabalho', 1, 'dia', 'rotina'],
  ['Café ou lanche', 3, 'semana', 'rotina'],
  ['Delivery', 1, 'semana', 'lazer'],
  ['Restaurante ou bar', 2, 'mes', 'lazer'],
];
function listaComum() {
  const tem = new Set(JSON.parse(f.itens()).map((i) => i.nome.trim().toLowerCase()));
  let n = 0;
  for (const [nome, vezes, freq, tipo] of COMUNS) {
    if (tem.has(nome.toLowerCase())) continue;
    const id = f.adicionar();
    if (!id) break;
    f.definir_nome(id, nome); f.definir_vezes(id, vezes); f.definir_freq(id, freq); f.definir_tipo(id, tipo);
    n++;
  }
  desenharItens();
  atualizar();
  const aviso = $('cf-recado');
  aviso.textContent = n ? `${n} gastos comuns adicionados, sem valor. Preencha o valor dos que você tem, ajuste as vezes e remova os outros.` : 'Os gastos comuns já estão na lista.';
  aviso.hidden = false;
  clearTimeout(listaComum.espera);
  listaComum.espera = setTimeout(() => { aviso.hidden = true; }, 9000);
}

/* ---------- Resultado ---------- */
function atualizar() {
  guardar();
  const r = JSON.parse(f.resultado(receitasSalvas()));
  for (const l of r.linhas) {
    const n = $(`cf-mes-${l.id}`);
    if (n) n.textContent = `${l.freq_texto} · ${l.mes_texto} por mês`;
  }
  const t = r.totais;
  por($('cf-saida'), 
    h('div', { class: 'cf-heroi' },
      h('span', { class: 'cf-rotulo' }, 'Sai do bolso por mês'),
      h('strong', null, r.total_texto),
      h('small', null, t.vale ? `${r.bruto_texto} comendo fora − ${r.vale_texto} do vale` : 'sem vale-refeição')),
    t.rotina + t.lazer + t.vale_rotina + t.vale_lazer > 0 && h('div', { class: 'cf-barra', role: 'img', 'aria-label': `Rotina ${r.rotina_texto}, lazer ${r.lazer_texto}, pago com vale ${r.vale_texto}` },
      h('i', { class: 'rotina', style: `flex-grow:${t.rotina}` }), h('i', { class: 'lazer', style: `flex-grow:${t.lazer}` }), h('i', { class: 'vale', style: `flex-grow:${t.vale_rotina + t.vale_lazer}` })),
    h('div', { class: 'cf-numeros' },
      h('div', { class: 'cf-numero' }, h('span', { class: 'cf-ponto rotina', 'aria-hidden': 'true' }), h('span', null, 'Rotina'), h('strong', null, r.rotina_texto), h('small', null, 'entra nos gastos correntes')),
      h('div', { class: 'cf-numero' }, h('span', { class: 'cf-ponto lazer', 'aria-hidden': 'true' }), h('span', null, 'Lazer'), h('strong', null, r.lazer_texto), h('small', null, 'entra nos gastos opcionais')),
      h('div', { class: 'cf-numero' }, h('span', { class: 'cf-ponto vale', 'aria-hidden': 'true' }), h('span', null, 'Pago com o vale'), h('strong', null, r.vale_texto), h('small', null, 'abate a Rotina primeiro'))),
    r.vale_aviso ? h('p', { class: 'cf-aviso' }, r.vale_aviso) : null,
  );
  desenharComparacao(r);
}

function desenharComparacao(r) {
  const alvo = $('cf-comparar');
  const c = r.comparacao;
  if (!c) {
    por(alvo, h('p', { class: 'mudo' }, r.receitas.length ? 'Adicione um gasto com valor para comparar.' : 'Opcional: cadastre receitas em Custo e nutrição de receitas para comparar o gasto de fora com a comida feita em casa.'));
    return;
  }
  const itens = JSON.parse(f.itens());
  const trocar = (item, receita, vezes) => { f.definir_comparar(item, receita, vezes); guardar(); desenharComparacao(JSON.parse(f.resultado(receitasSalvas()))); };
  const selItem = h('select', { id: 'cf-cmp-item', 'aria-label': 'Gasto de fora', onchange: (e) => trocar(Number(e.target.value), c.receita, 0) },
    itens.filter((i) => i.valor).map((i, k) => h('option', { value: i.id, selected: i.id === c.item }, `${i.nome || `Gasto ${k + 1}`} · R$ ${i.valor}`)));
  const selReceita = h('select', { id: 'cf-cmp-receita', 'aria-label': 'Receita de casa', onchange: (e) => trocar(c.item, Number(e.target.value), c.vezes) },
    r.receitas.map((x) => h('option', { value: x.id, selected: x.id === c.receita }, x.texto)));
  const vezes = h('input', { type: 'number', id: 'cf-cmp-vezes', min: '1', max: String(c.vezes_max), value: c.vezes, inputmode: 'numeric', 'aria-label': 'Vezes por semana' });
  vezes.addEventListener('change', () => trocar(c.item, c.receita, Math.max(1, Math.min(c.vezes_max, Math.floor(Number(vezes.value) || 1)))));
  por(alvo, 
    h('div', { class: 'cf-cmp-campos' },
      h('label', null, h('span', null, 'Em vez de'), selItem),
      h('label', null, h('span', null, 'Levar de casa'), selReceita),
      h('label', { class: 'cf-cmp-vezes' }, h('span', null, 'Vezes por semana'), vezes)),
    h('p', { class: `cf-cmp-texto${c.economia_semana > 0 ? ' bom' : ''}` }, c.texto),
  );
}

/* ---------- Início ---------- */
export async function montarFora(alvo, mudou) {
  raiz = alvo;
  if (mudou) aoMudar = mudou;
  try { await init(); } catch (e) {
    raiz.replaceChildren(h('div', { class: 'cf-erro-geral' }, 'Não foi possível carregar o motor de cálculo (WebAssembly). Abra o site por um servidor local. ', (e && e.message) || String(e)));
    return;
  }
  let salvo = null;
  try { salvo = localStorage.getItem(CHAVE); } catch (e) { /* sem armazenamento */ }
  try { f = salvo ? Fora.carregar(salvo) : new Fora(); } catch (e) { f = new Fora(); }

  raiz.replaceChildren(h('div', { class: 'cf-colunas' },
    h('section', { class: 'cf-painel', 'aria-label': 'Gastos' },
      h('h2', null, 'Seus gastos comendo fora'),
      h('p', { class: 'cf-ajuda' }, 'Rotina é o que faz parte da semana (almoço no trabalho, café). Lazer é o que dá para cortar se apertar (delivery, restaurante). Arredonde os valores para cima (R$ 27,90 → R$ 30): a diferença vira sobra no fim do período.'),
      h('div', { id: 'cf-itens', class: 'cf-itens' }),
      h('div', { class: 'cf-acoes' },
        h('button', { type: 'button', class: 'btn', id: 'cf-adicionar', onclick: () => { const id = f.adicionar(); if (!id) return; desenharItens(`cf-nome-${id}`); atualizar(); } }, '+ Adicionar gasto'),
        h('button', { type: 'button', class: 'bt-leve', id: 'cf-comuns', onclick: listaComum }, 'Começar por uma lista comum')),
      h('p', { class: 'cf-recado', id: 'cf-recado', role: 'status', hidden: true }),
      h('div', { class: 'cf-campo' },
        h('label', { class: 'cf-rotulo', for: 'cf-vale' }, 'Vale-refeição ou alimentação por mês'),
        entrada({ id: 'cf-vale', rotulo: 'Vale-refeição ou alimentação por mês', prefixo: 'R$', valor: f.vale_campo(), placeholder: '0,00', classe: 'cf-vale',
          definir: (t) => f.definir_vale(t), campo: () => f.vale_campo() }),
        h('small', { class: 'cf-ajuda' }, 'O que a empresa deposita no cartão. Essa parte não sai do salário.'))),
    h('section', { class: 'cf-painel cf-resultado', 'aria-label': 'Resultado', 'aria-live': 'polite' },
      h('div', { id: 'cf-saida' }),
      h('h2', null, 'E se levar marmita?'),
      h('div', { id: 'cf-comparar', class: 'cf-comparar' }))));

  desenharItens();
  atualizar();
  window.addEventListener('storage', (e) => { if (e.key === CHAVE_RECEITAS) atualizar(); });
}
