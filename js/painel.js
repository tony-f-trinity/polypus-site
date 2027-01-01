/* Polypus · Painel Polypus — o primeiro serviço: junta as ferramentas num só lugar.
   A aba "Resumo" lê o que cada ferramenta salvou neste navegador (as mesmas chaves do
   localStorage) e calcula com o mesmo núcleo em Rust/WebAssembly de cada uma. As outras abas
   abrem a ferramenta completa num iframe, em modo embutido (sem cabeçalho e rodapé do site),
   só na primeira vez que a aba é aberta. */

// Na ordem do Caminho das finanças: quanto entra → investir → gastos correntes → opcionais;
// o Resumo vem depois de todas as etapas.
const ABAS = [
  { id: 'caminho', nome: 'Caminho', ferramenta: 'Caminho das finanças', pagina: 'caminho.html' },
  { id: 'calendario', nome: 'Calendário', ferramenta: 'Calendário de compras e pagamentos', pagina: 'calendario.html' },
  { id: 'investimentos', nome: 'Investimentos', ferramenta: 'Divisor de investimentos', pagina: 'investimentos.html' },
  { id: 'cosmeticos', nome: 'Contas e consumo', ferramenta: 'Consumo de produtos', pagina: 'cosmeticos.html' },
  { id: 'receitas', nome: 'Receitas (opcional)', ferramenta: 'Custo e nutrição de receitas', pagina: 'receitas.html' },
  { id: 'objetivos', nome: 'Objetivos de compra', ferramenta: 'Hit Delights', pagina: 'verba.html' },
  { id: 'resumo', nome: 'Resumo' },
  { id: 'parcelas', nome: 'À vista ou parcelado', ferramenta: 'À vista ou parcelado?', pagina: 'parcelas.html' },
];
const PADRAO = 'caminho';
const CHAVES = { objetivos: 'pp-verba-v1', receitas: 'pp-receitas-v1', parcelas: 'pp-parcelas-v1', cosmeticos: 'pp-cosmeticos-v1', calendario: 'pp-calendario-v1', investimentos: 'pp-investimentos-v1', fora: 'pp-fora-v1', caminho: 'pp-caminho-v1', verba: 'pp-verba-v1' };

const $ = (id) => document.getElementById(id);
function h(tag, attrs, ...filhos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat()) if (f != null && f !== false) n.append(f.nodeType ? f : String(f));
  return n;
}
const moeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const numero = (v, casas = 0) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: casas });
function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function lerSalvo(chave) {
  try { return localStorage.getItem(chave); } catch (e) { return null; }
}

/* ---------- Motores (carregados uma vez, só quando o resumo é aberto) ---------- */
const motores = {};
function motor(nome) {
  if (!motores[nome]) {
    motores[nome] = import(`../wasm/${nome}.js`).then(async (m) => { await m.default(); return m; });
  }
  return motores[nome];
}

/** Abre os dados salvos de uma ferramenta, ou o exemplo dela, do mesmo jeito que a ferramenta faz. */
async function abrir(nome, chave, classe, ...argsExemplo) {
  const m = await motor(nome);
  const C = m[classe];
  const salvo = lerSalvo(chave);
  if (salvo) {
    try { return { obj: C.carregar(salvo), exemplo: false }; } catch (e) { /* cai no exemplo, como a ferramenta */ }
  }
  // Nada salvo: começa vazio. Só o Divisor de investimentos começa com a divisão recomendada.
  if (nome === 'investimentos') return { obj: C.exemplo(...argsExemplo), exemplo: true };
  return { obj: new C(), exemplo: false };
}

/* ---------- Cartões do resumo ---------- */
function cartao(aba, titulo, exemplo, corpo, parte) {
  const a = ABAS.find((x) => x.id === aba);
  return h('article', { class: 'pn-cartao', 'data-aba': aba },
    h('div', { class: 'pn-cartao-topo' },
      h('h2', null, titulo),
      exemplo ? h('span', { class: 'pn-exemplo', title: 'Nada salvo ainda: estes são os dados de exemplo da ferramenta.' }, 'Exemplo') : null),
    h('p', { class: 'pn-ferramenta' }, a.ferramenta),
    corpo,
    h('div', { class: 'pn-cartao-pe' },
      h('button', { type: 'button', class: 'btn', onclick: () => { if (parte) { try { localStorage.setItem(parte[0], parte[1]); } catch (e) { /* nada */ } } irPara(aba, true); } }, `Abrir ${(parte ? titulo : a.nome).toLowerCase()}`)));
}
const numeros = (itens) => h('div', { class: 'pn-numeros' },
  itens.map(([rotulo, valor, detalhe, classe]) => h('div', { class: `pn-numero ${classe || ''}` },
    h('span', { class: 'pn-rotulo' }, rotulo), h('strong', null, valor), detalhe ? h('small', null, detalhe) : null)));
const erroCartao = (aba, titulo, e) => cartao(aba, titulo, false,
  h('p', { class: 'pn-erro' }, 'Não foi possível ler esta ferramenta. ', (e && e.message) || String(e)));

