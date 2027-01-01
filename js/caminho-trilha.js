/* Polypus · Caminho das finanças — a trilha dentro das ferramentas.
   O Caminho é feito nas próprias ferramentas: cada etapa ("estação") é uma ferramenta do
   Polypus. Enquanto a pessoa segue o caminho, a ferramenta mostra no topo uma barra com a
   etapa, o que fazer ali, os números da cascata (recalculados pelo núcleo em Rust a cada
   mudança) e os botões para a etapa anterior e a próxima. No fim da página há um atalho para
   a próxima etapa.
   Este arquivo é incluído em cada ferramenta da trilha e também é importado pela página do
   Caminho (que usa a lista de estações e as funções de navegação). */

export const CHAVE_PASSO = 'pp-caminho-passo';
export const CHAVE_CAMINHO = 'pp-caminho-v1';
export const FONTES = {
  calendario: 'pp-calendario-v1',
  consumo: 'pp-cosmeticos-v1',
  investimentos: 'pp-investimentos-v1',
  receitas: 'pp-receitas-v1',
  fora: 'pp-fora-v1',
  verba: 'pp-verba-v1',
};

/** As etapas, na ordem da cascata: investir primeiro, depois os gastos correntes, depois os opcionais.
    pagina: onde a etapa é feita; aba: a aba do Painel com a mesma ferramenta. */
export const ESTACOES = [
  {
    id: 'renda', titulo: 'Quanto entra', grupo: 'Começo', pagina: 'calendario.html', aba: 'calendario', ferramenta: 'Calendário',
    fazer: 'Cadastre cada dia de pagamento com o valor que entra (salário, freela, benefício). A renda do período é a soma deles.',
  },
  {
    id: 'investir', titulo: 'Investir primeiro', grupo: '1º Investir', pagina: 'investimentos.html', aba: 'investimentos', ferramenta: 'Divisor de investimentos',
    fazer: 'Escolha a porcentagem do salário que vai para investimentos e divida entre as classes (ou use a divisão recomendada). Tenha uma classe para a reserva de emergência. Na primeira vez a porcentagem pode ser provisória: você revê no fim, já sabendo quanto gasta.',
  },
  {
    id: 'contas', titulo: 'Contas fixas', grupo: '2º Gastos correntes', pagina: 'cosmeticos.html', aba: 'cosmeticos', ferramenta: 'Consumo de produtos',
    fazer: 'Na aba Contas fixas, liste as contas do mês (aluguel, luz, internet, transporte, parcelas) com o valor arredondado para cima.',
  },
  {
    id: 'fora', titulo: 'Comer fora', grupo: '2º Gastos correntes', pagina: 'cosmeticos.html', aba: 'cosmeticos', ferramenta: 'Consumo de produtos',
    fazer: 'Na aba Comer fora, cadastre o que você compra pronto para comer. A rotina (almoço do trabalho) entra nos gastos correntes; o lazer só usa o que sobrar. O vale desconta primeiro a rotina.',
  },
  {
    id: 'recompras', titulo: 'Recompras', grupo: '2º Gastos correntes', pagina: 'cosmeticos.html', aba: 'cosmeticos', ferramenta: 'Consumo de produtos',
    fazer: 'Na aba Produtos, cadastre o que acaba e precisa ser recomprado (higiene, limpeza). As recompras que caem dentro do período entram nos gastos correntes.',
  },
  {
    id: 'casa', titulo: 'Comida em casa', grupo: '2º Gastos correntes · opcional', opcional: true, pagina: 'receitas.html', aba: 'receitas', ferramenta: 'Receitas',
    fazer: 'Opcional: pule se não quiser calcular o custo do que cozinha. Se quiser, no Plano da semana das Receitas diga quantas porções de cada receita você vai fazer. O custo da semana entra nos gastos correntes. Arredonde para cima o resto do mercado.',
  },
  {
    id: 'hit', titulo: 'Objetivos de compra', grupo: '3º Opcionais', pagina: 'verba.html', aba: 'objetivos', ferramenta: 'Hit Delights',
    fazer: 'O que sobra depois do lazer vai para os objetivos de compra. Organize a lista por prioridade; a sobra entra na verba no fechamento do período.',
  },
  {
    id: 'fechar', titulo: 'Fechar o período', grupo: 'Fechamento', pagina: 'caminho.html', aba: 'caminho', ferramenta: 'Caminho',
    fazer: 'Registre o aporte no Divisor, some a sobra à verba do Hit Delights e marque a rotina do período.',
  },
];
export const estacao = (id) => ESTACOES.find((e) => e.id === id);
export const indice = (id) => ESTACOES.findIndex((e) => e.id === id);
/** A primeira etapa que falta (as opcionais não contam). */
export const pendente = (r) => ESTACOES.find((e) => !e.opcional && !situacao(r, e.id).feito);

