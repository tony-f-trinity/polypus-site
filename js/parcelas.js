/* Polypus · À vista ou parcelado — tela da ferramenta.
   Os campos, a leitura dos valores, a simulação da aplicação no CDI com IR e os textos do
   resultado ficam no núcleo em Rust (rust/parcelas, compilado para wasm/). Este arquivo só
   desenha a tela e guarda os valores no localStorage do navegador. */
import init, { Comparador } from '../wasm/parcelas.js';

const CHAVE = 'pp-parcelas-v1';
const raiz = document.getElementById('pc-app');
let c;

/* ---------- Ajudantes de DOM ---------- */
function h(tag, attrs, ...filhos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'html') n.innerHTML = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat()) if (f != null && f !== false) n.append(f.nodeType ? f : String(f));
  return n;
}
const $ = (id) => document.getElementById(id);
const ICONE_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

function guardar() {
  try { localStorage.setItem(CHAVE, c.exportar()); } catch (e) { /* modo privado: segue só na memória */ }
}

/* Campo com prefixo/sufixo: lê a cada tecla, reformata ao sair. */
function entrada({ id, rotulo, prefixo, sufixo, valor, definir, campo, classe, modo = 'decimal' }) {
  const input = h('input', { type: 'text', id, inputmode: modo, autocomplete: 'off', 'aria-label': rotulo });
  input.value = valor;
  input.addEventListener('input', () => { definir(input.value); atualizar(); });
  if (campo) input.addEventListener('blur', () => { input.value = campo(); });
  return h('div', { class: `pc-entrada ${classe || ''}` }, prefixo && h('span', null, prefixo), input, sufixo && h('span', null, sufixo));
}

/* ---------- Opções de parcelamento ---------- */
function desenharOpcoes() {
  const lista = $('pc-opcoes');
  const opcoes = JSON.parse(c.opcoes());
  if (!opcoes.length) {
    lista.replaceChildren(h('div', { class: 'pc-como' },
      h('p', null, h('strong', null, 'Nenhuma opção de parcelamento ainda.'), ' Para comparar:'),
      h('ol', null,
        h('li', null, 'Em “Menor valor à vista”, coloque o preço à vista (com o desconto do Pix ou boleto, se houver).'),
        h('li', null, 'Use “+ Adicionar opção” para cada forma de parcelar que a loja oferece: o número de parcelas e o valor de cada uma (ex.: 10x de R$ 110).'),
        h('li', null, 'Diga se a primeira parcela é paga no ato ou em 30 dias. O veredito compara com o dinheiro rendendo no CDI.'))));
    return;
  }
  lista.replaceChildren(...opcoes.map((o) => h('div', { class: 'pc-opcao' },
    entrada({ id: `pc-vezes-${o.id}`, rotulo: 'Número de parcelas', sufixo: 'x', valor: o.vezes, modo: 'numeric', classe: 'pc-vezes',
      definir: (t) => c.definir_vezes(o.id, t) }),
    entrada({ id: `pc-parcela-${o.id}`, rotulo: 'Valor de cada parcela', prefixo: 'R$', valor: o.parcela,
      definir: (t) => c.definir_parcela(o.id, t), campo: () => c.parcela_campo(o.id) }),
    h('button', { type: 'button', class: 'pc-del', 'aria-label': 'Remover opção', title: 'Remover', html: ICONE_X,
      onclick: () => { c.remover(o.id); desenharOpcoes(); atualizar(); } }),
    h('span', { class: 'pc-total', id: `pc-total-${o.id}` }))));
}

