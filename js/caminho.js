/* Polypus · Caminho das finanças — tela.
   A cascata (investir primeiro → gastos correntes → opcionais), o período, a redução do
   investimento, a reserva e a rotina ficam no núcleo em Rust (rust/caminho, compilado para
   wasm/). Este arquivo desenha a tela, lê o que as outras ferramentas salvaram no localStorage
   e, só quando a pessoa clica, grava nelas (aporte no Divisor, sobra na verba do Hit Delights). */
import init, { Caminho, caminho_registrar_aporte, caminho_salario_no_divisor, caminho_pct_no_divisor } from '../wasm/caminho.js';
import { ESTACOES, estacao, indice, situacao, pendente as primeiraPendente, irEstacao, lerPasso, gravarPasso, primeiraVisita, CHAVE_PASSO } from './caminho-trilha.js';

const CHAVE = 'pp-caminho-v1';
const CH = {
  calendario: 'pp-calendario-v1',
  consumo: 'pp-cosmeticos-v1',
  investimentos: 'pp-investimentos-v1',
  receitas: 'pp-receitas-v1',
  fora: 'pp-fora-v1',
  verba: 'pp-verba-v1',
};
/* Link para uma ferramenta fora da trilha (aba do Painel e página própria). */
const FERRAMENTAS = {
  parcelas: ['parcelas', 'parcelas.html', 'À vista ou parcelado?'],
};

const raiz = document.getElementById('cm-app');
let cm;
let r = null;
let aberta = null; // etapa aberta (id de ESTACOES)
let desfazer = null;

/* ---------- Ajudantes ---------- */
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
const gravar = (chave, texto) => { try { localStorage.setItem(chave, texto); return true; } catch (e) { return false; } };
const guardar = () => gravar(CHAVE, cm.exportar());
function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const dentroDoPainel = (() => { try { return window.parent !== window && /painel\.html/.test(window.parent.location.pathname); } catch (e) { return false; } })();
const naPagina = (id) => estacao(id)?.pagina === 'caminho.html';

function abrir(qual) {
  const [aba, pagina, nome] = FERRAMENTAS[qual];
  return h('a', {
    class: 'cm-abrir', href: dentroDoPainel ? `painel.html#${aba}` : pagina, target: dentroDoPainel ? '_top' : null,
    onclick: dentroDoPainel ? (e) => { e.preventDefault(); window.parent.location.hash = aba; } : null,
  }, `Abrir ${nome} →`);
}

/* ---------- Cálculo ---------- */
function calcular() {
  r = JSON.parse(cm.calcular(hoje(), ler(CH.calendario), ler(CH.consumo), ler(CH.investimentos), ler(CH.receitas), ler(CH.fora)));
  return r;
}

/* ---------- Resumo do período (coluna da direita / topo no celular) ---------- */
function desenharResumo() {
  const total = Math.max(r.renda, r.investir.valor + r.correntes);
  const seg = (classe, valor, rotulo) => (valor > 0 ? h('i', { class: classe, style: `flex-grow:${valor}`, title: rotulo }) : null);
  const linha = (classe, rotulo, valor, detalhe) => h('div', { class: `cm-linha ${classe}` },
    h('span', { class: 'cm-ponto', 'aria-hidden': 'true' }), h('span', null, rotulo, detalhe ? h('small', null, detalhe) : null), h('b', null, valor));
  por($('cm-resumo'),
    h('p', { class: 'cm-rotulo' }, 'Seu período'),
    h('p', { class: 'cm-periodo' }, r.periodo.rotulo),
    h('div', { class: 'cm-entra' }, h('span', null, 'Entra'), h('strong', null, r.renda_texto)),
    total > 0 ? h('div', { class: 'cm-barra', role: 'img', 'aria-label': `Investir ${r.investir.valor_texto}, gastos correntes ${r.correntes_texto}, lazer ${r.lazer_texto}, Hit Delights ${r.hit_texto}` },
      seg('inv', r.investir.valor, 'Investir'), seg('cor', Math.min(r.correntes, Math.max(0, r.renda - r.investir.valor)), 'Gastos correntes'),
      seg('laz', r.lazer, 'Lazer'), seg('hit', r.hit, 'Hit Delights'), seg('falta', r.falta, 'Falta')) : null,
    h('div', { class: 'cm-linhas' },
      linha('inv', '1º Investir', r.investir.valor_texto, r.investir.reduzido ? `planejado ${r.investir.planejado_texto}` : r.investir.pct_texto),
      linha('cor', '2º Gastos correntes', r.correntes_texto),
      linha('laz', '3º Lazer comendo fora', r.lazer_texto),
      linha('hit', '3º Hit Delights', r.hit_texto),
      r.falta > 0 ? linha('falta', 'Falta', `− ${fmt(r.falta)}`) : null),
    h('p', { class: 'cm-compacto' }, `Investir ${r.investir.valor_texto} · Correntes ${r.correntes_texto} · Hit Delights ${r.hit_texto}${r.falta > 0 ? ` · falta ${fmt(r.falta)}` : ''}`),
    r.alerta ? h('p', { class: `cm-alerta${r.falta > 0 ? ' grave' : ''}`, role: 'status' }, r.alerta) : null,
    h('p', { class: `cm-reserva${r.reserva.completa ? ' ok' : ''}` }, h('b', null, 'Reserva de emergência: '), r.reserva.classe_existe && r.correntes > 0 ? `${r.reserva.meses_texto} de ${r.reserva.meta} meses` : '—'));
}
const fmt = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/* ---------- Etapas ----------
   Cada etapa é feita numa ferramenta (o botão "Fazer no …" liga a trilha e leva até lá, onde
   uma barra mostra a etapa e a próxima). Só o fechamento é feito aqui mesmo; as contas fixas
   ficam no Consumo de produtos (os dados continuam na chave do Caminho). */