/* ---------- Estado da trilha (fica fora do núcleo: é só navegação) ---------- */
export function lerPasso() {
  // ativo: seguindo a trilha; concluido: já fechou o primeiro caminho (acaba o modo foco);
  // livre: pediu para ver todas as abas do Painel mesmo antes; visto: já passou pela boas-vindas.
  try {
    const p = JSON.parse(localStorage.getItem(CHAVE_PASSO) || '{}');
    return { ativo: !!p.ativo, estacao: estacao(p.estacao) ? p.estacao : null, mini: !!p.mini, concluido: !!p.concluido, livre: !!p.livre, visto: !!p.visto };
  } catch (e) { return { ativo: false, estacao: null, mini: false, concluido: false, livre: false, visto: false }; }
}
export function gravarPasso(p) {
  try { localStorage.setItem(CHAVE_PASSO, JSON.stringify({ ...lerPasso(), ...p })); } catch (e) { /* nada */ }
}
/** Primeiro uso: seguindo a trilha e ainda sem ter fechado o primeiro caminho. */
export const emFoco = (p = lerPasso()) => p.ativo && !p.concluido;
/** Nada salvo em nenhuma ferramenta do caminho: é a primeira visita. */
export function primeiraVisita() {
  try { return ![CHAVE_CAMINHO, ...Object.values(FONTES)].some((k) => localStorage.getItem(k)); } catch (e) { return false; }
}

export const dentroDoPainel = (() => { try { return window.parent !== window && /painel\.html/.test(window.parent.location.pathname); } catch (e) { return false; } })();

/** Vai para a ferramenta de uma etapa, com a trilha ligada. Dentro do Painel troca a aba. */
export function irEstacao(id) {
  const e = estacao(id);
  if (!e) return;
  gravarPasso({ ativo: true, estacao: id });
  const aqui = location.pathname.split('/').pop() || 'index.html';
  // Mesma ferramenta (o Consumo tem duas etapas): só troca a parte aberta e redesenha a barra.
  document.querySelector('.ct-flutua')?.remove();
  if (aqui === e.pagina && aqui !== 'caminho.html') { chegar(e); window.dispatchEvent(new CustomEvent('pp-trilha')); window.scrollTo({ top: 0 }); return; }
  if (dentroDoPainel) { window.parent.location.hash = e.aba; return; }
  if (aqui === e.pagina) { chegar(e); return; }
  location.href = e.pagina + ({ casa: '#plano', contas: '#contas', fora: '#fora', recompras: '#produtos' }[id] || (e.pagina === 'caminho.html' ? `#${id}` : ''));
}

/** Ao chegar numa ferramenta pela trilha: abre a parte certa dela. */
function chegar(e) {
  if (e.id === 'casa') document.querySelector('[data-aba="plano"]')?.click();
  // Só clica se a aba ainda não está aberta (clicar de novo rolaria a página no meio do uso).
  const abrirGuia = (id) => { const b = document.getElementById(id); if (b && b.getAttribute('aria-selected') !== 'true') b.click(); };
  if (e.id === 'contas') abrirGuia('cs-guia-contas');
  if (e.id === 'fora') abrirGuia('cs-guia-fora');
  if (e.id === 'recompras' && !['cs-guia-produtos', 'cs-guia-resultado'].includes(document.querySelector('.cs-guia[aria-selected="true"]')?.id)) document.getElementById('cs-guia-produtos')?.click();
}

/** Estado e valor de cada etapa a partir do resultado do núcleo. */
export function situacao(r, id) {
  const etapa = (x) => r.etapas.find((e) => e.id === x) || {};
  const parte = (x) => r.partes.find((p) => p.id === x) || {};
  switch (id) {
    case 'renda': return { feito: !!etapa('renda').feito, valor: r.renda > 0 ? `${r.renda_texto} por mês` : 'nada cadastrado' };
    case 'investir': return { feito: !!etapa('investir').feito, valor: etapa('investir').resumo };
    case 'contas': case 'casa': case 'fora': case 'recompras': { const p = parte(id); return { feito: !!p.feito, valor: p.valor_texto, detalhe: p.detalhe }; }
    case 'hit': return { feito: !!etapa('opcionais').feito, valor: `${r.hit_texto} de sobra` };
    default: return { feito: !!etapa('rotina').feito, valor: etapa('rotina').resumo };
  }
}

/* ---------- Barra dentro das ferramentas ---------- */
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
const ler = (chave) => { try { return localStorage.getItem(chave) || ''; } catch (e) { return ''; } };
function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