async function resumoObjetivos() {
  const { obj: d, exemplo } = await abrir('verba', CHAVES.objetivos, 'Distribuidor');
  const r = JSON.parse(d.resultado('prioridade'));
  if (r.vazio) return cartao('objetivos', 'Objetivos de compra', exemplo, h('p', { class: 'pn-vazio' }, 'Nenhum objetivo de compra cadastrado.'));
  const itens = r.faixas.flatMap((f) => f.itens).slice(0, 4);
  const cobertura = Math.min(100, (r.barra_travado || 0) + (r.barra_livre || 0));
  return cartao('objetivos', 'Objetivos de compra', exemplo, [
    numeros([['Distribuído', r.distribuido], ['Precisa', r.necessario], [r.sobra_rotulo, r.sobra, null, r.sobra_rotulo === 'Falta' ? 'falta' : 'sobra']]),
    h('div', { class: 'pn-barra', role: 'img', 'aria-label': r.barra_rotulo },
      h('i', { style: `width:${cobertura.toFixed(1)}%` })),
    h('p', { class: 'pn-legenda' }, r.barra_rotulo),
    h('ul', { class: 'pn-lista' }, itens.map((i) => h('li', null,
      h('span', null, i.nome, h('small', null, ` · prioridade ${i.prioridade}`)),
      h('b', null, `${i.alocado} de ${i.preco}`)))),
  ]);
}

async function resumoReceitas() {
  const { obj: l, exemplo } = await abrir('receitas', CHAVES.receitas, 'Livro');
  const rs = JSON.parse(l.receitas());
  if (!rs.length) return cartao('receitas', 'Receitas (opcional)', exemplo, h('p', { class: 'pn-vazio' }, 'Nenhuma receita cadastrada.'));
  const mais = [...rs].sort((a, b) => b.custo_porcao - a.custo_porcao);
  const plano = JSON.parse(l.plano());
  return cartao('receitas', 'Receitas (opcional)', exemplo, [
    numeros([
      ['Receitas', numero(rs.length), `${numero(l.total_alimentos())} alimentos`],
      plano.linhas.length || plano.outros
        ? ['Comer em casa', moeda(plano.total_semana), `por semana · ${moeda(plano.media_refeicao)} por refeição`]
        : ['Comer em casa', '—', 'Monte o plano da semana'],
      ['Porção mais cara', moeda(mais[0].custo_porcao), mais[0].nome],
    ]),
    h('ul', { class: 'pn-lista' }, mais.slice(0, 4).map((x) => h('li', null,
      h('span', null, x.nome, h('small', null, ` · ${numero(x.porcoes, 1)} porções`)),
      h('b', null, `${moeda(x.custo_porcao)} por porção · ${numero(x.kcal_porcao)} kcal`)))),
  ]);
}

async function resumoParcelas() {
  const { obj: c, exemplo } = await abrir('parcelas', CHAVES.parcelas, 'Comparador');
  const r = JSON.parse(c.resultado());
  if (r.falta || !r.veredito) return cartao('parcelas', 'À vista ou parcelado', exemplo, h('p', { class: 'pn-vazio' }, r.falta || 'Preencha o preço à vista e as parcelas.'));
  const v = r.veredito;
  return cartao('parcelas', 'À vista ou parcelado', exemplo, [
    h('p', { class: 'pn-veredito', 'data-tipo': v.tipo }, h('span', { class: 'pn-selo' }, v.selo)),
    h('p', { class: 'pn-titulo' }, v.titulo),
    h('p', { class: 'pn-texto' }, v.texto),
  ]);
}

async function resumoCosmeticos() {
  const dia = hoje();
  const { obj: n, exemplo } = await abrir('cosmeticos', CHAVES.cosmeticos, 'Necessaire', dia);
  const r = JSON.parse(n.resultado(dia));
  // As contas fixas ficam nesta mesma ferramenta (os dados são do Caminho).
  let contas = null;
  try {
    const m = await motor('caminho');
    const salvo = lerSalvo(CHAVES.caminho);
    const c = salvo ? m.Caminho.carregar(salvo) : new m.Caminho();
    const rc = JSON.parse(c.calcular(dia, lerSalvo(CHAVES.calendario) || '', lerSalvo(CHAVES.cosmeticos) || '', lerSalvo(CHAVES.investimentos) || '', lerSalvo(CHAVES.receitas) || '', lerSalvo(CHAVES.fora) || ''));
    const p = rc.partes.find((x) => x.id === 'contas');
    if (c.total_contas()) contas = ['Contas fixas', p.valor_texto, `${c.total_contas() === 1 ? '1 conta' : c.total_contas() + ' contas'} · ${rc.periodo.rotulo}`];
    c.free();
  } catch (e) { /* sem contas */ }
  if (r.vazio) return cartao('cosmeticos', 'Contas e consumo', exemplo, [contas ? numeros([contas]) : null, h('p', { class: 'pn-vazio' }, 'Nenhum produto de consumo cadastrado.')]);
  const urgentes = r.itens.filter((i) => i.estado === 'acabou' || i.estado === 'comprar').slice(0, 4);
  return cartao('cosmeticos', 'Contas e consumo', exemplo, [
    numeros([contas, ...r.resumo.map((x) => [x.rotulo, x.valor, x.detalhe])].filter(Boolean)),
    urgentes.length
      ? h('ul', { class: 'pn-lista' }, urgentes.map((i) => h('li', null,
        h('span', null, i.nome, h('small', null, ` · ${i.quando}`)),
        h('b', { class: `pn-estado ${i.estado}` }, i.selo))))
      : h('p', { class: 'pn-legenda' }, 'Nada para comprar agora.'),
  ]);
}