function abrirEtapa(id, rolar) {
  aberta = id;
  desenharEtapas();
  if (rolar) $('cm-trilha')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  $(`cm-ponto-${id}`)?.focus({ preventScroll: true });
}

/* ---------- A trilha: círculos ligados por uma linha ondulada ----------
   Só os círculos aparecem; o nome de cada etapa surge num balão ao passar o mouse (ou focar).
   Clicar abre a etapa embaixo da trilha. No computador as 8 etapas ficam numa fileira; em telas
   estreitas a trilha faz uma curva: 4 numa fileira e 4 voltando na de baixo. */
const ONDA = [0, -14, 10, -18, 6, -12, 14, -6]; // sobe e desce como um caminho desenhado à mão
function desenharEtapas() {
  const lista = $('cm-etapas');
  if (!aberta) aberta = (primeiraPendente(r) || ESTACOES[0]).id;
  const e = estacao(aberta);
  const k = indice(aberta);
  const s = situacao(r, aberta);

  const pontos = ESTACOES.map((x, i) => {
    const st = situacao(r, x.id);
    const atual = x.id === aberta;
    const b = h('button', {
      type: 'button', class: `cm-ponto-etapa${st.feito ? ' feita' : ''}${atual ? ' atual' : ''}${x.opcional ? ' opcional' : ''}`, id: `cm-ponto-${x.id}`, 'data-etapa': x.id,
      'aria-label': `${i + 1}. ${x.titulo}${x.opcional ? ' (opcional)' : ''}: ${rotuloEtapa(x, st)}${st.feito ? ' (feito)' : ''}`,
      'aria-current': atual ? 'step' : null, 'aria-controls': 'cm-passo', 'aria-describedby': 'cm-balao',
      onclick: () => abrirEtapa(x.id, false),
    }, st.feito && !atual ? '✓' : String(i + 1));
    b.addEventListener('pointerenter', () => mostrarBalao(x.id));
    b.addEventListener('pointerleave', () => { if (document.activeElement !== b) esconderBalao(); });
    b.addEventListener('focus', () => mostrarBalao(x.id));
    b.addEventListener('blur', esconderBalao);
    return h('li', null, b);
  });
  const trilha = h('nav', { class: 'cm-trilha', id: 'cm-trilha', 'aria-label': 'Etapas do caminho' },
    (() => { const v = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); v.setAttribute('class', 'cm-trilha-linhas'); v.setAttribute('aria-hidden', 'true'); v.id = 'cm-trilha-linhas'; return v; })(),
    h('ol', { class: 'cm-trilha-pontos' }, pontos),
    h('div', { class: 'cm-balao', id: 'cm-balao', role: 'tooltip', hidden: true }));
  trilha.addEventListener('keydown', (ev) => {
    const d = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    const alvo = ev.target.closest('.cm-ponto-etapa');
    if (!alvo) return;
    ev.preventDefault();
    const prox = ESTACOES[(indice(alvo.dataset.etapa) + d + ESTACOES.length) % ESTACOES.length];
    $(`cm-ponto-${prox.id}`)?.focus();
  });

  const passo = h('section', { class: `cm-passo${s.feito ? ' feita' : ''}`, id: 'cm-passo', 'data-etapa': e.id, 'aria-labelledby': 'cm-passo-titulo' },
    h('div', { class: 'cm-passo-topo' },
      h('p', { class: 'cm-grupo' }, `Etapa ${k + 1} de ${ESTACOES.length} · ${e.grupo}`),
      h('h2', { id: 'cm-passo-titulo' }, e.titulo, s.feito ? h('span', { class: 'cm-estado' }, 'feito') : null),
      h('p', { class: 'cm-passo-onde', id: 'cm-passo-onde' }, rotuloEtapa(e, s))),
    h('div', { class: 'cm-corpo', id: `cm-corpo-${e.id}` }, corpo(e.id), proxima(e.id)));

  por(lista, trilha, passo);
  posicionarTrilha();
}