let motor = null; // { Caminho }
let barra = null;
let rodape = null;
let minha = null; // a etapa desta página

async function carregarMotor() {
  if (motor) return motor;
  const m = await import('../wasm/caminho.js');
  // A mesma inicialização das Contas fixas (no Consumo as duas rodam na mesma página).
  await ((window.__ppWasm ||= {}).caminho ||= m.default());
  motor = m;
  return m;
}

function calcular() {
  const { Caminho } = motor;
  let cm;
  try { const s = ler(CHAVE_CAMINHO); cm = s ? Caminho.carregar(s) : new Caminho(); } catch (e) { cm = new Caminho(); }
  const r = JSON.parse(cm.calcular(hoje(), ler(FONTES.calendario), ler(FONTES.consumo), ler(FONTES.investimentos), ler(FONTES.receitas), ler(FONTES.fora)));
  return { cm, r };
}

/** A etapa desta página: a que está sendo seguida, se for daqui; senão a primeira daqui. */
function etapaDaPagina() {
  const aqui = location.pathname.split('/').pop() || 'index.html';
  const daqui = ESTACOES.filter((e) => e.pagina === aqui && e.pagina !== 'caminho.html');
  const p = lerPasso();
  return daqui.find((e) => e.id === p.estacao) || daqui[0];
}