/* ---------- Resultado ---------- */
function atualizar(focarId) {
  guardar();
  const r = JSON.parse(c.resultado());

  document.querySelectorAll('.pc-total').forEach((t) => { t.textContent = ''; });
  r.totais.forEach((t) => { const n = $(`pc-total-${t.id}`); if (n) n.textContent = t.texto; });

  const veredito = $('pc-veredito');
  const tabelas = $('pc-tabelas');
  if (r.falta) {
    veredito.replaceChildren(h('p', { class: 'pc-falta' }, r.falta));
    tabelas.hidden = true;
    return;
  }
  tabelas.hidden = false;
  const v = r.veredito;
  veredito.replaceChildren(h('div', { class: 'pc-veredito', 'data-tipo': v.tipo },
    h('span', { class: 'pc-selo', 'data-tipo': v.tipo }, v.selo),
    h('h3', null, v.titulo),
    h('p', null, v.texto)));

  $('pc-comparacao').querySelector('tbody').replaceChildren(...r.linhas.map((l) => {
    const largura = Math.min(50, Math.abs(l.barra) * 50).toFixed(2);
    const classe = l.tipo === 'parcelar' ? 'pc-pos' : l.tipo === 'vista' ? 'pc-neg' : '';
    const abrir = () => { c.selecionar(l.id); atualizar(`pc-linha-${l.id}`); };
    return h('tr', { id: `pc-linha-${l.id}`, tabindex: '0', 'aria-selected': String(l.selecionada), onclick: abrir,
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(); } } },
      h('td', { class: 'pc-c-plano' }, h('span', { class: 'pc-plano' }, l.plano)),
      h('td', { 'data-rotulo': 'Total pago' }, l.total),
      h('td', { 'data-rotulo': 'Juros embutido' }, l.juros),
      h('td', { 'data-rotulo': 'Precisa aplicar hoje' }, l.aplicar),
      h('td', { 'data-rotulo': 'Diferença hoje', class: 'pc-c-dif' }, h('div', { class: 'pc-dif' },
        h('span', { class: classe }, l.diferenca),
        h('span', { class: 'pc-barra', 'aria-hidden': 'true' }, h('i', { class: l.barra >= 0 ? 'pos' : 'neg', style: `width:${largura}%` })))),
      h('td', { 'data-rotulo': 'Sobra no fim', class: l.sobra_falta ? 'pc-neg' : null }, l.sobra),
      h('td', { class: 'pc-c-selo' }, h('span', { class: 'pc-selo', 'data-tipo': l.tipo }, l.selo)));
  }));

  const d = r.detalhe;
  $('pc-mes-titulo').textContent = d.titulo;
  $('pc-mes-sub').textContent = d.sub;
  const mes = $('pc-mes');
  mes.querySelector('tbody').replaceChildren(...d.meses.map((m) => h('tr', { 'data-faltou': m.faltou || null },
    h('td', null, m.mes), h('td', null, m.saldo_antes), h('td', null, m.rendimento), h('td', null, m.resgate),
    h('td', null, m.ir), h('td', null, m.parcela), h('td', null, m.saldo_depois))));
  mes.querySelector('tfoot').replaceChildren(h('tr', null,
    h('td', null, 'Total'), h('td'), h('td', null, d.total_rendimento), h('td'), h('td', null, d.total_ir), h('td', null, d.total_pago),
    h('td', { class: d.fim_ok ? 'pc-pos' : 'pc-neg' }, d.fim)));

  if (focarId) { const n = $(focarId); if (n) n.focus(); }
}

/* ---------- Início ---------- */
function preencherGerais() {
  $('pc-vista').value = c.vista_campo();
  $('pc-cdi').value = c.cdi_campo();
  $('pc-pct').value = c.pct_campo();
  const noAto = c.primeira_no_ato();
  $('pc-em30').setAttribute('aria-pressed', String(!noAto));
  $('pc-noato').setAttribute('aria-pressed', String(noAto));
}