const rotuloEtapa = (e, st) => `${naPagina(e.id) ? 'Aqui no Caminho' : e.ferramenta} · ${st.valor || ''}`;

/** Coloca os círculos e desenha a linha, com as medidas reais da caixa. */
const posTrilha = {};
function posicionarTrilha() {
  const caixa = $('cm-trilha');
  if (!caixa || !r) return;
  const w = caixa.clientWidth;
  if (!w) return;
  const estreita = w < 560;
  const cols = estreita ? 4 : ESTACOES.length;
  const raio = estreita ? 23 : 24;
  const margem = raio + (estreita ? 34 : 14);
  const passoX = (w - 2 * margem) / (cols - 1);
  const fileira = estreita ? 104 : 0;
  const topo = 58;
  ESTACOES.forEach((e, i) => {
    const linha = Math.floor(i / cols);
    let c = i % cols;
    if (linha % 2) c = cols - 1 - c; // a fileira de baixo volta (serpentina)
    const x = margem + c * passoX;
    const y = topo + linha * fileira + ONDA[i] * (estreita ? 0.6 : 1);
    posTrilha[e.id] = { x, y, raio };
    const b = $(`cm-ponto-${e.id}`);
    if (b) { b.style.left = `${x}px`; b.style.top = `${y}px`; }
  });
  const altura = topo + (Math.ceil(ESTACOES.length / cols) - 1) * fileira + 44;
  caixa.style.height = `${altura}px`;
  const svg = $('cm-trilha-linhas');
  svg.setAttribute('viewBox', `0 0 ${w} ${altura}`);
  svg.setAttribute('width', w); svg.setAttribute('height', altura);
  const NS = 'http://www.w3.org/2000/svg';
  svg.replaceChildren();
  for (let i = 0; i < ESTACOES.length - 1; i++) {
    const a = posTrilha[ESTACOES[i].id];
    const b = posTrilha[ESTACOES[i + 1].id];
    let d;
    if (Math.abs(a.y - b.y) > 60) {
      // virada para a fileira de baixo: uma curva por fora
      const lado = a.x > w / 2 ? 1 : -1;
      const ext = lado * (margem - 6);
      d = `M${a.x},${a.y} C${a.x + ext},${a.y} ${b.x + ext},${b.y} ${b.x},${b.y}`;
    } else {
      const dx = (b.x - a.x) / 2;
      d = `M${a.x},${a.y} C${a.x + dx},${a.y} ${b.x - dx},${b.y} ${b.x},${b.y}`;
    }
    const feito = situacao(r, ESTACOES[i].id).feito;
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    p.setAttribute('class', feito ? 'feita' : '');
    svg.append(p);
  }
}

function mostrarBalao(id) {
  const balao = $('cm-balao');
  const caixa = $('cm-trilha');
  const p = posTrilha[id];
  if (!balao || !p) return;
  const e = estacao(id);
  const st = situacao(r, id);
  por(balao, h('b', null, `${indice(id) + 1}. ${e.titulo}${e.opcional ? ' (opcional)' : ''}`), h('span', null, rotuloEtapa(e, st)), st.feito ? h('small', null, 'feito') : null);
  balao.hidden = false;
  const larg = balao.offsetWidth;
  const x = Math.min(Math.max(p.x, larg / 2 + 4), caixa.clientWidth - larg / 2 - 4);
  balao.style.left = `${x}px`;
  // Em cima do círculo; se não couber (perto do topo da página), embaixo.
  const emCima = caixa.getBoundingClientRect().top + p.y - p.raio - 12 - balao.offsetHeight > 0;
  balao.classList.toggle('embaixo', !emCima);
  balao.style.top = emCima ? `${p.y - p.raio - 10}px` : `${p.y + p.raio + 10}px`;
  balao.style.setProperty('--seta', `${p.x - x}px`);
}
function esconderBalao() { const b = $('cm-balao'); if (b) b.hidden = true; }

/** Botão principal das etapas feitas em outra ferramenta. */
function fazerEm(id) {
  const e = estacao(id);
  return h('button', { type: 'button', class: 'btn cm-fazer', onclick: () => irEstacao(id) }, `Fazer no ${e.ferramenta} →`);
}