async function resumoCalendario() {
  const dia = hoje();
  const { obj: c, exemplo } = await abrir('calendario', CHAVES.calendario, 'Calendario');
  const r = JSON.parse(c.resumo(dia, lerSalvo(CHAVES.cosmeticos) || ''));
  const pag = r.proximo_pagamento;
  const compra = r.proxima_compra;
  return cartao('calendario', 'Calendário', exemplo, [
    numeros([
      ['Próximo pagamento', pag ? pag.data : '—', pag ? `${pag.nome} · ${pag.falta}${pag.valor ? ' · ' + pag.valor : ''}` : 'Cadastre um dia de pagamento'],
      ['Próxima compra', compra ? compra.data : '—', compra ? `${compra.nome} · ${compra.falta}` : 'Nada previsto em 30 dias'],
      ['Compras em 30 dias', r.total_30, r.compras_30 === 1 ? '1 compra' : `${r.compras_30} compras`],
    ]),
    r.atrasadas ? h('p', { class: 'pn-legenda pn-alerta' }, r.atrasadas === 1 ? '1 compra atrasada.' : `${r.atrasadas} compras atrasadas.`) : null,
    r.consumo_exemplo ? h('p', { class: 'pn-legenda' }, 'As compras vêm do exemplo do Consumo de produtos.') : null,
  ]);
}

async function resumoInvestimentos() {
  const { obj: c, exemplo } = await abrir('investimentos', CHAVES.investimentos, 'Carteira');
  const r = JSON.parse(c.resultado());
  if (r.falta) return cartao('investimentos', 'Investimentos', exemplo, h('p', { class: 'pn-vazio' }, r.falta));
  const maiores = [...r.linhas].sort((a, b) => b.valor - a.valor).slice(0, 4);
  return cartao('investimentos', 'Investimentos', exemplo, [
    numeros([
      ['Aporte do mês', r.aporte_texto, `${r.pct_texto} do salário`],
      ['Em 12 meses', r.ano_texto, 'sem contar o rendimento'],
      r.modo === 'rebalancear' ? ['Carteira depois', r.carteira_depois, `hoje ${r.carteira_agora}`] : ['Fica para o mês', r.resto_texto],
    ]),
    h('ul', { class: 'pn-lista' }, maiores.map((l) => h('li', null,
      h('span', null, l.nome, h('small', null, ` · ${l.fatia_texto}`)),
      h('b', null, l.valor_texto)))),
    r.aviso ? h('p', { class: 'pn-legenda pn-alerta' }, r.aviso) : null,
  ]);
}

async function resumoCaminho() {
  const m = await motor('caminho');
  const salvo = lerSalvo(CHAVES.caminho);
  let c;
  try { c = salvo ? m.Caminho.carregar(salvo) : new m.Caminho(); } catch (e) { c = new m.Caminho(); }
  const r = JSON.parse(c.calcular(hoje(), lerSalvo(CHAVES.calendario) || '', lerSalvo(CHAVES.cosmeticos) || '', lerSalvo(CHAVES.investimentos) || '', lerSalvo(CHAVES.receitas) || '', lerSalvo(CHAVES.fora) || ''));
  c.free();
  const feitas = r.etapas.filter((e) => e.feito).length;
  const proxima = r.etapas.find((e) => !e.feito);
  return cartao('caminho', 'Caminho das finanças', false, [
    numeros([
      ['Etapas', `${feitas} de ${r.etapas.length}`, proxima ? `próxima: ${proxima.titulo}` : 'tudo em dia'],
      ['Investir', r.investir.valor_texto, r.investir.reduzido ? `reduzido (planejado ${r.investir.planejado_texto})` : r.investir.pct_texto],
      ['Para o Hit Delights', r.hit_texto, r.periodo.rotulo],
    ]),
    r.alerta ? h('p', { class: `pn-legenda${r.falta > 0 ? ' pn-alerta' : ''}` }, r.alerta) : null,
  ]);
}

async function resumoFora() {
  const { obj: f, exemplo } = await abrir('fora', CHAVES.fora, 'Fora');
  const r = JSON.parse(f.resultado(lerSalvo(CHAVES.receitas) || ''));
  const c = r.comparacao;
  const parte = ['pp-cosmeticos-tela', 'fora'];
  if (!f.total_itens()) return cartao('cosmeticos', 'Comer fora', exemplo, h('p', { class: 'pn-vazio' }, 'Nenhum gasto comendo fora cadastrado.'), parte);
  return cartao('cosmeticos', 'Comer fora', exemplo, [
    numeros([
      ['Do bolso por mês', r.total_texto, r.totais.vale ? `já sem ${r.vale_texto} do vale` : 'sem vale'],
      ['Rotina', r.rotina_texto, 'gasto corrente'],
      ['Lazer', r.lazer_texto, 'opcional'],
    ]),
    c && c.economia_semana > 0 ? h('p', { class: 'pn-legenda' }, c.texto) : null,
  ], parte);
}

/* ---------- Para onde vai o dinheiro ----------
   Quatro jeitos de ver o mesmo período (cascata, por categoria, saldo dia a dia e a referência
   50/30/20), os insights e o que falta preencher. Os números vêm prontos do núcleo do Caminho
   (rust/caminho/src/destinos.rs): aqui só se desenha. Cada visão tem a sua tabela. */
const VISOES = [['cascata', 'Cascata'], ['categorias', 'Por categoria'], ['saldo', 'Dia a dia'], ['regra', '50/30/20']];
const CHAVE_VISAO = 'pp-painel-visao';
const GRUPOS = [['inv', '1º Investir'], ['cor', '2º Gastos correntes'], ['laz', '3º Lazer comendo fora'], ['hit', '3º Sobra para os objetivos']];
const ETAPA_ABA = { renda: ['calendario'], investir: ['investimentos'], contas: ['cosmeticos', 'contas'], fora: ['cosmeticos', 'fora'], recompras: ['cosmeticos', 'produtos'], casa: ['receitas'] };
const ICONES = {
  atencao: ['Atenção', '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17.5v.01"/>'],
  bom: ['Bom', '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16 10"/>'],
  info: ['Saiba', '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>'],
};
let visao = (() => { try { return localStorage.getItem(CHAVE_VISAO) || 'cascata'; } catch (e) { return 'cascata'; } })();
let comTabela = false;
const NS = 'http://www.w3.org/2000/svg';
function s(tag, attrs, ...filhos) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null && v !== false) n.setAttribute(k, v);
  for (const f of filhos.flat()) if (f != null && f !== false) n.append(f.nodeType ? f : document.createTextNode(String(f)));
  return n;
}
const sinal = (v) => (v < 0 ? `− ${moeda(-v / 100)}` : moeda(v / 100));

