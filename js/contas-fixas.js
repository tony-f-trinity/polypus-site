/* Polypus · Contas fixas — a lista de contas do mês (aluguel, luz, internet, parcelas…).
   Fica dentro do Consumo de produtos, mas os dados são do Caminho das finanças: a lista, a
   leitura dos valores, a conta proporcional ao período e o aviso de dívida cara vêm do núcleo
   em Rust (rust/caminho, compilado para wasm/) e são salvos na chave do Caminho. */
import init, { Caminho } from '../wasm/caminho.js';

const CHAVE = 'pp-caminho-v1';
const FONTES = ['pp-calendario-v1', 'pp-cosmeticos-v1', 'pp-investimentos-v1', 'pp-receitas-v1', 'pp-fora-v1'];
const ICONE_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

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
const por = (n, ...filhos) => n.replaceChildren(...filhos.flat().filter((x) => x != null && x !== false));
const ler = (chave) => { try { return localStorage.getItem(chave) || ''; } catch (e) { return ''; } };
function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Monta o editor dentro de `alvo`. `mudou(n)` recebe o número de contas a cada mudança. */
export async function montarContas(alvo, mudou = () => {}) {
  // Uma inicialização só por página: a barra da trilha carrega o mesmo núcleo, e duas ao mesmo
  // tempo trocariam a memória do WebAssembly por baixo dos objetos já criados.
  try { await ((window.__ppWasm ||= {}).caminho ||= init()); } catch (e) {
    por(alvo, h('p', { class: 'cx-vazio' }, 'Não foi possível carregar o cálculo das contas (WebAssembly).'));
    return;
  }
  let cm;
  const carregar = () => { try { const s = ler(CHAVE); cm = s ? Caminho.carregar(s) : new Caminho(); } catch (e) { cm = new Caminho(); } };
  carregar();
  let r = null;
  const guardar = () => { try { localStorage.setItem(CHAVE, cm.exportar()); } catch (e) { /* modo privado */ } };
  const calcular = () => { r = JSON.parse(cm.calcular(hoje(), ...FONTES.map(ler))); return r; };
  const parte = () => r.partes.find((p) => p.id === 'contas');
  let esperaAviso = null;
  const avisar = (texto) => {
    const n = $('cx-recado');
    if (!n) return;
    n.textContent = texto; n.hidden = !texto;
    clearTimeout(esperaAviso);
    esperaAviso = setTimeout(() => { n.hidden = true; }, 8000);
  };

  /** Só os números (enquanto digita), sem refazer os campos. */
  function recalcular() {
    calcular();
    const p = parte();
    const t = $('cx-total');
    if (t) t.textContent = p.valor_texto;
    const d = $('cx-detalhe');
    if (d) d.textContent = ` · ${p.detalhe}`;
    const dv = $('cx-dividas');
    if (dv) por(dv, r.dividas.map((x) => h('li', null, x)));
    mudou(cm.total_contas());
  }

  function desenhar() {
    calcular();
    const contas = JSON.parse(cm.contas());
    const cats = JSON.parse(Caminho.categorias());
    const p = parte();
    const linhas = contas.map((c, k) => {
      const nome = c.nome || `conta ${k + 1}`;
      const valor = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', id: `cx-valor-${c.id}`, value: c.valor, placeholder: '0,00', 'aria-label': `Valor por mês: ${nome}` });
      valor.addEventListener('input', () => { cm.definir_conta_valor(c.id, valor.value); guardar(); recalcular(); });
      valor.addEventListener('blur', () => { valor.value = cm.conta_valor_campo(c.id); });
      const juros = c.categoria === 'divida' ? h('div', { class: 'cx-entrada cx-juros' },
        (() => { const j = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: c.juros, placeholder: '0', 'aria-label': `Juros ao mês: ${nome}` }); j.addEventListener('input', () => { cm.definir_conta_juros(c.id, j.value); guardar(); recalcular(); }); return j; })(),
        h('span', null, '% a.m.')) : null;
      return h('div', { class: 'cx-conta', 'data-id': c.id },
        h('input', { type: 'text', class: 'cx-conta-nome', id: `cx-nome-${c.id}`, value: c.nome, maxlength: '60', placeholder: 'Ex.: aluguel', 'aria-label': `Nome da conta ${k + 1}`, autocomplete: 'off',
          oninput: (e) => { cm.definir_conta_nome(c.id, e.target.value); guardar(); } }),
        h('select', { 'aria-label': `Categoria: ${nome}`, onchange: (e) => { cm.definir_conta_categoria(c.id, e.target.value); guardar(); desenhar(); } },
          cats.map((x) => h('option', { value: x.chave, selected: x.chave === c.categoria }, x.nome))),
        h('div', { class: 'cx-entrada' }, h('span', null, 'R$'), valor),
        juros,
        h('button', { type: 'button', class: 'cx-del', 'aria-label': `Remover ${nome}`, title: 'Remover', html: ICONE_X, onclick: () => { cm.remover_conta(c.id); guardar(); desenhar(); } }));
    });
    por(alvo,
      h('h2', null, 'Contas fixas'),
      h('p', { class: 'cx-intro' }, `As contas que chegam todo mês: aluguel, condomínio, luz, água, internet, celular, transporte, assinaturas, parcelas. Elas entram nos gastos correntes do Caminho das finanças, no período ${r.periodo.rotulo}. Valores mensais contam proporcionalmente aos dias.`),
      h('p', { class: 'cx-dica' }, 'Use o valor por mês e arredonde para cima (R$ 187,40 → R$ 190): a diferença vira sobra no fim do período. Mercado não entra aqui: ele vem do plano da semana das Receitas. Produtos que acabam (higiene, limpeza) ficam na aba Produtos.'),
      linhas.length ? h('div', { class: 'cx-lista' }, linhas) : h('div', { class: 'cx-como' },
        h('p', null, h('strong', null, 'Nenhuma conta ainda.'), ' Use “+ Adicionar conta” para cada conta que chega todo mês, ou “Começar por uma lista comum” para pôr as mais comuns (sem valor) e apagar as que não tem.'),
        h('ol', null,
          h('li', null, h('b', null, 'Nome: '), 'o que é (ex.: aluguel, luz, internet, parcela do celular).'),
          h('li', null, h('b', null, 'Categoria: '), 'moradia, contas da casa, transporte… Para parcelas e empréstimos use “Parcela de dívida” e informe os juros ao mês.'),
          h('li', null, h('b', null, 'Valor por mês: '), 'o valor de um mês, arredondado para cima. Se a conta varia (luz, água), use a média dos últimos meses.'))),
      h('ul', { class: 'cx-dividas', id: 'cx-dividas' }, r.dividas.map((x) => h('li', null, x))),
      h('div', { class: 'cx-acoes' },
        h('button', { type: 'button', class: 'btn', disabled: contas.length >= Caminho.limite_contas(), onclick: () => { const id = cm.adicionar_conta('', 'outros'); guardar(); desenhar(); $(`cx-nome-${id}`)?.focus(); } }, '+ Adicionar conta'),
        h('button', { type: 'button', class: 'bt-leve', onclick: () => { const n = cm.lista_partida(); guardar(); desenhar(); avisar(n ? `${n} contas comuns adicionadas, sem valor. Preencha as que você tem e remova as outras.` : 'As contas comuns já estão na lista.'); } }, 'Começar por uma lista comum')),
      h('p', { class: 'cx-recado', id: 'cx-recado', role: 'status', hidden: true }),
      h('p', { class: 'cx-total' }, 'Contas fixas no período: ', h('b', { id: 'cx-total' }, p.valor_texto), h('small', { id: 'cx-detalhe' }, ` · ${p.detalhe}`)));
    mudou(cm.total_contas());
  }

  desenhar();
  // O Caminho (em outra aba do navegador) também pode mudar as contas ou o período.
  window.addEventListener('storage', (e) => {
    if (e.key !== CHAVE) return;
    carregar();
    if (alvo.contains(document.activeElement) && document.activeElement.matches('input')) recalcular(); else desenhar();
  });
}