function proxima(id) {
  const seg = ESTACOES[indice(id) + 1];
  if (!seg) return null;
  if (naPagina(id)) {
    // Feita aqui: a próxima já abre na ferramenta dela (ou aqui, se também for daqui).
    return h('div', { class: 'cm-proxima' }, h('button', { type: 'button', class: 'btn', onclick: () => (naPagina(seg.id) ? abrirEtapa(seg.id, true) : irEstacao(seg.id)) },
      naPagina(seg.id) ? `Continuar: ${seg.titulo} →` : `Continuar: ${seg.titulo}, no ${seg.ferramenta} →`));
  }
  return h('div', { class: 'cm-proxima' }, h('button', { type: 'button', class: 'bt-leve', onclick: () => abrirEtapa(seg.id, true) }, estacao(id).opcional ? `É opcional. Pular para: ${seg.titulo}` : `Já está pronto? Ver a próxima: ${seg.titulo}`));
}

function corpo(id) {
  switch (id) {
    case 'renda': return etapaRenda();
    case 'investir': return etapaInvestir();
    case 'contas': return etapaContas();
    case 'fora': return etapaParte(id);
    case 'casa': return [...etapaParte(id), h('p', { class: 'cm-total' }, 'Gastos correntes no período: ', h('b', { id: 'cm-correntes-total' }, r.correntes_texto))];
    case 'recompras': return etapaRecompras();
    case 'hit': return etapaOpcionais();
    default: return etapaRotina();
  }
}

const fazerTexto = (id) => h('p', null, estacao(id).fazer);

function etapaRenda() {
  return [
    fazerTexto('renda'),
    r.pagamentos.length
      ? h('ul', { class: 'cm-lista' }, r.pagamentos.map((p) => h('li', null, h('span', null, p.nome, p.data ? h('small', null, ` · próximo em ${p.data}`) : null), h('b', null, p.valor))))
      : h('p', { class: 'cm-vazio' }, 'Nenhum dia de pagamento cadastrado ainda.'),
    r.renda > 0 ? h('p', { class: 'cm-total' }, 'Entra por mês: ', h('b', null, r.renda_texto), h('small', null, ' · conta uma vez por período, mesmo no de 5 semanas')) : null,
    fazerEm('renda'),
  ];
}

function etapaInvestir() {
  const inv = r.investir;
  const reduzir = h('input', { type: 'checkbox', id: 'cm-reduzir', checked: cm.reduzir() });
  reduzir.addEventListener('change', () => { cm.definir_reduzir(reduzir.checked); guardar(); tudo(); });
  const naoSalvo = !ler(CH.investimentos);
  const meta = h('select', { id: 'cm-meta', 'aria-label': 'Meta da reserva em meses', onchange: (e) => { cm.definir_reserva_meses(Number(e.target.value)); guardar(); tudo(); } },
    [3, 6, 9, 12].map((m) => h('option', { value: m, selected: cm.reserva_meses() === m }, `${m} meses`)));
  let classes = [];
  try { classes = (JSON.parse(ler(CH.investimentos) || '{}').classes || []).map((c) => c.nome).filter(Boolean); } catch (e) { /* nada */ }
  const classe = h('select', { id: 'cm-classe', 'aria-label': 'Classe que é a reserva', onchange: (e) => { cm.definir_reserva_classe(e.target.value); guardar(); tudo(); } },
    (classes.includes(cm.reserva_classe()) ? classes : [cm.reserva_classe(), ...classes]).map((n) => h('option', { value: n, selected: n === cm.reserva_classe() }, n)));
  return [
    h('p', null, 'No dia do pagamento, a parte dos investimentos sai antes de tudo. ', estacao('investir').fazer),
    naoSalvo ? h('p', { class: 'cm-vazio' }, 'O Divisor de investimentos ainda não foi usado.') : h('div', { class: 'cm-numeros' },
      h('div', null, h('span', null, 'Planejado'), h('strong', null, inv.planejado_texto), h('small', null, `${inv.pct_texto} de ${r.renda_texto}`)),
      h('div', { class: inv.reduzido ? 'reduzido' : null }, h('span', null, 'Neste período'), h('strong', null, inv.valor_texto), h('small', null, inv.reduzido ? `reduzido em ${inv.reducao_texto}` : 'sem redução'))),
    fazerEm('investir'),
    h('label', { class: 'cm-check' }, reduzir, h('span', null, 'Se não der para pagar os gastos correntes, diminuir o investimento deste período', h('small', null, 'Só o necessário, nunca abaixo de zero. A porcentagem salva no Divisor não muda.'))),
    !cm.reduzir() && r.falta > 0 && r.renda > 0 ? h('button', { type: 'button', class: 'bt-leve', onclick: () => levar(caminho_pct_no_divisor(ler(CH.investimentos), inv.pct_cabe), `Porcentagem do Divisor trocada para ${inv.pct_cabe_texto}.`) }, `Usar ${inv.pct_cabe_texto} no Divisor`) : null,
    inv.salario_difere ? h('button', { type: 'button', class: 'bt-leve', onclick: () => levar(caminho_salario_no_divisor(ler(CH.investimentos), r.renda), 'Renda levada para o salário do Divisor.') }, `Levar a renda (${r.renda_texto}) para o salário do Divisor`) : null,
    h('div', { class: 'cm-reserva-caixa' },
      h('p', null, h('b', null, 'Reserva de emergência. '), 'Ela é uma das classes do Divisor. A meta é medida em meses de gastos correntes.'),
      h('div', { class: 'cm-reserva-campos' }, h('label', null, h('span', null, 'Classe'), classe), h('label', null, h('span', null, 'Meta'), meta)),
      h('p', { class: r.reserva.completa ? 'cm-ok' : null }, r.reserva.texto)),
  ];
}