/** Balão de detalhes: mostra o valor em destaque e o rótulo depois (hover e foco). */
function ligarDica(caixa, alvo, linhas) {
  const dica = caixa.querySelector('.pn-dica');
  const mostrar = (ev) => {
    const itens = typeof linhas === 'function' ? linhas(ev) : linhas;
    if (!itens) return;
    dica.replaceChildren(...itens.map(([valor, rotulo, grupo]) => h('div', { class: 'pn-dica-linha' },
      grupo ? h('i', { class: `pn-chave ${grupo}`, 'aria-hidden': 'true' }) : null, h('strong', null, valor), rotulo ? h('span', null, rotulo) : null)));
    dica.hidden = false;
    const c = caixa.getBoundingClientRect();
    const r = itens.pos || (ev && ev.type && ev.type.startsWith('pointer') ? { x: ev.clientX, y: ev.clientY } : (() => { const b = alvo.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top }; })());
    const larg = dica.offsetWidth;
    dica.style.left = `${Math.min(Math.max(r.x - c.left - larg / 2, 0), c.width - larg)}px`;
    dica.style.top = `${Math.max(r.y - c.top - dica.offsetHeight - 12, 0)}px`;
  };
  const esconder = () => { dica.hidden = true; };
  alvo.addEventListener('pointermove', mostrar);
  alvo.addEventListener('pointerleave', esconder);
  alvo.addEventListener('focus', mostrar);
  alvo.addEventListener('blur', esconder);
}

/** Uma linha de barra horizontal: nome | trilho com a barra | valor. */
function linhaBarra(caixa, { nome, detalhe, grupo, de, ate, escala, valor, dica, aria }) {
  const [min, max] = escala;
  const p = (v) => ((v - min) / (max - min)) * 100;
  const esq = p(Math.min(de, ate));
  const larg = Math.max(p(Math.max(de, ate)) - esq, ate !== de ? 0.6 : 0);
  const barra = h('span', { class: `pn-b ${grupo}`, style: `left:${esq.toFixed(2)}%;width:${larg.toFixed(2)}%` });
  const linha = h('div', { class: 'pn-linha-barra', tabindex: '0', role: 'listitem', 'aria-label': aria },
    h('span', { class: 'pn-b-nome' }, nome, detalhe ? h('small', null, detalhe) : null),
    h('span', { class: 'pn-b-trilho' }, min < 0 ? h('span', { class: 'pn-b-zero', style: `left:${p(0).toFixed(2)}%` }) : null, barra),
    h('b', { class: 'pn-b-valor' }, valor));
  ligarDica(caixa, linha, dica);
  return linha;
}

function tabela(cabeca, linhas, legenda) {
  return h('div', { class: 'pn-tabela' }, h('table', null,
    legenda ? h('caption', null, legenda) : null,
    h('thead', null, h('tr', null, cabeca.map((c, i) => h('th', { scope: 'col', class: i ? 'num' : null }, c)))),
    h('tbody', null, linhas.map((l) => h('tr', null, l.map((c, i) => (i ? h('td', { class: typeof c === 'string' && /\d/.test(c) ? 'num' : null }, c) : h('th', { scope: 'row' }, c))))))));
}

function visaoCascata(caixa, x) {
  const passos = x.cascata.filter((d) => d.id === 'renda' || d.valor !== 0);
  const fim = x.cascata[x.cascata.length - 1].depois;
  const escala = [Math.min(0, ...x.cascata.map((d) => d.depois)), x.cascata[0].depois];
  const GR = { renda: 'ent', investir: 'inv', correntes: 'cor', lazer: 'laz' };
  if (comTabela) {
    return tabela(['Etapa', 'Valor', 'Fica'], [
      ...passos.map((d) => [d.nome, d.id === 'renda' ? d.valor_texto : `− ${d.valor_texto}`, d.depois_texto]),
      [fim < 0 ? 'Falta' : 'Sobra para os objetivos', sinal(fim), ''],
    ], 'Cascata do período');
  }
  return h('div', { class: 'pn-barras', role: 'list', 'aria-label': 'Cascata do período: do que entra até a sobra' },
    passos.map((d) => {
      const antes = d.depois - d.valor;
      const ent = d.id === 'renda';
      return linhaBarra(caixa, {
        nome: d.nome, grupo: GR[d.id], de: ent ? 0 : antes, ate: d.depois, escala,
        valor: ent ? d.valor_texto : `− ${d.valor_texto}`,
        aria: `${d.nome}: ${ent ? '' : 'menos '}${d.valor_texto}; fica ${d.depois_texto}`,
        dica: [[ent ? d.valor_texto : `− ${d.valor_texto}`, d.nome, GR[d.id]], [d.depois_texto, 'fica depois']],
      });
    }),
    linhaBarra(caixa, {
      nome: fim < 0 ? 'Falta' : 'Sobra para os objetivos', grupo: fim < 0 ? 'falta' : 'hit', de: 0, ate: fim, escala,
      valor: sinal(fim), aria: `${fim < 0 ? 'Falta' : 'Sobra'}: ${sinal(fim)}`,
      dica: [[sinal(fim), fim < 0 ? 'falta para os gastos correntes' : 'vai para o Hit Delights', fim < 0 ? 'falta' : 'hit']],
    }));
}