async function iniciar() {
  try {
    await init();
  } catch (e) {
    raiz.replaceChildren(h('div', { class: 'pc-erro-geral' }, 'Não foi possível carregar o motor de cálculo (WebAssembly). Abra o site por um servidor local, não direto pelo arquivo. ', (e && e.message) || String(e)));
    return;
  }
  let salvo = null;
  try { salvo = localStorage.getItem(CHAVE); } catch (e) { /* sem armazenamento */ }
  // Nada salvo: começa sem preço nem parcelas; só a taxa do CDI (referência de mercado) vem preenchida.
  const vazio = () => { const ex = Comparador.exemplo(); const cdi = ex.cdi_campo(); ex.free(); const n = new Comparador(); n.definir_cdi(cdi); return n; };
  try { c = salvo ? Comparador.carregar(salvo) : vazio(); } catch (e) { c = vazio(); }

  const primeira = (noAto) => { c.definir_primeira_no_ato(noAto); preencherGerais(); atualizar(); };
  const th = (...t) => h('tr', null, t.map((x) => h('th', { scope: 'col' }, x)));

  raiz.replaceChildren(
    h('div', { class: 'pc-colunas' },
      h('section', { class: 'pc-painel', 'aria-label': 'Entrada' },
        h('div', { class: 'pc-campo' },
          h('label', { class: 'pc-rotulo', for: 'pc-vista' }, 'Menor valor à vista'),
          entrada({ id: 'pc-vista', rotulo: 'Menor valor à vista', prefixo: 'R$', valor: '', classe: 'pc-vista',
            definir: (t) => c.definir_vista(t), campo: () => c.vista_campo() })),
        h('div', { class: 'pc-dupla' },
          h('div', { class: 'pc-campo' },
            h('label', { class: 'pc-rotulo', for: 'pc-cdi' }, 'CDI ao ano'),
            entrada({ id: 'pc-cdi', rotulo: 'CDI ao ano', sufixo: '%', valor: '', definir: (t) => c.definir_cdi(t), campo: () => c.cdi_campo() })),
          h('div', { class: 'pc-campo' },
            h('label', { class: 'pc-rotulo', for: 'pc-pct' }, 'Rende quanto do CDI'),
            entrada({ id: 'pc-pct', rotulo: 'Percentual do CDI', sufixo: '%', valor: '', definir: (t) => c.definir_pct(t), campo: () => c.pct_campo() }))),
        h('div', { class: 'pc-campo' },
          h('span', { class: 'pc-rotulo', id: 'pc-primeira' }, 'Primeira parcela'),
          h('div', { class: 'pc-seg', role: 'group', 'aria-labelledby': 'pc-primeira' },
            h('button', { type: 'button', id: 'pc-em30', onclick: () => primeira(false) }, 'Em 30 dias'),
            h('button', { type: 'button', id: 'pc-noato', onclick: () => primeira(true) }, 'No ato da compra'))),
        h('div', { class: 'pc-campo' },
          h('span', { class: 'pc-rotulo' }, 'Opções de parcelamento'),
          h('div', { id: 'pc-opcoes', class: 'pc-opcoes' })),
        h('div', { class: 'pc-acoes' },
          h('button', { type: 'button', class: 'btn', onclick: () => {
            const id = c.adicionar(); desenharOpcoes(); atualizar(); const n = $(`pc-parcela-${id}`); if (n) n.focus();
          } }, '+ Adicionar opção'))),
      h('section', { class: 'pc-painel', 'aria-label': 'Resultado', 'aria-live': 'polite' },
        h('h2', null, 'Veredito'),
        h('div', { id: 'pc-veredito' }),
        h('ul', { class: 'pc-regras' },
          h('li', null, 'Precisa aplicar hoje: o menor valor que, aplicado no CDI, paga todas as parcelas já líquidas de IR. Se for menor que o preço à vista, parcelar compensa, e a diferença fica no seu bolso.'),
          h('li', null, 'Sobra no fim: aplicando exatamente o valor à vista e pagando as parcelas com resgates, quanto sobra líquido depois da última.'),
          h('li', null, 'Rendimento: CDI convertido para taxa diária (252 dias úteis) vezes o percentual do CDI, com 21 dias úteis por mês. CDI constante no período.'),
          h('li', null, 'IR regressivo pelo prazo de cada resgate (30 dias por mês): até 180 dias 22,5%; até 360 dias 20%; até 720 dias 17,5%; acima disso 15%. Incide só sobre a parte do resgate que é rendimento. Sem IOF, porque os resgates são a partir de 30 dias.')))),
    h('div', { id: 'pc-tabelas', class: 'pc-tabelas' },
      h('section', { class: 'pc-secao' },
        h('div', { class: 'pc-secao-topo' }, h('h2', null, 'Comparação'), h('p', null, 'Escolha uma linha para ver o mês a mês.')),
        h('div', { class: 'pc-rolagem' },
          h('table', { class: 'pc-tabela', id: 'pc-comparacao' },
            h('thead', null, th('Opção', 'Total pago', 'Juros embutido', 'Precisa aplicar hoje', 'Diferença hoje', 'Sobra no fim', 'Veredito')),
            h('tbody')))),
      h('section', { class: 'pc-secao' },
        h('div', { class: 'pc-secao-topo' }, h('h2', { id: 'pc-mes-titulo' }, 'Mês a mês'), h('p', { id: 'pc-mes-sub' })),
        h('div', { class: 'pc-rolagem' },
          h('table', { class: 'pc-tabela', id: 'pc-mes' },
            h('thead', null, th('Mês', 'Saldo antes', 'Rendimento', 'Resgate bruto', 'IR', 'Parcela paga', 'Saldo depois')),
            h('tbody'), h('tfoot'))))));

  preencherGerais();
  desenharOpcoes();
  atualizar();
}

iniciar();