function desenhar() {
  const passo = lerPasso();
  minha = etapaDaPagina();
  document.documentElement.classList.toggle('ct-foco', emFoco(passo));
  if (!passo.ativo) { barra?.remove(); rodape?.remove(); flutua?.remove(); barra = rodape = flutua = null; return; }
  const { cm, r } = calcular();
  const k = indice(minha.id);
  const ant = ESTACOES[k - 1];
  const seg = ESTACOES[k + 1];
  const s = situacao(r, minha.id);

  const pontos = h('ol', { class: 'ct-pontos' }, ESTACOES.map((e, i) => {
    const st = situacao(r, e.id);
    const atual = e.id === minha.id;
    return h('li', null, h('button', {
      type: 'button', class: `ct-ponto${st.feito ? ' feito' : ''}${atual ? ' atual' : ''}${e.opcional ? ' opcional' : ''}`,
      'aria-label': `${i + 1}. ${e.titulo}${e.opcional ? ' (opcional)' : ''} (${e.ferramenta})${st.feito ? ', feito' : ''}${atual ? ', você está aqui' : ''}`,
      'aria-current': atual ? 'step' : null, title: `${i + 1}. ${e.titulo}`,
      onclick: () => irEstacao(e.id),
    }, st.feito && !atual ? '✓' : String(i + 1)));
  }));

  const destaque = { investir: 'inv', contas: 'cor', casa: 'cor', fora: 'cor', recompras: 'cor', hit: 'hit', renda: 'ent' }[minha.id];
  const num = (classe, rotulo, valor) => h('div', { class: `ct-num ${classe}${destaque === classe ? ' destaque' : ''}` }, h('span', null, rotulo), h('b', null, valor));
  const numeros = h('div', { class: 'ct-numeros', 'aria-live': 'polite' },
    num('ent', 'Entra', r.renda_texto),
    num('inv', '1º Investir', r.investir.valor_texto),
    num('cor', '2º Correntes', r.correntes_texto),
    num('hit', '3º Sobra', r.opcionais_texto));

  let extra = null;
  if (minha.id === 'investir') {
    const caixa = h('input', { type: 'checkbox', id: 'ct-reduzir', checked: cm.reduzir() });
    caixa.addEventListener('change', () => {
      cm.definir_reduzir(caixa.checked);
      try { localStorage.setItem(CHAVE_CAMINHO, cm.exportar()); } catch (e) { /* nada */ }
      desenhar();
    });
    extra = h('label', { class: 'ct-check' }, caixa, h('span', null, 'Se não der para pagar os gastos correntes, diminuir o investimento deste período'));
  }
  cm.free();

  const botoes = (classe) => h('div', { class: classe },
    ant ? h('button', { type: 'button', class: 'ct-leve', onclick: () => irEstacao(ant.id) }, `← ${ant.titulo}`) : h('span'),
    seg ? (s.feito
      ? h('button', { type: 'button', class: 'btn ct-prox pronto', onclick: () => irEstacao(seg.id) }, `Próximo: ${seg.titulo} →`)
      : h('button', { type: 'button', class: 'ct-leve ct-pular', onclick: () => irEstacao(seg.id) }, `${minha.opcional ? 'É opcional. ' : ''}Pular para: ${seg.titulo} →`)) : null);

  const nova = h('nav', { class: `ct-barra${passo.mini ? ' mini' : ''}`, id: 'ct-barra', 'aria-label': 'Caminho das finanças' },
    h('div', { class: 'ct-topo' },
      h('p', { class: 'ct-onde' }, h('span', null, 'Caminho das finanças'), h('b', null, `Etapa ${k + 1} de ${ESTACOES.length}`)),
      pontos,
      h('div', { class: 'ct-controles' },
        h('button', { type: 'button', class: 'ct-mini', 'aria-expanded': String(!passo.mini), onclick: () => { gravarPasso({ mini: !passo.mini }); desenhar(); } }, passo.mini ? 'Mostrar' : 'Recolher'),
        h('button', { type: 'button', class: 'ct-sair', 'aria-label': 'Sair do caminho', title: 'Sair do caminho', html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>', onclick: () => { gravarPasso({ ativo: false }); desenhar(); } }))),
    h('div', { class: 'ct-corpo' },
      h('div', { class: 'ct-texto' },
        h('h2', null, h('span', { class: 'ct-grupo' }, minha.grupo), minha.titulo,
          s.feito ? h('small', { class: 'ct-pronto' }, h('b', null, '✓ Pronto'), ` · ${s.valor}`) : h('small', null, minha.opcional ? 'opcional' : 'falta preencher')),
        h('p', null, minha.fazer),
        r.alerta ? h('p', { class: `ct-alerta${r.falta > 0 ? ' grave' : ''}`, role: 'status' }, r.alerta) : null,
        extra),
      numeros),
    botoes('ct-nav'));

  if (barra) barra.replaceWith(nova); else document.querySelector('main')?.prepend(nova);
  barra = nova;

  const novoRodape = seg ? h('div', { class: 'ct-fim' },
    h('p', null, h('b', null, `${minha.titulo}: `), s.feito ? `pronto (${s.valor}).` : 'ainda falta preencher.'),
    botoes('ct-nav')) : null;
  if (rodape) rodape.remove();
  rodape = novoRodape;
  if (rodape) document.querySelector('main')?.append(rodape);

  // A etapa acabou de ficar pronta: um aviso fixo embaixo da tela leva à próxima,
  // sem rolar a página enquanto a pessoa ainda está preenchendo.
  const antes = ultimoEstado[minha.id];
  ultimoEstado[minha.id] = s.feito;
  if (!s.feito) { flutua?.remove(); flutua = null; } else if (antes === false && seg) mostrarFlutua(minha, seg);
}

const ultimoEstado = {}; // etapa → feita na última vez que a barra foi desenhada
let flutua = null;
function mostrarFlutua(e, seg) {
  flutua?.remove();
  flutua = h('div', { class: 'ct-flutua', role: 'status' },
    h('p', null, h('b', null, `✓ ${e.titulo}: pronto.`), ' Pode seguir quando quiser.'),
    h('button', { type: 'button', class: 'btn', onclick: () => { flutua?.remove(); flutua = null; irEstacao(seg.id); } }, `Próximo: ${seg.titulo} →`),
    h('button', { type: 'button', class: 'ct-sair', 'aria-label': 'Fechar aviso', title: 'Fechar', html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>', onclick: () => { flutua?.remove(); flutua = null; } }));
  document.body.append(flutua);
}

async function iniciarBarra() {
  minha = etapaDaPagina();
  if (!minha) return;
  if (!document.querySelector('link[data-ct]')) {
    document.head.append(h('link', { rel: 'stylesheet', href: 'css/caminho-trilha.css', 'data-ct': '' }));
  }
  const ligar = async () => {
    if (!lerPasso().ativo) { desenhar(); return; }
    try { await carregarMotor(); } catch (e) { return; }
    desenhar();
  };
  await ligar();
  if (lerPasso().ativo && lerPasso().estacao === minha.id) setTimeout(() => chegar(minha), 400);
  window.addEventListener('pp-trilha', () => ligar());

  // Mudanças nesta ferramenta (salvas no localStorage desta mesma página) e nas outras.
  let espera = null;
  const depois = () => { clearTimeout(espera); espera = setTimeout(() => { if (lerPasso().ativo) ligar(); }, 350); };
  ['input', 'change', 'click', 'drop', 'keyup'].forEach((t) => document.addEventListener(t, (e) => { if (!barra?.contains(e.target)) depois(); }, true));
  window.addEventListener('storage', (e) => {
    if (e.key === CHAVE_PASSO) {
      const p = lerPasso();
      ligar();
      const e = estacao(p.estacao);
      if (p.ativo && e && e.pagina === minha.pagina) { chegar(e); window.scrollTo({ top: 0 }); }
      return;
    }
    if (e.key === CHAVE_CAMINHO || Object.values(FONTES).includes(e.key)) depois();
  });
}

iniciarBarra();