function visaoCategorias(caixa, x) {
  if (comTabela) {
    return tabela(['Destino', 'Grupo', 'Valor', '% da renda'],
      x.fatias.map((f) => [f.nome, GRUPOS.find((g) => g[0] === f.grupo)[1], f.valor_texto, f.pct_texto || '—']), 'Para onde vai, por categoria');
  }
  const max = Math.max(...x.fatias.map((f) => f.valor));
  return h('div', { class: 'pn-grupos' }, GRUPOS.map(([g, nomeGrupo]) => {
    const fs = x.fatias.filter((f) => f.grupo === g);
    if (!fs.length) return null;
    const total = fs.reduce((t, f) => t + f.valor, 0);
    return h('div', { class: 'pn-grupo' },
      h('p', { class: 'pn-grupo-nome' }, h('i', { class: `pn-chave-caixa ${g}`, 'aria-hidden': 'true' }), nomeGrupo,
        fs.length > 1 ? h('small', null, ` · ${moeda(total / 100)}`) : null),
      h('div', { class: 'pn-barras', role: 'list', 'aria-label': nomeGrupo }, fs.map((f) => linhaBarra(caixa, {
        nome: f.nome, detalhe: f.detalhe, grupo: g, de: 0, ate: f.valor, escala: [0, max], valor: f.valor_texto,
        aria: `${f.nome}: ${f.valor_texto}${f.pct_texto ? `, ${f.pct_texto} da renda` : ''}`,
        dica: [[f.valor_texto, f.nome, g], f.pct_texto ? [f.pct_texto, 'da renda'] : null].filter(Boolean),
      }))));
  }));
}