const parte = (id) => r.partes.find((p) => p.id === id);

function etapaContas() {
  const p = parte('contas');
  const contas = JSON.parse(cm.contas()).filter((c) => c.nome || c.valor);
  return [
    fazerTexto('contas'),
    contas.length ? h('ul', { class: 'cm-lista' }, contas.map((c) => h('li', null, h('span', null, c.nome || 'Conta sem nome'), h('b', null, c.valor ? `R$ ${c.valor}` : '—')))) : h('p', { class: 'cm-vazio' }, 'Nenhuma conta cadastrada ainda.'),
    h('ul', { class: 'cm-dividas', id: 'cm-dividas' }, r.dividas.map((d) => h('li', null, d))),
    h('p', { class: 'cm-total' }, `${p.rotulo}: `, h('b', { id: 'cm-contas-total' }, p.valor_texto), h('small', null, ` · ${p.detalhe}`)),
    fazerEm('contas'),
  ];
}

function etapaParte(id) {
  const p = parte(id);
  return [
    fazerTexto(id),
    h('p', { class: 'cm-total' }, `${p.rotulo}: `, h('b', null, p.valor_texto), h('small', null, ` · ${p.detalhe}`)),
    fazerEm(id),
  ];
}

function etapaRecompras() {
  const p = parte('recompras');
  return [
    fazerTexto('recompras'),
    r.compras.length ? h('ul', { class: 'cm-lista' }, r.compras.map((c) => h('li', null, h('span', null, c.nome, h('small', null, ` · ${c.data}${c.atrasada ? ' · atrasada' : ''}`)), h('b', null, c.preco)))) : null,
    h('p', { class: 'cm-total' }, `${p.rotulo}: `, h('b', null, p.valor_texto), h('small', null, ` · ${p.detalhe}`)),
    fazerEm('recompras'),
  ];
}

function etapaOpcionais() {
  return [
    h('p', null, 'O que sobra depois de investir e pagar os gastos correntes paga primeiro o lazer comendo fora, e o resto vai para os objetivos de compra do Hit Delights.'),
    h('div', { class: 'cm-numeros' },
      h('div', null, h('span', null, 'Sobra'), h('strong', null, r.opcionais_texto)),
      h('div', null, h('span', null, 'Lazer comendo fora'), h('strong', null, r.lazer_texto)),
      h('div', { class: 'destaque' }, h('span', null, 'Para o Hit Delights'), h('strong', null, r.hit_texto))),
    r.lazer_aviso ? h('p', { class: 'cm-alerta' }, r.lazer_aviso) : null,
    h('p', null, 'No Hit Delights a verba é o total guardado: no fechamento do período, o botão “Somar à verba” leva a sobra para lá. Antes de comprar algo parcelado, confira se compensa.'),
    fazerEm('hit'),
    abrir('parcelas'),
  ];
}

/* ---------- Fim do primeiro caminho ----------
   Na primeira vez que chega ao fechamento: o resumo do mês, um lembrete para o próximo
   pagamento e o botão que conclui (acaba o modo foco das ferramentas e do Painel). */
function conclusao() {
  if (lerPasso().concluido) return null;
  const prox = r.pagamentos.find((p) => p.iso);
  const num = (rotulo, valor, classe) => h('div', { class: classe || null }, h('span', null, rotulo), h('strong', null, valor));
  return h('section', { class: 'cm-conclusao', 'aria-labelledby': 'cm-conclusao-titulo' },
    h('h3', { id: 'cm-conclusao-titulo' }, 'Seu primeiro mês está planejado'),
    h('div', { class: 'cm-numeros' },
      num('Entra', r.renda_texto), num('1º Investir', r.investir.valor_texto), num('2º Gastos correntes', r.correntes_texto), num('3º Sobra', r.opcionais_texto, 'destaque')),
    h('p', null, 'Agora que os gastos estão na conta, vale rever a porcentagem de investimento: se ela foi provisória, ajuste no Divisor. ',
      h('button', { type: 'button', class: 'bt-leve', onclick: () => irEstacao('investir') }, 'Rever no Divisor')),
    prox
      ? h('p', null, `Volte no próximo pagamento (${prox.nome}, em ${prox.data}) para fechar o período: registrar o aporte e somar a sobra à verba. `,
        h('button', { type: 'button', class: 'bt-leve', id: 'cm-ics', onclick: () => baixarLembrete(prox) }, 'Baixar lembrete (.ics)'))
      : h('p', null, 'Volte no próximo pagamento para fechar o período: registrar o aporte e somar a sobra à verba.'),
    h('button', { type: 'button', class: 'btn', id: 'cm-concluir', onclick: () => {
      gravarPasso({ concluido: true, ativo: false, visto: true });
      tudo();
      avisar('Caminho concluído. As ferramentas e o Painel voltam a mostrar tudo; o Caminho continua aqui para cada período.');
    } }, 'Concluir o primeiro caminho ✓'));
}

/** Um evento de dia inteiro no próximo pagamento, para a agenda do celular ou do computador. */
function baixarLembrete(p) {
  const d = p.iso.replaceAll('-', '');
  const [a, m, dia] = p.iso.split('-').map(Number);
  const dep = new Date(Date.UTC(a, m - 1, dia + 1)).toISOString().slice(0, 10).replaceAll('-', '');
  const agora = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Polypus//Caminho das financas//PT', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', `UID:caminho-${d}@polypus`, `DTSTAMP:${agora}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${dep}`,
    'SUMMARY:Polypus: fechar o período', `DESCRIPTION:Dia do pagamento (${p.nome.replace(/[\\;,\n]/g, ' ')}). Abra o Caminho das finanças\\, registre o aporte e some a sobra à verba.`,
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics + '\r\n'], { type: 'text/calendar' }));
  const a2 = h('a', { href: url, download: `polypus-fechar-${p.iso}.ics` });
  document.body.append(a2); a2.click(); a2.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function etapaRotina() {
  return [
    conclusao(),
    h('p', null, `${estacao('fechar').fazer} A lista vale para o período ${r.periodo.rotulo} e recomeça vazia no próximo.`),
    h('ul', { class: 'cm-rotina' }, r.rotina.map((i) => {
      const caixa = h('input', { type: 'checkbox', checked: i.feito, id: `cm-rot-${i.id}` });
      caixa.addEventListener('change', () => { cm.marcar(r.periodo.inicio, i.id, caixa.checked); guardar(); tudo(); });
      return h('li', { class: i.feito ? 'feito' : null },
        h('label', null, caixa, h('span', null, i.texto)),
        i.acao === 'aporte' && !i.feito ? h('button', { type: 'button', class: 'btn', onclick: registrarAporte }, 'Registrar no Divisor') : null,
        i.acao === 'verba' && !i.feito ? h('button', { type: 'button', class: 'btn', onclick: somarVerba }, 'Somar à verba') : null);
    })),
  ];
}

/* ---------- Seguir pelas ferramentas ---------- */
function desenharSeguir() {
  const passo = lerPasso();
  const pendente = primeiraPendente(r);
  const alvo = (passo.ativo && passo.estacao && estacao(passo.estacao)) || pendente || ESTACOES[0];
  const nenhumFeito = ESTACOES.every((e) => !situacao(r, e.id).feito);
  const ir = () => (naPagina(alvo.id) ? (gravarPasso({ ativo: true, estacao: alvo.id }), abrirEtapa(alvo.id, true), desenharSeguir()) : irEstacao(alvo.id));
  por($('cm-seguir'),
    h('div', null,
      h('p', { class: 'cm-seguir-titulo' }, passo.ativo ? 'Você está seguindo o caminho pelas ferramentas' : 'O caminho é feito dentro das ferramentas'),
      h('p', { class: 'cm-seguir-texto' }, passo.ativo
        ? `Cada ferramenta mostra no topo a etapa, o que fazer e o botão para a próxima. Etapa atual: ${alvo.titulo} (${naPagina(alvo.id) ? 'aqui no Caminho' : alvo.ferramenta}).`
        : 'Cada etapa abre a ferramenta certa, com uma barra no topo que diz o que fazer ali, mostra os números do período e leva à próxima etapa.')),
    h('div', { class: 'cm-seguir-acoes' },
      h('button', { type: 'button', class: 'btn', onclick: ir }, passo.ativo || !nenhumFeito ? `Continuar: ${alvo.titulo} →` : `Começar: ${alvo.titulo} →`),
      passo.ativo ? h('button', { type: 'button', class: 'bt-leve', onclick: () => { gravarPasso({ ativo: false }); desenharSeguir(); } }, 'Parar de seguir') : null));
}