function visaoSaldo(caixa, x) {
  if (comTabela) {
    return tabela(['Dia', 'Saldo', 'Movimentos'], x.saldo.map((p) => [p.data, p.saldo_texto, p.eventos.join(' · ') || '—']), 'Saldo dia a dia');
  }
  const area = h('div', { class: 'pn-saldo' });
  const desenhar = () => {
    const W = Math.max(area.clientWidth, 280);
    const H = W < 500 ? 200 : 240;
    const m = { e: W < 500 ? 56 : 72, d: 14, t: 18, b: 26 };
    const n = x.saldo.length;
    const vs = x.saldo.map((p) => p.saldo);
    const lo = Math.min(0, ...vs);
    const hi = Math.max(0, ...vs) || 1;
    const X = (i) => m.e + (i * (W - m.e - m.d)) / Math.max(n - 1, 1);
    const Y = (v) => m.t + ((hi - v) * (H - m.t - m.b)) / (hi - lo || 1);
    // eixo: 0, o topo e (se houver) o fundo, arredondados
    const passo = (() => { const bruto = (hi - lo) / 3; const p10 = 10 ** Math.floor(Math.log10(bruto)); return [1, 2, 5, 10].map((k) => k * p10).find((k) => k >= bruto); })();
    const ticks = [];
    for (let v = Math.ceil(lo / passo) * passo; v <= hi; v += passo) ticks.push(v);
    const curto = (v) => (Math.abs(v) >= 100000 ? `${v < 0 ? '−' : ''}R$ ${(Math.abs(v) / 100000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : sinal(v).replace(',00', ''));
    const linhaD = vs.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('');
    const imin = vs.indexOf(Math.min(...vs));
    const eventos = x.saldo.map((p, i) => (p.eventos.length ? i : null)).filter((i) => i != null);
    // datas no eixo: a primeira, a última e uma por semana, sem encostar (no celular, menos)
    // a primeira é ancorada à esquerda e a última à direita: perto delas precisa de mais espaço
    const rotulosX = [0];
    for (let i = 7; i < n - 1; i += 7) {
      const ant = rotulosX[rotulosX.length - 1];
      if (X(i) - X(ant) >= (ant === 0 ? 58 : 44) && X(n - 1) - X(i) >= 58) rotulosX.push(i);
    }
    rotulosX.push(n - 1);
    const cruz = s('line', { class: 'pn-cruz', y1: m.t, y2: H - m.b, hidden: '' });
    const ponto = s('circle', { class: 'pn-ponto-ativo', r: 5, hidden: '' });
    const svg = s('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'pn-saldo-svg', tabindex: '0', role: 'img',
      'aria-label': `Saldo dia a dia de ${x.saldo[0].data} a ${x.saldo[n - 1].data}: começa em ${x.saldo[0].saldo_texto}, o menor é ${x.saldo_min_texto} em ${x.saldo_min_data} e termina em ${x.saldo[n - 1].saldo_texto}. Use as setas para andar pelos dias.` },
      ticks.map((v) => s('g', null,
        s('line', { class: v === 0 ? 'pn-eixo-zero' : 'pn-grade', x1: m.e, x2: W - m.d, y1: Y(v), y2: Y(v) }),
        s('text', { class: 'pn-eixo-txt', x: m.e - 8, y: Y(v) + 4, 'text-anchor': 'end' }, curto(v)))),
      rotulosX.map((i) => s('text', { class: 'pn-eixo-txt', x: X(i), y: H - 6, 'text-anchor': i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle' }, x.saldo[i].data)),
      s('path', { class: 'pn-area', d: `${linhaD}L${X(n - 1).toFixed(1)},${Y(0).toFixed(1)}L${X(0).toFixed(1)},${Y(0).toFixed(1)}Z` }),
      s('path', { class: 'pn-linha', d: linhaD }),
      eventos.map((i) => s('circle', { class: 'pn-evento', cx: X(i), cy: Y(vs[i]), r: 4 })),
      s('text', { class: 'pn-rotulo-min', x: Math.min(Math.max(X(imin), m.e + 40), W - m.d - 40), y: Math.min(Y(vs[imin]) + 18, H - m.b - 4), 'text-anchor': 'middle' }, `menor: ${x.saldo_min_texto}`),
      cruz, ponto);
    let atual = null;
    const ir = (i) => {
      atual = Math.max(0, Math.min(n - 1, i));
      cruz.setAttribute('x1', X(atual)); cruz.setAttribute('x2', X(atual)); cruz.removeAttribute('hidden');
      ponto.setAttribute('cx', X(atual)); ponto.setAttribute('cy', Y(vs[atual])); ponto.removeAttribute('hidden');
    };
    const sair = () => { cruz.setAttribute('hidden', ''); ponto.setAttribute('hidden', ''); };
    const linhasDica = () => {
      if (atual == null) return null;
      const p = x.saldo[atual];
      return [[p.saldo_texto, `saldo em ${p.data}`], ...p.eventos.map((e) => [e, ''])];
    };
    svg.addEventListener('pointermove', (ev) => { const b = svg.getBoundingClientRect(); ir(Math.round(((ev.clientX - b.left - m.e) / (W - m.e - m.d)) * (n - 1))); });
    svg.addEventListener('pointerleave', sair);
    svg.addEventListener('keydown', (ev) => {
      const d = { ArrowRight: 1, ArrowLeft: -1, Home: -n, End: n }[ev.key];
      if (d == null) return;
      ev.preventDefault(); ir((atual ?? -1) + d); svg.dispatchEvent(new FocusEvent('focus'));
    });
    svg.addEventListener('focus', () => { if (atual == null) ir(0); });
    svg.addEventListener('blur', sair);
    ligarDica(caixa, svg, (ev) => {
      if (ev && ev.type === 'focus' && atual != null) {
        // no teclado o balão acompanha o ponto
        const b = svg.getBoundingClientRect();
        return Object.assign(linhasDica() || [], { pos: { x: b.left + X(atual), y: b.top + Y(vs[atual]) } });
      }
      return linhasDica();
    });
    area.replaceChildren(svg);
  };
  // redesenha quando a largura muda (a altura do gráfico é fixa)
  let largura = 0;
  if (window.ResizeObserver) new ResizeObserver(() => { if (area.clientWidth && area.clientWidth !== largura) { largura = area.clientWidth; desenhar(); } }).observe(area);
  else requestAnimationFrame(desenhar);
  return h('div', null, area,
    h('p', { class: 'pn-nota' }, 'Estimativa: os pagamentos e as recompras entram no dia em que caem, o investimento sai no primeiro pagamento e o resto dos gastos sai por igual a cada dia.'));
}

function visaoRegra(caixa, x) {
  const GR = { necessidades: 'cor', desejos: 'hit', investir: 'inv' };
  if (comTabela) {
    return tabela(['Parte', 'Inclui', 'Valor', '% da renda', 'Referência'], x.regra.map((g) => [g.nome, g.inclui, g.valor_texto, g.pct_texto, `${g.referencia}%`]), 'Comparação com 50/30/20');
  }
  return h('div', null,
    h('div', { class: 'pn-barras', role: 'list', 'aria-label': 'Comparação com a referência 50/30/20' }, x.regra.map((g) => {
      const linha = linhaBarra(caixa, {
        nome: g.nome, detalhe: g.inclui, grupo: GR[g.id], de: 0, ate: Math.min(g.pct, 100), escala: [0, 100], valor: g.pct_texto,
        aria: `${g.nome} (${g.inclui}): ${g.pct_texto} da renda, ${g.valor_texto}. Referência ${g.referencia}%: ${g.detalhe}.`,
        dica: [[g.pct_texto, `da renda · ${g.valor_texto}`, GR[g.id]], [`${g.referencia}%`, `referência · ${g.detalhe}`]],
      });
      linha.querySelector('.pn-b-trilho').append(h('span', { class: 'pn-ref', style: `left:${g.referencia}%`, title: `Referência: ${g.referencia}%` }, h('span', null, `${g.referencia}%`)));
      linha.append(h('small', { class: 'pn-b-extra' }, g.detalhe));
      return linha;
    })),
    h('p', { class: 'pn-nota' }, 'A linha tracejada marca a referência 50/30/20 (necessidades, desejos e investir). É um ponto de partida comum, não uma regra obrigatória.'));
}

const VISAO_DESENHO = { cascata: visaoCascata, categorias: visaoCategorias, saldo: visaoSaldo, regra: visaoRegra };

function irEtapa(etapa) {
  const [aba, tela] = ETAPA_ABA[etapa] || ['caminho'];
  if (tela) { try { localStorage.setItem('pp-cosmeticos-tela', tela); } catch (e) { /* nada */ } }
  irPara(aba, true);
}

function montarDestinos(r) {
  const x = r.destinos;
  const pode = { cascata: x.tem_renda, categorias: x.fatias.length > 0, saldo: x.saldo.length > 1, regra: x.tem_renda };
  const porque = { cascata: 'Cadastre quanto entra no Calendário', categorias: 'Cadastre um gasto ou investimento', saldo: 'Cadastre os dias de pagamento com o valor', regra: 'Cadastre quanto entra no Calendário' };
  if (!pode[visao]) visao = VISOES.map((v) => v[0]).find((v) => pode[v]) || visao;
  const caixa = h('section', { class: 'pn-destinos', 'aria-labelledby': 'pn-destinos-titulo' });
  const grafico = h('div', { class: 'pn-grafico', id: 'pn-grafico', role: 'tabpanel', 'aria-labelledby': `pn-visao-${visao}` });
  const algum = Object.values(pode).some(Boolean);
  const trocar = (v) => {
    visao = v;
    try { localStorage.setItem(CHAVE_VISAO, v); } catch (e) { /* nada */ }
    caixa.querySelectorAll('.pn-visoes button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.visao === v)));
    grafico.setAttribute('aria-labelledby', `pn-visao-${v}`);
    grafico.replaceChildren(VISAO_DESENHO[v](caixa, x));
  };
  const botaoTabela = h('button', { type: 'button', class: 'pn-tabela-bt', 'aria-pressed': String(comTabela), onclick: () => {
    comTabela = !comTabela; botaoTabela.setAttribute('aria-pressed', String(comTabela)); botaoTabela.textContent = comTabela ? 'Ver gráfico' : 'Ver tabela'; trocar(visao);
  } }, comTabela ? 'Ver gráfico' : 'Ver tabela');

  const insights = x.insights.map((i) => h('li', { class: `pn-insight ${i.tipo}` },
    h('span', { class: 'pn-insight-selo' },
      (() => { const v = s('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }); v.innerHTML = ICONES[i.tipo][1]; return v; })(),
      ICONES[i.tipo][0]),
    h('div', null, h('strong', null, i.titulo), h('p', null, i.texto))));

  caixa.append(...[
    h('div', { class: 'pn-destinos-topo' },
      h('div', null,
        h('h2', { id: 'pn-destinos-titulo' }, 'Para onde vai o dinheiro'),
        h('p', { class: 'pn-ferramenta' }, x.tem_renda ? `${r.periodo.rotulo} · entra ${r.renda_texto}` : 'Aparece conforme você preenche as ferramentas')),
      algum ? h('div', { class: 'pn-visoes-linha' },
        h('div', { class: 'pn-visoes', role: 'tablist', 'aria-label': 'Jeito de ver' }, VISOES.map(([v, nome]) => h('button', {
          type: 'button', role: 'tab', id: `pn-visao-${v}`, 'data-visao': v, 'aria-selected': String(v === visao), 'aria-controls': 'pn-grafico',
          disabled: !pode[v], title: pode[v] ? null : porque[v], onclick: () => trocar(v),
        }, nome))),
        botaoTabela) : null),
    algum ? grafico : h('p', { class: 'pn-vazio' }, 'Nada para mostrar ainda. Comece pelo que entra: com a renda e os gastos preenchidos, aqui aparecem a cascata, cada destino, o saldo dia a dia e a comparação com 50/30/20.'),
    h('div', { class: 'pn-dica', role: 'tooltip', hidden: true }),
    insights.length ? h('div', { class: 'pn-insights-caixa' }, h('h3', null, 'O que os números dizem'), h('ul', { class: 'pn-insights' }, insights)) : null,
    x.faltam.length ? h('div', { class: 'pn-faltam' },
      h('h3', null, 'Para ver mais'),
      h('ul', null, x.faltam.map((f) => h('li', { class: f.opcional ? 'opcional' : null },
        h('span', null, h('b', null, f.texto), f.opcional ? h('small', null, ' (opcional)') : null, h('small', null, ` · libera ${f.libera}`)),
        h('button', { type: 'button', class: 'pn-ir', onclick: () => irEtapa(f.etapa) }, 'Preencher →'))))) : null,
  ].filter(Boolean));
  if (algum) grafico.append(VISAO_DESENHO[visao](caixa, x));
  return caixa;
}

async function resumoDestinos() {
  const m = await motor('caminho');
  const salvo = lerSalvo(CHAVES.caminho);
  let c;
  try { c = salvo ? m.Caminho.carregar(salvo) : new m.Caminho(); } catch (e) { c = new m.Caminho(); }
  const r = JSON.parse(c.calcular(hoje(), lerSalvo(CHAVES.calendario) || '', lerSalvo(CHAVES.cosmeticos) || '', lerSalvo(CHAVES.investimentos) || '', lerSalvo(CHAVES.receitas) || '', lerSalvo(CHAVES.fora) || ''));
  c.free();
  return montarDestinos(r);
}


const RESUMOS = [
  ['caminho', 'Caminho das finanças', resumoCaminho],
  ['calendario', 'Calendário', resumoCalendario],
  ['investimentos', 'Investimentos', resumoInvestimentos],
  ['cosmeticos', 'Contas e consumo', resumoCosmeticos],
  ['cosmeticos', 'Comer fora', resumoFora],
  ['receitas', 'Receitas (opcional)', resumoReceitas],
  ['objetivos', 'Objetivos de compra', resumoObjetivos],
  ['parcelas', 'À vista ou parcelado', resumoParcelas],
];

let desenhando = null;
async function desenharResumo() {
  const alvo = $('pn-resumo');
  if (!alvo) return;
  const vez = (desenhando = {});
  const [destinos, ...cartoes] = await Promise.all([
    resumoDestinos().catch((e) => h('p', { class: 'pn-erro' }, 'Não foi possível calcular para onde vai o dinheiro. ', (e && e.message) || String(e))),
    ...RESUMOS.map(([aba, titulo, f]) => f().catch((e) => erroCartao(aba, titulo, e)))]);
  if (vez !== desenhando) return; // um desenho mais novo já começou
  alvo.replaceChildren(destinos, ...cartoes);
  alvo.setAttribute('aria-busy', 'false');
}

/* ---------- Abas ---------- */
let atual = null;
function irPara(id, rolar) {
  if (id === 'fora') { try { localStorage.setItem('pp-cosmeticos-tela', 'fora'); } catch (e) { /* nada */ } id = 'cosmeticos'; } // a aba antiga do Comer fora
  if (!ABAS.some((a) => a.id === id)) id = PADRAO;
  atual = id;
  for (const a of ABAS) {
    const b = $(`pn-aba-${a.id}`);
    const p = $(`pn-painel-${a.id}`);
    const ativa = a.id === id;
    b.setAttribute('aria-selected', String(ativa));
    b.tabIndex = ativa ? 0 : -1;
    p.hidden = !ativa;
    if (ativa && a.pagina && !p.querySelector('iframe')) {
      p.replaceChildren(h('iframe', { src: `${a.pagina}?embutido=1`, title: a.ferramenta, class: 'pn-quadro' }),
        h('p', { class: 'pn-avulsa' }, h('a', { href: a.pagina }, `Abrir ${a.ferramenta} em página própria`)));
    }
  }
  // Ferramenta aberta: o quadro ocupa o resto da tela e só ele rola (um scroll só, como na
  // página própria da ferramenta, com as abas e barras fixas dela funcionando).
  document.body.classList.toggle('pn-tela-ferramenta', !!ABAS.find((a) => a.id === id).pagina);
  // A faixa de abas rola para o lado no celular: mostra a aba ativa.
  const faixa = $('pn-abas');
  const ativo = $(`pn-aba-${id}`);
  if (faixa && ativo && faixa.scrollWidth > faixa.clientWidth) {
    const l = ativo.offsetLeft - faixa.offsetLeft;
    if (l < faixa.scrollLeft || l + ativo.offsetWidth > faixa.scrollLeft + faixa.clientWidth) faixa.scrollLeft = l - (faixa.clientWidth - ativo.offsetWidth) / 2;
  }
  if (id === 'resumo') desenharResumo();
  const hash = id === PADRAO ? '' : `#${id}`;
  if (location.hash !== hash) history.replaceState(null, '', hash || location.pathname + location.search);
  if (rolar) {
    const abas = $('pn-abas');
    if (abas.getBoundingClientRect().top > 1 || !ABAS.find((a) => a.id === id).pagina) abas.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
}

/* ---------- Modo foco (primeiro uso) ----------
   Enquanto a pessoa segue o Caminho pela primeira vez, as abas somem: a barra da trilha, dentro
   de cada ferramenta, é a única navegação. Volta ao normal ao concluir o primeiro caminho,
   ao sair da trilha ou pelo botão "Mostrar todas as abas". */
const CHAVE_PASSO = 'pp-caminho-passo';
function lerPassoPainel() {
  try { return JSON.parse(localStorage.getItem(CHAVE_PASSO) || '{}') || {}; } catch (e) { return {}; }
}
function gravarPassoPainel(p) {
  try { localStorage.setItem(CHAVE_PASSO, JSON.stringify({ ...lerPassoPainel(), ...p })); } catch (e) { /* nada */ }
}
function focar() {
  const p = lerPassoPainel();
  const ligado = !!p.ativo && !p.concluido && !p.livre;
  document.body.classList.toggle('pn-em-foco', ligado);
  const aviso = $('pn-foco');
  if (aviso) aviso.hidden = !ligado;
}

function iniciar() {
  const abas = h('div', { class: 'pn-abas', id: 'pn-abas', role: 'tablist', 'aria-label': 'Ferramentas do painel' },
    ABAS.map((a) => h('button', {
      type: 'button', role: 'tab', id: `pn-aba-${a.id}`, 'aria-controls': `pn-painel-${a.id}`, 'aria-selected': 'false',
      onclick: () => irPara(a.id, true),
    }, a.nome)));
  // setas do teclado entre as abas
  abas.addEventListener('keydown', (e) => {
    const k = ABAS.findIndex((a) => a.id === atual);
    const prox = e.key === 'ArrowRight' ? k + 1 : e.key === 'ArrowLeft' ? k - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? ABAS.length - 1 : null;
    if (prox == null) return;
    e.preventDefault();
    const a = ABAS[(prox + ABAS.length) % ABAS.length];
    irPara(a.id);
    $(`pn-aba-${a.id}`).focus();
  });
  const paineis = ABAS.map((a) => h('section', {
    id: `pn-painel-${a.id}`, role: 'tabpanel', 'aria-labelledby': `pn-aba-${a.id}`, class: a.pagina ? 'pn-painel-ferramenta' : 'pn-painel-resumo', hidden: true,
  }, a.pagina ? null : h('div', { class: 'pn-resumo', id: 'pn-resumo', 'aria-busy': 'true' }, h('p', { class: 'mudo' }, 'Calculando o resumo…'))));
  const foco = h('div', { class: 'pn-foco', id: 'pn-foco', role: 'status' },
    h('p', null, h('b', null, 'Primeira vez: '), 'siga as etapas pela barra do Caminho, no topo de cada ferramenta. As abas aparecem quando você concluir o primeiro caminho.'),
    h('button', { type: 'button', class: 'bt-leve', onclick: () => { gravarPassoPainel({ livre: true }); focar(); } }, 'Mostrar todas as abas'));
  $('pn-app').replaceChildren(foco, abas, ...paineis);
  focar();

  irPara(location.hash.slice(1) || PADRAO);
  window.addEventListener('hashchange', () => irPara(location.hash.slice(1) || PADRAO, true));

  // As ferramentas nas abas salvam no localStorage; o resumo acompanha.
  let espera = null;
  window.addEventListener('storage', (e) => {
    if (e.key === CHAVE_PASSO) focar();
    if (atual !== 'resumo' || !Object.values(CHAVES).includes(e.key)) return;
    clearTimeout(espera);
    espera = setTimeout(desenharResumo, 300);
  });
}

iniciar();