/* ---------- Ações que gravam nas outras ferramentas ---------- */
function levar(novo, msg) {
  const antes = ler(CH.investimentos);
  if (!novo) { avisar('Não foi possível ler o Divisor de investimentos. Abra-o uma vez antes.'); return false; }
  gravar(CH.investimentos, novo);
  desfazer = () => gravar(CH.investimentos, antes);
  avisar(msg, true);
  tudo();
  return true;
}

function registrarAporte() {
  const inicio = r.periodo.inicio;
  if (!levar(caminho_registrar_aporte(ler(CH.investimentos), r.investir.valor), `${r.investir.valor_texto} somados à carteira do Divisor.`)) return;
  const volta = desfazer;
  cm.marcar(inicio, 'aporte', true); guardar();
  desfazer = () => { volta(); cm.marcar(inicio, 'aporte', false); guardar(); };
  tudo();
}

async function somarVerba() {
  const inicio = r.periodo.inicio;
  const valor = r.hit;
  const antes = ler(CH.verba);
  let m;
  try { m = await import('../wasm/verba.js'); await m.default(); } catch (e) { avisar('Não foi possível carregar o Hit Delights.'); return; }
  let d;
  try { d = antes ? m.Distribuidor.carregar(antes) : new m.Distribuidor(); } catch (e) { avisar('A lista salva do Hit Delights não pôde ser lida.'); return; }
  d.somar_verba(valor);
  gravar(CH.verba, d.exportar());
  d.free();
  cm.marcar(inicio, 'verba', true); guardar();
  desfazer = () => { if (antes) gravar(CH.verba, antes); else { try { localStorage.removeItem(CH.verba); } catch (e) { /* nada */ } } cm.marcar(inicio, 'verba', false); guardar(); };
  avisar(`${fmt(valor)} somados à verba do Hit Delights.`, true);
  tudo();
}

let esperaAviso = null;
function avisar(texto, comDesfazer) {
  const n = $('cm-recado');
  por(n, h('span', null, texto), comDesfazer && desfazer ? h('button', { type: 'button', class: 'bt-leve', onclick: () => { const f = desfazer; desfazer = null; f(); tudo(); avisar('Desfeito.'); } }, 'Desfazer') : null);
  n.hidden = false;
  clearTimeout(esperaAviso);
  esperaAviso = setTimeout(() => { n.hidden = true; desfazer = null; }, 9000);
}

/* ---------- Desenho ---------- */
function preencherPeriodo() {
  document.querySelectorAll('[data-periodo]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.periodo === cm.periodo())));
}
/** Recalcula e redesenha tudo (menos o que está sendo digitado). */
function tudo() {
  calcular();
  preencherPeriodo();
  desenharResumo();
  desenharSeguir();
  desenharEtapas();
}
/** Enquanto digita um valor: só os números, sem refazer os campos. */
function recalcular() {
  calcular();
  desenharResumo();
  for (const e of ESTACOES) {
    const b = $(`cm-ponto-${e.id}`);
    const st = situacao(r, e.id);
    if (b) b.setAttribute('aria-label', `${indice(e.id) + 1}. ${e.titulo}: ${rotuloEtapa(e, st)}${st.feito ? ' (feito)' : ''}`);
  }
  const onde = $('cm-passo-onde');
  if (onde && aberta) onde.textContent = rotuloEtapa(estacao(aberta), situacao(r, aberta));
  const dv = $('cm-dividas');
  if (dv) por(dv, r.dividas.map((d) => h('li', null, d)));
  const t = $('cm-contas-total');
  if (t) t.textContent = parte('contas').valor_texto;
}

/* ---------- Boas-vindas (primeira visita) ----------
   Nada salvo em nenhuma ferramenta: em vez da trilha inteira, um começo com um botão só. */
function boasVindas() {
  raiz.replaceChildren(h('section', { class: 'cm-boas-vindas', 'aria-labelledby': 'cm-bv-titulo' },
    h('p', { class: 'cm-rotulo' }, 'Primeira vez por aqui'),
    h('h2', { id: 'cm-bv-titulo' }, 'Vamos organizar o seu mês'),
    h('p', null, 'Em 8 etapas curtas você diz quanto entra, separa o que vai para investimentos, lista os gastos do mês e vê quanto sobra para os seus objetivos. Cada etapa abre a ferramenta certa, com uma barra no topo que diz o que fazer ali e leva à próxima.'),
    h('ol', { class: 'cm-bv-etapas' }, ESTACOES.map((e) => h('li', { class: e.opcional ? 'opcional' : null },
      h('b', null, e.titulo), h('span', null, e.opcional ? `${e.ferramenta} · opcional` : e.ferramenta)))),
    h('p', { class: 'cm-bv-dica' }, 'Tenha à mão os dias e valores do seu pagamento e as contas do mês. Leva uns 10 minutos, e dá para parar e continuar depois: tudo fica salvo só neste navegador.'),
    h('div', { class: 'cm-bv-acoes' },
      h('button', { type: 'button', class: 'btn', id: 'cm-comecar', onclick: () => { gravarPasso({ visto: true }); irEstacao('renda'); } }, `Começar: ${ESTACOES[0].titulo} →`),
      h('button', { type: 'button', class: 'bt-leve', onclick: () => { gravarPasso({ visto: true }); montar(); } }, 'Só quero ver o caminho'))));
  $('cm-comecar').focus({ preventScroll: true });
}

async function iniciar() {
  try { await init(); } catch (e) {
    raiz.replaceChildren(h('div', { class: 'cm-erro-geral' }, 'Não foi possível carregar o motor de cálculo (WebAssembly). Abra o site por um servidor local. ', (e && e.message) || String(e)));
    return;
  }
  const salvo = ler(CHAVE);
  try { cm = salvo ? Caminho.carregar(salvo) : new Caminho(); } catch (e) { cm = new Caminho(); }
  const p0 = lerPasso();
  if (primeiraVisita() && !p0.visto && !p0.ativo && !naPagina(location.hash.slice(1))) {
    boasVindas();
    // Começou por outro lugar (outra aba do navegador ou do Painel): mostra o caminho normal.
    window.addEventListener('storage', (e) => { if (e.key === CHAVE_PASSO && lerPasso().visto) montar(); });
    return;
  }
  montar();
}

let montado = false;
function montar() {
  if (montado) return;
  montado = true;

  const periodo = (chave, texto) => h('button', { type: 'button', 'data-periodo': chave, onclick: () => { cm.definir_periodo(chave); guardar(); tudo(); } }, texto);
  raiz.replaceChildren(
    h('div', { class: 'cm-topo' },
      h('span', { class: 'cm-rotulo', id: 'cm-per-rot' }, 'Planejar para'),
      h('div', { class: 'cm-seg', role: 'group', 'aria-labelledby': 'cm-per-rot' },
        periodo('5semanas', '5 semanas (recomendado)'), periodo('mes', '1 mês'), periodo('4semanas', '4 semanas')),
      h('p', { class: 'cm-ajuda' }, '5 semanas: o salário de um mês cobre 35 dias de gastos. A semana a mais é folga para pagamento que atrasa, mês de 31 dias e compras perto da virada.')),
    h('div', { class: 'cm-seguir', id: 'cm-seguir' }),
    h('div', { class: 'cm-colunas' },
      h('div', { id: 'cm-etapas', class: 'cm-etapas' }),
      h('aside', { id: 'cm-resumo', class: 'cm-resumo', 'aria-live': 'polite', 'aria-label': 'Resumo do período' })),
    h('p', { class: 'cm-recado', id: 'cm-recado', role: 'status', hidden: true }));
  const doHash = location.hash.slice(1);
  const passo = lerPasso();
  if (naPagina(doHash)) { aberta = doHash; gravarPasso({ ativo: true, estacao: doHash }); }
  else if (passo.ativo && naPagina(passo.estacao)) aberta = passo.estacao;
  tudo();
  if (window.ResizeObserver) new ResizeObserver(() => posicionarTrilha()).observe($('cm-etapas'));
  if (aberta && naPagina(aberta) && (doHash || passo.ativo)) setTimeout(() => $('cm-trilha')?.scrollIntoView({ block: 'start' }), 50);
  window.addEventListener('hashchange', () => { const id = location.hash.slice(1); if (naPagina(id)) { gravarPasso({ ativo: true, estacao: id }); abrirEtapa(id, true); desenharSeguir(); } });

  // As outras ferramentas (em outras abas do navegador ou do Painel) salvam no localStorage.
  let espera = null;
  window.addEventListener('storage', (e) => {
    if (e.key === CHAVE_PASSO) {
      const p = lerPasso();
      if (p.ativo && naPagina(p.estacao)) abrirEtapa(p.estacao, true);
      desenharSeguir();
      return;
    }
    if (e.key !== CHAVE && !Object.values(CH).includes(e.key)) return;
    if (e.key === CHAVE) { try { cm = Caminho.carregar(e.newValue || '{}'); } catch (x) { /* mantém */ } }
    clearTimeout(espera);
    espera = setTimeout(() => { if (!document.activeElement || !document.activeElement.matches('input[type="text"]')) tudo(); else recalcular(); }, 300);
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tudo(); });
}

iniciar();
