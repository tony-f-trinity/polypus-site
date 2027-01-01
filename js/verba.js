/* Polypus · Hit Delights — tela da ferramenta.
   A lista, a leitura dos valores, o algoritmo, as travas, as tags e as cores, a ordem, as
   imagens, o CSV e os textos do resultado ficam no núcleo em Rust (rust/verba, compilado para
   wasm/). Este arquivo só desenha a tela e guarda a lista (em CSV, o único formato da
   ferramenta) no localStorage. Os cliparts ficam em verba-icones.js. */
import init, { Distribuidor } from '../wasm/verba.js';
import { ICONES, GRUPOS, svgIcone, sugerirIcones, buscarIcones } from './verba-icones.js';

const CHAVE = 'pp-verba-v1';           // a lista, em CSV (versões antigas guardavam JSON aqui)
const CHAVE_TELA = 'pp-verba-tela';    // preferências da tela: aba, visão, ordem, agrupar, lista ou blocos
const raiz = document.getElementById('vb-app');
let d;
// filtro da lista: tag (chave normalizada) e texto de busca
const filtro = { tag: null, texto: '' };
// Seleção de produtos para mover/duplicar em lote
const selecao = { ativa: false, ids: new Set() };
// preferências da tela (não vão para o CSV)
const tela = { visao: 'prioridade', ordem: 'manual', agrupar: true, aba: 'lista', exibir: 'lista', v: 2 };
// cor de cada tag (chave normalizada → nome da cor), refeito a cada mudança de tags
let coresTags = new Map();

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
  for (const f of filhos.flat()) if (f != null && f !== false) n.append(f.nodeType ? f : String(f));
  return n;
}
const $ = (id) => document.getElementById(id);
// mesma regra do Rust: maiúsculas e acentos não contam
const chave = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const SVG = (corpo, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${corpo}</svg>`;
const ICONE_FECHADO = SVG('<rect x="4" y="11" width="16" height="10"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>');
const ICONE_ABERTO = SVG('<rect x="4" y="11" width="16" height="10"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>');
const ICONE_X = SVG('<path d="M6 6l12 12M18 6L6 18"/>', ' stroke-width="2.2"');
const ICONE_ALCA = SVG('<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>');
const ICONE_LUPA = SVG('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', ' stroke-width="2.2"');
const ICONE_IMPORTAR = SVG('<path d="M12 15V4M7 9l5-5 5 5"/><path d="M5 19h14"/>', ' stroke-width="2.2"');
const ICONE_SALVAR = SVG('<path d="M12 4v11M7 10l5 5 5-5"/><path d="M5 19h14"/>', ' stroke-width="2.2"');
const ICONE_MAIS = SVG('<path d="M12 5v14M5 12h14"/>', ' stroke-width="2.2"');
const ICONE_IMAGEM = SVG('<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 16l-5-5-8 8"/>', ' stroke-width="1.6"');

// Salvar no navegador gera o CSV inteiro (com as imagens): enquanto a pessoa digita, salva
// só depois de uma pausa curta, e sempre ao sair da página.
let timerGuardar = 0;
function guardarJa() {
  clearTimeout(timerGuardar); timerGuardar = 0;
  const texto = d.exportar();
  try { localStorage.setItem(CHAVE, texto); } catch (e) { /* modo privado: segue só na memória */ }
  marcarPendente(texto);
}
function guardar() {
  clearTimeout(timerGuardar);
  timerGuardar = setTimeout(guardarJa, 400);
}
window.addEventListener('pagehide', () => { if (timerGuardar) guardarJa(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && timerGuardar) guardarJa(); });
// Ao digitar, várias teclas no mesmo quadro de tela viram um só recálculo do resultado.
let quadro = 0;
function agendar() {
  if (quadro) return;
  quadro = window.requestAnimationFrame(() => { quadro = 0; atualizar(); });
}
function guardarTela() {
  try { localStorage.setItem(CHAVE_TELA, JSON.stringify(tela)); } catch (e) { /* ok */ }
}
function opcoesPrioridade(opcoes) {
  return opcoes.map((o) => h('option', { value: o.prioridade }, `${o.prioridade}${o.prioridade === 5 ? ' · máx.' : o.prioridade === 0 ? ' · mín.' : ''}`));
}
function lerTags() {
  const tags = JSON.parse(d.tags());
  coresTags = new Map(tags.map((t) => [chave(t.tag), t.cor]));
  return tags;
}
const corDe = (tag) => coresTags.get(chave(tag)) || 'cinza';
const chipTag = (t, extra) => h('span', { class: `vb-tag${extra ? ' ' + extra : ''}`, 'data-cor': corDe(t) }, t);
const chips = (tags) => tags.map((t) => chipTag(t));

/** Miniatura da imagem do produto: clipart (SVG) ou imagem enviada. */
function imagemEl(imagem, classe) {
  if (!imagem) return null;
  if (imagem.startsWith('icone:')) {
    const svg = svgIcone(imagem.slice(6));
    return svg ? h('span', { class: `${classe} vb-clipart`, html: svg }) : null;
  }
  return h('img', { class: classe, src: imagem, alt: '' });
}
/* Arrastar sempre leva o produto para dentro de um projeto (ou para os avulsos); mudar a
   ordem arrastando só aparece na "Ordem manual". */
const arrastavel = () => !selecao.ativa;
const reordenavel = () => tela.ordem === 'manual';

/* ---------- Editor de tags (chips) ----------
   Cada tag vira uma etiqueta colorida com um "×"; digite e tecle Enter ou vírgula para
   acrescentar, Backspace no campo vazio tira a última. As sugestões vêm das tags já usadas. */
function editorTags(p, linha) {
  let tags = [...p.tags];
  const lista = h('span', { class: 'vb-chips-lista' });
  const campo = h('input', { type: 'text', class: 'vb-chips-campo', 'aria-label': `Nova tag para ${p.nome || 'o produto'}`, placeholder: tags.length ? '+ tag' : 'Adicionar tags (Enter)', autocomplete: 'off', list: 'vb-tags-sugestoes', enterkeyhint: 'done' });
  const salvar = () => {
    d.definir_tags(p.id, tags.join(','));
    tags = JSON.parse(d.produtos()).find((x) => x.id === p.id).tags;
    lerTags();
    desenhar();
    linha.dataset.tags = tags.map(chave).join('|');
    desenharFiltroTags();
    desenharGerenciador();
    aplicarFiltro();
    atualizar();
  };
  const acrescentar = (texto) => {
    const novas = texto.split(',').map((t) => t.trim()).filter(Boolean);
    if (!novas.length) return false;
    tags.push(...novas);
    salvar();
    return true;
  };
  function desenhar() {
    lista.replaceChildren(...tags.map((t, k) => h('span', { class: 'vb-tag vb-tag-chip', 'data-cor': corDe(t) }, t,
      h('button', { type: 'button', class: 'vb-tag-x', 'aria-label': `Tirar a tag ${t}`, title: 'Tirar a tag',
        onclick: () => { tags.splice(k, 1); salvar(); campo.focus(); } }, '×'))));
    campo.placeholder = tags.length ? '+ tag' : 'Adicionar tags (Enter)';
  }
  campo.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      if (acrescentar(campo.value)) campo.value = '';
    } else if (e.key === 'Backspace' && !campo.value && tags.length) {
      tags.pop(); salvar();
    }
  });
  // escolher uma sugestão da lista já acrescenta a tag
  campo.addEventListener('input', (e) => {
    if (campo.value.includes(',')) { acrescentar(campo.value); campo.value = ''; return; }
    if (e.inputType === 'insertReplacementText' || e.inputType == null) {
      if (coresTags.has(chave(campo.value))) { acrescentar(campo.value); campo.value = ''; }
    }
  });
  campo.addEventListener('blur', () => { if (acrescentar(campo.value)) campo.value = ''; });
  desenhar();
  return h('div', { class: 'vb-chips', onclick: (e) => { if (e.target === e.currentTarget || e.target === lista) campo.focus(); } }, lista, campo);
}

/* ---------- Lista editável ----------
   Projetos são contêineres: cada um mostra os seus produtos dentro de uma caixa; os produtos
   sem projeto aparecem depois, em "Produtos avulsos". */
function linhaProduto(p, opcoes) {
  const nome = h('input', { type: 'text', class: 'vb-nome', id: `vb-nome-${p.id}`, 'aria-label': 'Nome do produto', placeholder: 'Nome do produto', autocomplete: 'off' });
  const preco = h('input', { type: 'text', class: 'vb-preco', inputmode: 'decimal', 'aria-label': 'Preço em reais', placeholder: '0,00', autocomplete: 'off' });
  const prio = h('select', { class: 'vb-prio', 'aria-label': 'Prioridade' }, opcoesPrioridade(opcoes));
  nome.value = p.nome;
  preco.value = p.preco_campo;
  prio.value = String(p.prioridade);
  const linha = h('div', { class: 'vb-linha', id: `vb-linha-${p.id}`, 'data-id': p.id, 'data-projeto': p.projeto || 0, 'data-travado': p.travado ? 'true' : null, 'data-tags': p.tags.map(chave).join('|') });
  nome.addEventListener('input', () => { d.definir_nome(p.id, nome.value); agendar(); });
  preco.addEventListener('input', () => { d.definir_preco(p.id, preco.value); agendar(); });
  preco.addEventListener('blur', () => { preco.value = d.preco_campo(p.id); });
  prio.addEventListener('change', () => { d.definir_prioridade(p.id, Number(prio.value)); atualizar(); });

  const alca = h('button', { type: 'button', class: 'vb-alca', 'aria-label': `Mover ${p.nome || 'produto'} (setas para cima e para baixo)`, title: 'Arraste para mudar a ordem ou levar para um projeto', html: ICONE_ALCA, hidden: !arrastavel() });
  alca.addEventListener('keydown', (e) => moverPeloTeclado(e, p.id));
  alca.addEventListener('pointerdown', (e) => comecarArrasto(e, linha));
  const img = h('button', { type: 'button', class: 'vb-img', 'aria-label': p.imagem ? `Trocar a imagem de ${p.nome || 'produto'}` : `Escolher uma imagem para ${p.nome || 'o produto'}`, title: 'Imagem do produto',
    onclick: () => abrirSeletor(p.id) });
  img.append(imagemEl(p.imagem, 'vb-img-mini') || h('span', { class: 'vb-img-vazia', html: ICONE_IMAGEM }));
  const del = h('button', { type: 'button', class: 'vb-del', 'aria-label': `Remover ${p.nome || 'produto'}`, title: 'Remover produto', html: ICONE_X,
    onclick: () => { d.remover(p.id); desenharLista(); atualizar(); } });
  const sel = h('input', { type: 'checkbox', class: 'vb-sel', 'aria-label': `Selecionar ${p.nome || 'produto'}`, hidden: !selecao.ativa });
  sel.checked = selecao.ids.has(p.id);
  linha.classList.toggle('selecionada', sel.checked);
  sel.addEventListener('change', () => {
    if (sel.checked) selecao.ids.add(p.id); else selecao.ids.delete(p.id);
    linha.classList.toggle('selecionada', sel.checked);
    desenharSelecao();
  });
  const mais = h('button', { type: 'button', class: 'vb-aqui', 'aria-label': `Novo produto abaixo de ${p.nome || 'este produto'}`, title: 'Novo produto logo abaixo deste', html: ICONE_MAIS,
    onclick: () => novoProdutoAqui(p) });
  // "+" e "×" são contextuais: aparecem ao passar o mouse, ao tocar na linha ou com o foco nela (CSS)
  linha.append(alca, sel, img, nome, preco, prio, del, editorTags(p, linha), mais);
  return linha;
}

/** Produtos de um contêiner, na ordem escolhida; com "agrupar", em subgrupos pela 1ª tag. */
function corpoProdutos(ps, opcoes, projetos) {
  if (!tela.agrupar) return ps.map((p) => linhaProduto(p, opcoes));
  const grupos = new Map();
  for (const p of ps) {
    const k = p.tags.length ? chave(p.tags[0]) : '';
    if (!grupos.has(k)) grupos.set(k, { tag: p.tags[0] || null, ps: [] });
    grupos.get(k).ps.push(p);
  }
  const ordem = [...grupos.keys()].sort((a, b) => (a === '') - (b === '') || a.localeCompare(b));
  return ordem.flatMap((k) => {
    const g = grupos.get(k);
    return [
      h('p', { class: 'vb-subgrupo' }, g.tag ? chipTag(g.tag) : h('span', { class: 'vb-tag vb-tag-sem' }, 'Sem tag'), h('small', null, g.ps.length)),
      ...g.ps.map((p) => linhaProduto(p, opcoes))];
  });
}

function caixaProjeto(j, dentro, opcoes, projetos) {
  const nome = h('input', { type: 'text', class: 'vb-pnome', id: `vb-pnome-${j.id}`, 'aria-label': 'Nome do projeto', placeholder: 'Nome do projeto', autocomplete: 'off' });
  nome.value = j.nome;
  nome.addEventListener('input', () => {
    d.definir_nome_projeto(j.id, nome.value);
    agendar();
  });
  const prio = h('select', { 'aria-label': 'Prioridade do projeto' }, opcoesPrioridade(opcoes));
  prio.value = String(j.prioridade);
  prio.addEventListener('change', () => { d.definir_prioridade_projeto(j.id, Number(prio.value)); atualizar(); });
  const del = h('button', { type: 'button', class: 'vb-del', 'aria-label': `Desfazer o projeto ${j.nome || 'sem nome'}`, title: 'Desfazer o projeto (os produtos ficam como avulsos)', html: ICONE_X,
    onclick: () => { d.remover_projeto(j.id, false); desenharLista(); atualizar(); } });
  return h('div', { class: 'vb-projeto', id: `vb-projeto-${j.id}`, 'data-projeto': j.id, 'data-travado': j.travado ? 'true' : null },
    h('div', { class: 'vb-projeto-topo' },
      h('span', { class: 'vb-projeto-tag' }, 'Projeto'),
      nome, prio, del),
    h('div', { class: 'vb-projeto-corpo vb-alvo', 'data-projeto': j.id },
      dentro.length ? corpoProdutos(dentro, opcoes, projetos)
        : h('p', { class: 'vb-vazio' }, 'Projeto vazio. Arraste produtos para cá pela alça ⠿ ou use “+ Produto neste projeto”.')),
    h('div', { class: 'vb-projeto-pe' },
      h('button', { type: 'button', class: 'bt-leve', onclick: () => {
        const id = d.adicionar_em(0, true, j.id); limparFiltro(); desenharLista(); atualizar(); const n = $(`vb-nome-${id}`); if (n) n.focus();
      } }, '+ Produto neste projeto'),
      h('span', { class: 'vb-projeto-total', id: `vb-ptotal-${j.id}` })));
}

/** "+" de uma linha: produto novo logo abaixo, no mesmo projeto. Para continuar à vista, ele
 *  herda a tag do filtro (ou, com "agrupar por tag", a tag do grupo). */
function novoProdutoAqui(p) {
  const id = d.adicionar_em(p.id, true, 0);
  const tag = filtro.tag ? lerTagOriginal(filtro.tag) : tela.agrupar && p.tags.length ? p.tags[0] : null;
  if (tag) d.definir_tags(id, tag);
  filtro.texto = ''; const b = $('vb-busca'); if (b) b.value = '';
  desenharLista(); atualizar();
  const n = $(`vb-nome-${id}`); if (n) { n.focus(); n.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
}
const lerTagOriginal = (k) => (JSON.parse(d.tags()).find((t) => chave(t.tag) === k) || {}).tag || null;

/* ---------- Seleção: recortar ou duplicar vários produtos para um projeto ---------- */
function alternarSelecao(ligar) {
  selecao.ativa = ligar;
  if (!ligar) selecao.ids.clear();
  $('vb-selecionar').setAttribute('aria-pressed', String(ligar));
  $('vb-selecionar').textContent = ligar ? 'Concluir seleção' : 'Selecionar';
  desenharLista();
  desenharSelecao();
  if (ligar) avisoSelecao('Marque os produtos e escolha para onde levar.');
}
function avisoSelecao(texto) { const m = $('vb-sel-msg'); if (m) m.textContent = texto; }
function desenharSelecao() {
  const barra = $('vb-selecao');
  if (!barra) return;
  const existe = new Set(JSON.parse(d.produtos()).map((p) => p.id));
  for (const id of [...selecao.ids]) if (!existe.has(id)) selecao.ids.delete(id);
  barra.hidden = !selecao.ativa || tela.aba !== 'lista';
  $('vb-movel').hidden = selecao.ativa || tela.aba !== 'lista';
  const n = selecao.ids.size;
  $('vb-sel-n').textContent = n === 0 ? 'Nenhum selecionado' : n === 1 ? '1 selecionado' : `${n} selecionados`;
  const destino = $('vb-sel-destino');
  const atual = destino.value;
  const projetos = JSON.parse(d.projetos());
  destino.replaceChildren(
    h('option', { value: 'novo' }, '+ Novo projeto com eles'),
    ...projetos.map((j) => h('option', { value: String(j.id) }, `Projeto: ${j.nome.trim() || 'sem nome'}`)),
    h('option', { value: '0' }, 'Avulsos (fora de projetos)'));
  if ([...destino.options].some((o) => o.value === atual)) destino.value = atual;
  $('vb-sel-nome').hidden = destino.value !== 'novo';
  barra.querySelectorAll('.vb-sel-acao').forEach((b) => { b.disabled = n === 0; });
}
function aplicarSelecao(copiar) {
  const ids = JSON.stringify([...selecao.ids]);
  const n = selecao.ids.size;
  if (!n) return;
  const destino = $('vb-sel-destino').value;
  const verbo = copiar ? (n === 1 ? 'duplicado' : 'duplicados') : (n === 1 ? 'movido' : 'movidos');
  const qts = n === 1 ? '1 produto' : `${n} produtos`;
  let foco = null;
  if (destino === 'novo') {
    const nome = $('vb-sel-nome').value.trim() || 'Novo projeto';
    const j = d.projeto_com(ids, nome, copiar);
    foco = `vb-pnome-${j}`;
    avisoSelecao(`${qts} ${verbo} para o novo projeto “${nome}”.`);
    $('vb-sel-nome').value = '';
  } else {
    const j = Number(destino);
    d.levar(ids, j, copiar);
    const nome = j ? (JSON.parse(d.projetos()).find((x) => x.id === j) || {}).nome || 'sem nome' : '';
    avisoSelecao(j ? `${qts} ${verbo} para “${nome}”.` : `${qts} ${verbo} para os avulsos.`);
    foco = j ? `vb-projeto-${j}` : 'vb-avulsos';
  }
  selecao.ids.clear();
  desenharLista(); atualizar(); desenharSelecao();
  const el = foco && $(foco);
  if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
function barraSelecao() {
  const destino = h('select', { id: 'vb-sel-destino', 'aria-label': 'Para onde levar os selecionados', onchange: desenharSelecao });
  return h('div', { class: 'vb-selecao', id: 'vb-selecao', role: 'region', 'aria-label': 'Produtos selecionados', hidden: true },
    h('div', { class: 'vb-sel-linha' },
      h('strong', { id: 'vb-sel-n' }, ''),
      h('button', { type: 'button', class: 'bt-leve vb-sel-mini', title: 'Marca todos os produtos que estão à vista (respeita o filtro)', onclick: () => {
        document.querySelectorAll('#vb-lista .vb-linha:not([hidden])').forEach((l) => selecao.ids.add(Number(l.dataset.id)));
        desenharLista(); desenharSelecao();
      } }, 'Marcar todos'),
      h('button', { type: 'button', class: 'bt-leve vb-sel-mini', onclick: () => { selecao.ids.clear(); desenharLista(); desenharSelecao(); } }, 'Desmarcar'),
      h('button', { type: 'button', class: 'vb-del vb-sel-fechar', 'aria-label': 'Sair da seleção', title: 'Sair da seleção', html: ICONE_X, onclick: () => alternarSelecao(false) })),
    h('div', { class: 'vb-sel-linha' },
      h('label', { class: 'vb-rotulo vb-sel-rotulo', for: 'vb-sel-destino' }, 'Levar para'), destino,
      h('input', { type: 'text', id: 'vb-sel-nome', class: 'vb-sel-nome', placeholder: 'Nome do novo projeto', 'aria-label': 'Nome do novo projeto', autocomplete: 'off' })),
    h('div', { class: 'vb-sel-linha' },
      h('button', { type: 'button', class: 'btn vb-sel-acao', title: 'Tira os produtos de onde estão e põe no destino', onclick: () => aplicarSelecao(false) }, 'Recortar para lá'),
      h('button', { type: 'button', class: 'btn btn-contorno vb-sel-acao', title: 'Deixa os originais e põe cópias no destino (as cópias começam sem mínimo travado)', onclick: () => aplicarSelecao(true) }, 'Duplicar lá')),
    h('p', { class: 'vb-sel-msg', id: 'vb-sel-msg', role: 'status' }));
}

function desenharLista() {
  const lista = $('vb-lista');
  const ordem = JSON.parse(d.ordem_produtos(tela.ordem));
  const pos = new Map(ordem.map((id, k) => [id, k]));
  const produtos = JSON.parse(d.produtos()).sort((a, b) => pos.get(a.id) - pos.get(b.id));
  const projetos = JSON.parse(d.projetos());
  lista.parentElement.classList.toggle('com-projetos', projetos.length > 0);
  lerTags();
  desenharFiltroTags();
  desenharGerenciador();
  $('vb-ordem-dica').hidden = reordenavel() || selecao.ativa || !d.total_produtos();
  lista.classList.toggle('vb-blocos', tela.exibir === 'blocos');
  if (!produtos.length && !projetos.length) {
    lista.replaceChildren(h('div', { class: 'vb-como' },
      h('p', null, h('strong', null, 'Nenhum objetivo de compra ainda.'), ' Use “+ Produto” para cada coisa que você quer comprar, ou “+ Projeto” para juntar várias compras de um mesmo plano (como uma reforma). Também dá para trazer uma planilha com “Importar (.CSV)”, no alto.'),
      h('ol', null,
        h('li', null, h('b', null, 'Nome: '), 'o que você quer comprar (ex.: fone de ouvido, cadeira de escritório).'),
        h('li', null, h('b', null, 'Preço: '), 'quanto custa hoje, arredondado para cima (R$ 289,90 → R$ 290).'),
        h('li', null, h('b', null, 'Prioridade: '), 'de 1 a 5; quanto maior, antes a verba chega nele. Trave um valor mínimo se quiser reservar uma parte para ele.'),
        h('li', null, h('b', null, 'Verba: '), 'no campo da verba, coloque quanto você já tem guardado para esses objetivos. A sobra do Caminho das finanças é somada aqui no fechamento do período.'))));
    aplicarFiltro();
    return;
  }
  const opcoes = JSON.parse(d.pesos());
  const avulsos = produtos.filter((p) => !p.projeto);
  const partes = projetos.map((j) => caixaProjeto(j, produtos.filter((p) => p.projeto === j.id), opcoes, projetos));
  if (projetos.length) partes.push(h('p', { class: 'vb-rotulo vb-avulsos', id: 'vb-avulsos' }, 'Produtos avulsos'));
  partes.push(h('div', { class: 'vb-avulsos-lista vb-alvo', 'data-projeto': 0 },
    avulsos.length ? corpoProdutos(avulsos, opcoes, projetos)
      : projetos.length ? h('p', { class: 'vb-vazio' }, 'Nenhum produto avulso.') : null));
  partes.push(h('p', { class: 'vb-vazio', id: 'vb-sem-resultado', hidden: true }, 'Nenhum produto com esse filtro.'));
  lista.replaceChildren(...partes);
  aplicarFiltro();
}

/* ---------- Mudar a ordem: arrastar pela alça ou setas do teclado ---------- */
function moverPeloTeclado(e, id) {
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown' && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  if (!reordenavel()) return;
  const acima = e.key === 'ArrowUp' || e.key === 'ArrowLeft';
  e.preventDefault();
  const linha = $(`vb-linha-${id}`);
  const irmaos = [...linha.parentElement.querySelectorAll(':scope > .vb-linha')];
  const k = irmaos.indexOf(linha);
  const alvo = irmaos[acima ? k - 1 : k + 1];
  if (!alvo) return;
  d.mover(id, Number(alvo.dataset.id), !acima, Number(linha.dataset.projeto));
  desenharLista(); atualizar();
  const a = document.querySelector(`#vb-linha-${id} .vb-alca`); if (a) a.focus();
}

/** Rola a página quando o dedo ou o mouse chega perto da borda durante o arrasto. */
function rolarPerto(ev) {
  if (ev.clientY < 70) window.scrollBy(0, -14);
  else if (ev.clientY > window.innerHeight - 70) window.scrollBy(0, 14);
}
function comecarArrasto(e, linha) {
  if (!arrastavel() || e.button > 0) return;
  e.preventDefault();
  const alca = e.currentTarget;
  try { alca.setPointerCapture(e.pointerId); } catch (_) { /* ok */ }
  linha.classList.add('arrastando');
  document.body.classList.add('vb-arrastando');
  let alvo = null;
  const limpar = () => document.querySelectorAll('.solta-antes, .solta-depois, .solta-dentro').forEach((x) => x.classList.remove('solta-antes', 'solta-depois', 'solta-dentro'));
  const mover = (ev) => {
    limpar();
    alvo = null;
    const el = document.elementFromPoint(ev.clientX, ev.clientY);
    // sobre a própria linha: soltar ali não muda nada
    if (!el || linha.contains(el)) return;
    const outra = el.closest('#vb-lista .vb-linha');
    if (outra && outra !== linha && reordenavel()) {
      const r = outra.getBoundingClientRect();
      const depois = tela.exibir === 'blocos' ? ev.clientX > r.left + r.width / 2 : ev.clientY > r.top + r.height / 2;
      outra.classList.add(depois ? 'solta-depois' : 'solta-antes');
      alvo = { id: Number(outra.dataset.id), depois, projeto: Number(outra.dataset.projeto) };
      rolarPerto(ev);
      return;
    }
    const caixa = el.closest('#vb-lista .vb-alvo, #vb-lista .vb-projeto, #vb-avulsos');
    if (caixa) {
      const projeto = Number(caixa.dataset.projeto || 0);
      const corpo = caixa.matches('.vb-alvo') ? caixa : caixa.querySelector('.vb-alvo') || caixa.nextElementSibling;
      if (corpo) corpo.classList.add('solta-dentro');
      alvo = { id: 0, depois: false, projeto };
    }
    rolarPerto(ev);
  };
  const soltar = () => {
    alca.removeEventListener('pointermove', mover);
    alca.removeEventListener('pointerup', soltar);
    alca.removeEventListener('pointercancel', soltar);
    limpar();
    linha.classList.remove('arrastando');
    document.body.classList.remove('vb-arrastando');
    if (!alvo) return;
    const id = Number(linha.dataset.id);
    // fora da ordem manual só muda de contêiner: se já está nele, nada a fazer
    if (!alvo.id && alvo.projeto === Number(linha.dataset.projeto) && !reordenavel()) return;
    d.mover(id, alvo.id, alvo.depois, alvo.projeto);
    desenharLista(); atualizar();
    const nova = $(`vb-linha-${id}`);
    if (nova) { nova.classList.add('acabou-de-entrar'); setTimeout(() => nova.classList.remove('acabou-de-entrar'), 900); }
  };
  alca.addEventListener('pointermove', mover);
  alca.addEventListener('pointerup', soltar);
  alca.addEventListener('pointercancel', soltar);
}

/* ---------- Filtro da lista: por tag e por nome ---------- */
function desenharFiltroTags() {
  const tags = lerTags();
  if (filtro.tag && !tags.some((t) => chave(t.tag) === filtro.tag)) filtro.tag = null;
  const botao = (rotulo, valor, n, cor) => h('button', { type: 'button', class: 'vb-filtro-tag', 'data-cor': cor, 'aria-pressed': String(filtro.tag === valor),
    onclick: () => { filtro.tag = filtro.tag === valor ? null : valor; desenharFiltroTags(); aplicarFiltro(); } },
    cor && h('i', { class: 'vb-ponto', 'aria-hidden': 'true' }), rotulo, n != null && h('small', null, n));
  $('vb-filtro-tags').replaceChildren(
    botao('Todas', null),
    ...tags.map((t) => botao(t.tag, chave(t.tag), t.produtos, t.cor)));
  $('vb-filtro').hidden = !tags.length && !d.total_produtos();
  $('vb-tags-sugestoes').replaceChildren(...tags.map((t) => h('option', { value: t.tag })));
}

function aplicarFiltro() {
  const texto = chave(filtro.texto);
  const ativo = !!(filtro.tag || texto);
  let visiveis = 0;
  document.querySelectorAll('#vb-lista .vb-linha').forEach((l) => {
    const nome = chave(l.querySelector('.vb-nome').value);
    const ok = (!filtro.tag || l.dataset.tags.split('|').includes(filtro.tag)) && (!texto || nome.includes(texto) || l.dataset.tags.split('|').some((t) => t && t.includes(texto)));
    l.hidden = !ok;
    if (ok) visiveis++;
  });
  document.querySelectorAll('#vb-lista .vb-projeto').forEach((c) => {
    const temLinha = !!c.querySelector('.vb-linha:not([hidden])');
    const nomeOk = texto && !filtro.tag && chave(c.querySelector('.vb-pnome').value).includes(texto);
    if (nomeOk) c.querySelectorAll('.vb-linha').forEach((l) => { if (l.hidden) { l.hidden = false; visiveis++; } });
    c.hidden = ativo && !temLinha && !nomeOk;
    c.querySelectorAll('.vb-projeto-corpo > .vb-vazio').forEach((v) => { v.hidden = ativo; });
  });
  // subtítulos de tag sem nenhuma linha visível somem
  document.querySelectorAll('#vb-lista .vb-subgrupo').forEach((s) => {
    let n = s.nextElementSibling, algum = false;
    while (n && n.classList.contains('vb-linha')) { if (!n.hidden) algum = true; n = n.nextElementSibling; }
    s.hidden = !algum;
  });
  const avulsos = document.querySelector('#vb-lista .vb-avulsos-lista');
  const rotulo = $('vb-avulsos');
  if (rotulo) rotulo.hidden = ativo && !(avulsos && avulsos.querySelector('.vb-linha:not([hidden])'));
  if (avulsos) avulsos.querySelectorAll(':scope > .vb-vazio').forEach((v) => { v.hidden = ativo; });
  const sem = $('vb-sem-resultado');
  if (sem) sem.hidden = !ativo || visiveis > 0;
  const info = $('vb-filtro-info');
  info.hidden = !ativo;
  info.textContent = ativo ? `Mostrando ${visiveis} de ${d.total_produtos()} produtos.` : '';
}
function limparFiltro() {
  filtro.tag = null; filtro.texto = '';
  const b = $('vb-busca'); if (b) b.value = '';
}

/* ---------- Gerenciar tags: cor, nome, apagar ---------- */
function desenharGerenciador() {
  const tags = JSON.parse(d.tags());
  const cores = JSON.parse(d.cores());
  const caixa = $('vb-tags-gerenciar');
  $('vb-tags-gerenciar-n').textContent = tags.length ? ` (${tags.length})` : '';
  caixa.hidden = !tags.length;
  const aberto = caixa.open;
  $('vb-tags-gerenciar-lista').replaceChildren(...tags.map((t) => {
    const nome = h('input', { type: 'text', class: 'vb-gtag-nome', value: t.tag, 'aria-label': `Nome da tag ${t.tag}`, autocomplete: 'off' });
    nome.addEventListener('change', () => {
      if (!nome.value.trim() || chave(nome.value) === chave(t.tag) && nome.value.trim() === t.tag) { nome.value = t.tag; return; }
      if (filtro.tag === chave(t.tag)) filtro.tag = chave(nome.value);
      d.renomear_tag(t.tag, nome.value); desenharLista(); atualizar();
    });
    const amostras = h('div', { class: 'vb-gtag-cores', role: 'radiogroup', 'aria-label': `Cor da tag ${t.tag}` },
      cores.map((c) => h('button', { type: 'button', class: 'vb-cor', role: 'radio', 'data-cor': c, title: c, 'aria-label': c, 'aria-checked': String(t.cor === c),
        onclick: () => { d.definir_cor_tag(t.tag, c); desenharLista(); atualizar(); } })),
      t.escolhida && h('button', { type: 'button', class: 'vb-cor-auto', title: 'Voltar para a cor automática',
        onclick: () => { d.definir_cor_tag(t.tag, ''); desenharLista(); atualizar(); } }, 'auto'));
    return h('div', { class: 'vb-gtag' },
      h('span', { class: 'vb-tag', 'data-cor': t.cor }, t.tag), nome,
      h('small', { class: 'vb-gtag-n' }, `${t.produtos} ${t.produtos === 1 ? 'produto' : 'produtos'}`),
      amostras,
      h('button', { type: 'button', class: 'vb-del', 'aria-label': `Apagar a tag ${t.tag} de todos os produtos`, title: 'Apagar a tag de todos os produtos', html: ICONE_X,
        onclick: () => {
          if (!confirm(`Tirar a tag “${t.tag}” de ${t.produtos} ${t.produtos === 1 ? 'produto' : 'produtos'}?`)) return;
          d.apagar_tag(t.tag); desenharLista(); atualizar();
        } }));
  }));
  caixa.open = aberto;
}

/* ---------- Imagem do produto: clipart ou imagem própria ---------- */
let seletorId = null;
function abrirSeletor(id) {
  seletorId = id;
  const p = JSON.parse(d.produtos()).find((x) => x.id === id);
  if (!p) return;
  const dlg = $('vb-seletor');
  $('vb-seletor-titulo').textContent = `Imagem de ${p.nome.trim() || 'produto sem nome'}`;
  $('vb-seletor-busca').value = '';
  $('vb-seletor-msg').hidden = true;
  $('vb-seletor-tirar').hidden = !p.imagem;
  const sug = sugerirIcones(p.nome);
  $('vb-seletor-sugestoes-bloco').hidden = !sug.length;
  $('vb-seletor-sugestoes').replaceChildren(...sug.slice(0, 8).map((i) => botaoIcone(i, p.imagem)));
  desenharGradeIcones('', p.imagem);
  if (typeof dlg.showModal === 'function') { try { dlg.showModal(); } catch (_) { dlg.setAttribute('open', ''); } }
  else dlg.setAttribute('open', '');
  $('vb-seletor-busca').focus();
}
function fecharSeletor() {
  const dlg = $('vb-seletor');
  if (typeof dlg.close === 'function' && dlg.open) dlg.close(); else dlg.removeAttribute('open');
  const b = document.querySelector(`#vb-linha-${seletorId} .vb-img`); if (b) b.focus();
}
function botaoIcone(i, atual) {
  return h('button', { type: 'button', class: 'vb-icone-opcao', 'aria-pressed': String(atual === `icone:${i.id}`), title: i.rotulo,
    onclick: () => escolherImagem(`icone:${i.id}`) },
    h('span', { class: 'vb-clipart', html: svgIcone(i.id) }), h('small', null, i.rotulo));
}
function desenharGradeIcones(texto, atual) {
  const alvo = $('vb-seletor-icones');
  if (!texto.trim()) {
    // Sem busca: um bloco por categoria.
    const porId = new Map(ICONES.map((i) => [i.id, i]));
    alvo.replaceChildren(...GRUPOS.map((g) => h('section', { class: 'vb-icones-grupo' },
      h('h3', { class: 'vb-icones-grupo-nome' }, g.nome),
      h('div', { class: 'vb-icones-grade' }, g.ids.map((id) => porId.get(id)).filter(Boolean).map((i) => botaoIcone(i, atual))))));
    return;
  }
  const lista = buscarIcones(texto);
  alvo.replaceChildren(lista.length ? h('div', { class: 'vb-icones-grade' }, lista.map((i) => botaoIcone(i, atual)))
    : h('p', { class: 'vb-vazio' }, 'Nenhum ícone com esse nome.'));
}
function escolherImagem(valor) {
  if (seletorId == null) return;
  if (!d.definir_imagem(seletorId, valor)) { avisoSeletor('Essa imagem não pôde ser usada.', true); return; }
  fecharSeletor();
  desenharLista(); atualizar();
  const b = document.querySelector(`#vb-linha-${seletorId} .vb-img`); if (b) b.focus();
}
function avisoSeletor(texto, erro) {
  const m = $('vb-seletor-msg');
  m.textContent = texto; m.classList.toggle('erro', !!erro); m.hidden = !texto;
}
/** Reduz a imagem enviada para 160×160 (recorte central) e, se pedido, deixa em preto e branco. */
function prepararImagem(arquivo, pretoBranco) {
  return new Promise((ok, erro) => {
    if (!/^image\//.test(arquivo.type)) { erro(new Error('Escolha um arquivo de imagem (PNG, JPEG, WebP, GIF…).')); return; }
    if (arquivo.size > 15_000_000) { erro(new Error('A imagem é grande demais (mais de 15 MB).')); return; }
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const L = 160;
      const c = document.createElement('canvas');
      c.width = L; c.height = L;
      const g = c.getContext('2d');
      const lado = Math.min(img.naturalWidth, img.naturalHeight);
      g.fillStyle = '#fff'; g.fillRect(0, 0, L, L);
      g.drawImage(img, (img.naturalWidth - lado) / 2, (img.naturalHeight - lado) / 2, lado, lado, 0, 0, L, L);
      if (pretoBranco) {
        // tons de cinza com um pouco mais de contraste (funciona em todos os navegadores)
        const px = g.getImageData(0, 0, L, L);
        const a = px.data;
        for (let k = 0; k < a.length; k += 4) {
          const y = 0.299 * a[k] + 0.587 * a[k + 1] + 0.114 * a[k + 2];
          a[k] = a[k + 1] = a[k + 2] = Math.max(0, Math.min(255, (y - 128) * 1.2 + 128));
        }
        g.putImageData(px, 0, 0);
      }
      let dados = c.toDataURL('image/webp', 0.82);
      if (!dados.startsWith('data:image/webp')) dados = c.toDataURL('image/jpeg', 0.82);
      ok(dados);
    };
    img.onerror = () => { URL.revokeObjectURL(url); erro(new Error('Não foi possível abrir essa imagem.')); };
    img.src = url;
  });
}
function montarSeletor() {
  const busca = h('input', { type: 'search', id: 'vb-seletor-busca', class: 'vb-busca', placeholder: 'Buscar ícone (ex.: carro, saúde, presente)', 'aria-label': 'Buscar ícone', autocomplete: 'off' });
  busca.addEventListener('input', () => {
    const p = JSON.parse(d.produtos()).find((x) => x.id === seletorId);
    desenharGradeIcones(busca.value, p && p.imagem);
  });
  const arquivo = h('input', { type: 'file', accept: 'image/*', hidden: true });
  const pb = h('input', { type: 'checkbox', id: 'vb-seletor-pb' });
  arquivo.addEventListener('change', () => {
    const f = arquivo.files[0]; arquivo.value = '';
    if (!f) return;
    avisoSeletor('Preparando a imagem…');
    prepararImagem(f, pb.checked).then(escolherImagem, (e) => avisoSeletor(e.message, true));
  });
  const dlg = h('dialog', { id: 'vb-seletor', class: 'vb-seletor', 'aria-labelledby': 'vb-seletor-titulo' },
    h('div', { class: 'vb-seletor-topo' },
      h('h2', { id: 'vb-seletor-titulo' }, 'Imagem do produto'),
      h('button', { type: 'button', class: 'vb-del', 'aria-label': 'Fechar', html: ICONE_X, onclick: fecharSeletor })),
    h('div', { class: 'vb-seletor-proprio' },
      h('button', { type: 'button', class: 'btn', onclick: () => arquivo.click() }, 'Enviar imagem própria…'),
      h('label', { class: 'vb-check', for: 'vb-seletor-pb' }, pb, ' em preto e branco'),
      h('button', { type: 'button', class: 'bt-leve', id: 'vb-seletor-tirar', onclick: () => escolherImagem('') }, 'Sem imagem'),
      arquivo),
    h('p', { class: 'vb-arquivo-msg', id: 'vb-seletor-msg', role: 'status', hidden: true }),
    h('div', { id: 'vb-seletor-sugestoes-bloco' },
      h('p', { class: 'vb-rotulo' }, 'Sugestões pelo nome'),
      h('div', { class: 'vb-icones-grade', id: 'vb-seletor-sugestoes' })),
    h('p', { class: 'vb-rotulo' }, `Ícones (${ICONES.length})`),
    busca,
    h('div', { id: 'vb-seletor-icones' }),
    h('p', { class: 'vb-arquivo-dica' }, 'A imagem enviada é recortada no centro e reduzida para 160×160, e fica salva junto da lista (também no CSV).'));
  dlg.addEventListener('click', (e) => { if (e.target === dlg) fecharSeletor(); });
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); fecharSeletor(); });
  return dlg;
}

/* ---------- Resultado ---------- */
function linhaResultado(i, opcoes) {
  const tipo = i.projeto ? 'projeto' : 'produto';
  return h('div', { class: `vb-item${i.projeto ? ' vb-item-projeto' : ''}` },
    h('button', { type: 'button', class: 'vb-trava', 'data-id': i.id, 'data-tipo': tipo, 'aria-pressed': String(i.travado),
      'aria-label': i.rotulo_trava, title: i.travado ? 'Destravar o mínimo' : 'Travar este valor como mínimo', html: i.travado ? ICONE_FECHADO : ICONE_ABERTO }),
    h('span', { class: 'vb-item-nome' },
      h('span', { class: 'vb-item-cab' },
        imagemEl(i.imagem, 'vb-item-img'),
        opcoes.chip && h('span', { class: 'vb-pchip vb-pchip-mini', 'data-p': i.prioridade, title: `Prioridade ${i.prioridade}` }, i.prioridade),
        h('span', { class: 'vb-item-texto' }, i.projeto && h('span', { class: 'vb-projeto-tag' }, 'Projeto'), i.nome,
          i.grupo && h('small', { class: 'vb-item-grupo' }, ` em ${i.grupo}`))),
      opcoes.tags && i.tags && h('span', { class: 'vb-item-tags' }, chips(i.tags))),
    h('span', { class: 'vb-item-valor' }, i.alocado, ' ', h('small', null, `/ ${i.preco}`)),
    h('div', { class: 'vb-item-barra' },
      h('div', { class: 'vb-trilho' }, h('i', { class: i.estado, style: `width:${(i.fracao * 100).toFixed(2)}%` }),
        i.marca_minimo != null && h('b', { class: 'vb-marca', style: `left:${(i.marca_minimo * 100).toFixed(2)}%`, 'aria-hidden': 'true' })),
      h('span', { class: `vb-selo ${i.estado}` }, i.etiqueta)),
    i.itens && h('div', { class: 'vb-subitens', role: 'group', 'aria-label': `Produtos do projeto ${i.nome}` },
      i.itens.map((sub) => linhaResultado(sub, { chip: true, tags: opcoes.tags }))));
}

function porPrioridade(r) {
  return r.faixas.map((f) => h('div', { class: 'vb-faixa' },
    h('div', { class: 'vb-faixa-topo' },
      h('span', { class: 'vb-faixa-titulo' },
        h('span', { class: 'vb-pchip', 'data-p': f.prioridade }, f.prioridade),
        `Prioridade ${f.prioridade} `, h('small', null, `peso ×${f.peso}`)),
      h('span', { class: 'vb-faixa-soma' }, f.soma)),
    f.itens.map((i) => linhaResultado(i, { tags: true }))));
}

function porTag(r) {
  return [
    h('p', { class: 'vb-nota' }, 'As tags não mudam a divisão: aqui a mesma distribuição aparece agrupada por assunto. Um produto com duas tags aparece nos dois grupos.'),
    ...r.por_tag.map((g) => h('div', { class: 'vb-faixa vb-faixa-tag', 'data-cor': g.tag ? corDe(g.tag) : null },
      h('div', { class: 'vb-faixa-topo' },
        h('span', { class: 'vb-faixa-titulo' },
          g.tag ? chipTag(g.tag, 'vb-tag-grande') : h('span', { class: 'vb-tag vb-tag-grande vb-tag-sem' }, 'Sem tag'),
          h('small', null, `${g.itens.length} ${g.itens.length === 1 ? 'produto' : 'produtos'}`)),
        h('span', { class: 'vb-faixa-soma' }, g.soma)),
      h('div', { class: 'vb-trilho vb-trilho-grupo', role: 'img', 'aria-label': `${Math.round(g.fracao * 100)}% coberto` },
        h('i', { class: g.fracao >= 1 ? 'ok' : 'parcial', style: `width:${(g.fracao * 100).toFixed(2)}%` })),
      g.itens.map((i) => linhaResultado(i, { chip: true, tags: false }))))];
}

function atualizar(focar) {
  guardar();
  const r = JSON.parse(d.resultado(tela.ordem));
  $('vb-necessario').textContent = r.necessario;
  $('vb-travado').textContent = r.travado;
  $('vb-distribuido').textContent = r.distribuido;
  $('vb-sobra-rotulo').textContent = r.sobra_rotulo;
  $('vb-sobra').textContent = r.sobra;
  $('vb-barra-l').style.width = r.barra_travado.toFixed(2) + '%';
  $('vb-barra-a').style.width = r.barra_livre.toFixed(2) + '%';
  $('vb-barra').setAttribute('aria-label', r.barra_rotulo);
  const aviso = $('vb-aviso');
  aviso.hidden = !r.aviso;
  aviso.textContent = r.aviso || '';

  // marca na lista quem está travado e atualiza o total de cada projeto
  const todos = r.faixas.flatMap((f) => f.itens.flatMap((i) => [i, ...(i.itens || [])]));
  const travados = new Set(todos.filter((i) => i.travado && !i.projeto).map((i) => i.id));
  const pTravados = new Set(todos.filter((i) => i.travado && i.projeto).map((i) => i.id));
  document.querySelectorAll('#vb-lista .vb-linha').forEach((l) => l.toggleAttribute('data-travado', travados.has(Number(l.dataset.id))));
  document.querySelectorAll('#vb-lista .vb-projeto').forEach((c) => c.toggleAttribute('data-travado', pTravados.has(Number(c.dataset.projeto))));
  for (const j of JSON.parse(d.projetos())) {
    const t = $(`vb-ptotal-${j.id}`);
    if (t) t.textContent = `${j.total_produtos} ${j.total_produtos === 1 ? 'produto' : 'produtos'} · ${j.total}`;
  }
  $('vb-contagem').textContent = d.resumo();
  $('vb-movel-dist').textContent = r.distribuido;
  $('vb-movel-sobra').textContent = `${r.sobra_rotulo} ${r.sobra}`;
  $('vb-movel-sobra').classList.toggle('falta', r.sobra_rotulo === 'Falta');
  $('vb-movel-l').style.width = r.barra_travado.toFixed(2) + '%';
  $('vb-movel-a').style.width = r.barra_livre.toFixed(2) + '%';
  const coberto = Math.min(100, Math.round(r.barra_travado + r.barra_livre));
  $('vb-guia-pct').textContent = r.vazio ? '' : `${coberto}%`;
  $('vb-guia-pct').title = r.barra_rotulo || '';

  document.querySelectorAll('.vb-aba').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.visao === tela.visao)));
  const out = $('vb-resultado');
  if (r.vazio) {
    out.replaceChildren(h('p', { class: 'vb-vazio' }, 'Cadastre produtos com preço para ver a distribuição.'));
    return;
  }
  out.replaceChildren(...(tela.visao === 'tag' ? porTag(r) : porPrioridade(r)));
  if (focar) {
    const b = out.querySelector(`.vb-trava[data-tipo="${focar.tipo}"][data-id="${focar.id}"]`);
    if (b) b.focus();
  }
}

/* ---------- Celular: barra fixa com o resumo ----------
   No celular o resultado fica depois da lista. A barra mostra quanto foi distribuído e
   quanto falta (ou sobra) enquanto se edita, e leva à distribuição e de volta à lista. */
function barraMovel() {
  return h('div', { class: 'vb-movel', id: 'vb-movel' },
    h('div', { class: 'vb-movel-info', 'aria-live': 'off' },
      h('span', { class: 'vb-movel-linha' }, h('span', null, h('b', { id: 'vb-movel-dist' }, '—'), h('small', null, ' distribuídos')), h('span', { class: 'vb-movel-sobra', id: 'vb-movel-sobra' })),
      h('span', { class: 'vb-barra vb-movel-barra', 'aria-hidden': 'true' }, h('i', { class: 'l', id: 'vb-movel-l' }), h('i', { class: 'a', id: 'vb-movel-a' }))),
    h('button', { type: 'button', class: 'btn vb-movel-ir', id: 'vb-movel-ir', onclick: () => mudarAba('distribuicao', true) }, 'Ver distribuição'));
}

/* ---------- Abas da ferramenta: a lista e a distribuição ---------- */
const GUIAS = [['lista', [h('span', null, 'Objetivos', h('span', { class: 'vb-guia-longo' }, ' de compra'))]], ['distribuicao', ['Distribuição']]];
function guias() {
  const barra = h('div', { class: 'vb-guias-abas', role: 'tablist', 'aria-label': 'Hit Delights' },
    GUIAS.map(([id, rotulo]) => h('button', {
      type: 'button', role: 'tab', class: 'vb-guia', id: `vb-guia-${id}`, 'aria-controls': `vb-guia-painel-${id}`,
      onclick: () => mudarAba(id, true),
    }, ...rotulo, id === 'distribuicao' ? h('span', { class: 'vb-guia-n', id: 'vb-guia-pct' }) : null)));
  const salvar = h('button', { type: 'button', class: 'vb-salvar vb-arq-bt', id: 'vb-salvar', title: 'Salvar a lista numa planilha .csv (Ctrl+S)', onclick: salvarCsv },
    h('span', { html: ICONE_SALVAR }), h('span', { class: 'vb-arq-txt' }, 'Salvar (.CSV)'), h('span', { class: 'vb-salvar-ponto', 'aria-hidden': 'true' }));
  const escolher = h('input', { type: 'file', accept: '.csv,.txt,text/csv', hidden: true, id: 'vb-escolher' });
  escolher.addEventListener('change', () => { if (escolher.files[0]) importar(escolher.files[0], recarregarTudo); escolher.value = ''; });
  const importarBt = h('button', { type: 'button', class: 'vb-arq-bt', id: 'vb-importar', onclick: () => escolher.click(),
    title: 'Abrir uma planilha .csv (Excel, LibreOffice ou Google Planilhas) com as colunas Produto, Preço, Prioridade, Mínimo travado, Projeto, Tags e Imagem. Ela troca a lista atual.' },
    h('span', { html: ICONE_IMPORTAR }), h('span', { class: 'vb-arq-txt' }, 'Importar (.CSV)'));
  const busca = h('input', { type: 'search', id: 'vb-busca', class: 'vb-busca', placeholder: 'Pesquisar produtos', 'aria-label': 'Pesquisar produtos, projetos e tags', autocomplete: 'off', enterkeyhint: 'search' });
  busca.addEventListener('input', () => {
    if (tela.aba !== 'lista') mudarAba('lista', true);
    filtro.texto = busca.value;
    aplicarFiltro();
    // mostra o começo da lista filtrada (logo abaixo desta barra)
    const lista = $('vb-lista');
    if (lista && busca.value) {
      const topo = lista.getBoundingClientRect().top;
      const barraFim = $('vb-guias').getBoundingClientRect().bottom;
      if (topo < barraFim || topo > window.innerHeight * 0.7) window.scrollTo({ top: window.scrollY + topo - barraFim - 12, behavior: 'instant' });
    }
  });
  busca.addEventListener('keydown', (e) => { if (e.key === 'Escape' && busca.value) { busca.value = ''; filtro.texto = ''; aplicarFiltro(); } });
  const pesquisa = h('label', { class: 'vb-pesquisa' }, h('span', { class: 'vb-pesquisa-ic', html: ICONE_LUPA }), busca);
  barra.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const outra = tela.aba === 'lista' ? 'distribuicao' : 'lista';
    mudarAba(outra, true);
    $(`vb-guia-${outra}`).focus();
  });
  return h('div', { class: 'vb-guias', id: 'vb-guias' }, barra, h('div', { class: 'vb-guias-extra' }, pesquisa, importarBt, salvar, escolher));
}
// Cada aba lembra onde a pessoa parou; na primeira visita ela abre no começo (logo abaixo das abas).
const posicaoAba = {};
function mudarAba(id, rolar) {
  const antes = tela.aba;
  if (rolar && $(`vb-guia-painel-${antes}`) && !$(`vb-guia-painel-${antes}`).hidden) posicaoAba[antes] = window.scrollY;
  tela.aba = id === 'distribuicao' ? 'distribuicao' : 'lista';
  guardarTela();
  for (const [g] of GUIAS) {
    const ativa = g === tela.aba;
    const b = $(`vb-guia-${g}`);
    b.setAttribute('aria-selected', String(ativa));
    b.tabIndex = ativa ? 0 : -1;
    $(`vb-guia-painel-${g}`).hidden = !ativa;
  }
  $('vb-movel').hidden = tela.aba !== 'lista';
  desenharSelecao();
  raiz.classList.toggle('vb-na-lista', tela.aba === 'lista');
  if (rolar) {
    // As abas ficam presas no topo (sticky), então a posição delas na tela não diz se a página
    // rolou: mede pelo começo do painel. Rola sem animação, como quem troca de página.
    const topo = $('vb-guias');
    const painel = $(`vb-guia-painel-${tela.aba}`);
    const margem = parseFloat(getComputedStyle(topo).marginBottom) || 0;
    const inicio = Math.max(0, Math.round(painel.getBoundingClientRect().top + window.scrollY - topo.offsetHeight - margem));
    const guardada = posicaoAba[tela.aba];
    if (guardada != null && guardada >= inicio) window.scrollTo({ top: guardada, behavior: 'instant' });
    else if (window.scrollY > inicio) window.scrollTo({ top: inicio, behavior: 'instant' });
  }
}
function vigiarResultado() {
  const barra = $('vb-movel');
  // com o teclado aberto a barra só atrapalha
  raiz.addEventListener('focusin', (e) => { if (e.target.matches('input:not([type=checkbox]), select, textarea')) barra.classList.add('teclado'); });
  raiz.addEventListener('focusout', () => barra.classList.remove('teclado'));
}

/* ---------- Planilha CSV: exportar e importar ----------
   O conteúdo, a validação e as mensagens de erro vêm do Rust. */
function baixar(conteudo, nome, tipo) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = h('a', { href: url, download: nome });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const hoje = () => { const x = new Date(); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

/* Salvar CSV: no Chrome/Edge (File System Access) a pessoa escolhe o arquivo uma vez e os
   próximos cliques salvam por cima dele; nos outros navegadores, baixa a planilha. */
const CHAVE_SALVO = 'pp-verba-csv-salvo'; // marca (hash) do último CSV salvo, para o aviso de mudanças
let arquivoCsv = null;
function marca(texto) {
  let x = 2166136261;
  for (let i = 0; i < texto.length; i++) { x ^= texto.charCodeAt(i); x = Math.imul(x, 16777619); }
  return `${texto.length}-${(x >>> 0).toString(36)}`;
}
function marcarPendente(texto) {
  const b = $('vb-salvar');
  if (!b) return;
  let salvo = null;
  try { salvo = localStorage.getItem(CHAVE_SALVO); } catch (e) { /* ok */ }
  const pendente = marca(texto) !== salvo;
  b.classList.toggle('pendente', pendente);
  b.title = pendente
    ? `${salvo ? 'Há mudanças desde a última planilha salva' : 'A lista ainda não foi salva numa planilha'}. Salvar .csv (Ctrl+S)`
    : 'A planilha salva está em dia. Salvar .csv de novo (Ctrl+S)';
  b.setAttribute('aria-label', pendente ? 'Salvar CSV (há mudanças não salvas)' : 'Salvar CSV (em dia)');
}
function marcarSalvo(texto, msg) {
  try { localStorage.setItem(CHAVE_SALVO, marca(texto)); } catch (e) { /* ok */ }
  marcarPendente(texto);
  recado(msg);
}
async function salvarCsv() {
  const texto = d.exportar();
  const nome = `hit-delights-${hoje()}.csv`;
  if (typeof window.showSaveFilePicker === 'function') {
    try {
      if (!arquivoCsv) {
        arquivoCsv = await window.showSaveFilePicker({ suggestedName: nome, types: [{ description: 'Planilha CSV', accept: { 'text/csv': ['.csv'] } }] });
      }
      const w = await arquivoCsv.createWritable();
      await w.write(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
      await w.close();
      marcarSalvo(texto, `Salvo em “${arquivoCsv.name}”. Os próximos cliques salvam por cima do mesmo arquivo.`);
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return; // a pessoa cancelou
      arquivoCsv = null; // sem permissão (ex.: dentro de um iframe): baixa
    }
  }
  baixar(texto, nome, 'text/csv;charset=utf-8');
  marcarSalvo(texto, `Planilha baixada: ${nome}`);
}
let esperaRecado = 0;
function recado(texto, erro) {
  let n = $('vb-recado');
  if (!n) { n = h('p', { class: 'vb-recado', id: 'vb-recado', role: 'status' }); document.body.append(n); }
  n.textContent = texto;
  n.classList.toggle('erro', !!erro);
  n.hidden = false;
  clearTimeout(esperaRecado);
  esperaRecado = setTimeout(() => { n.hidden = true; }, erro ? 9000 : 5000);
}
let recarregarTudo = () => {};
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's' && d) {
    e.preventDefault();
    salvarCsv();
  }
});
function avisoArquivo(texto, erro) {
  if (texto) recado(texto, erro);
}
function importar(arquivo, aoTrocar) {
  if (arquivo.size > 20_000_000) { avisoArquivo('O arquivo é grande demais (mais de 20 MB).', true); return; }
  arquivo.text().then((texto) => {
    let novo;
    try { novo = d.importar(texto); } catch (e) {
      avisoArquivo(`Não foi possível abrir “${arquivo.name}”. ${(e && e.message) || e}`, true);
      return;
    }
    if ((d.total_produtos() || d.total_projetos()) && !confirm(`Trocar a lista atual (${d.resumo()}) pela da planilha (${novo.resumo()})?`)) { novo.free(); return; }
    d.free(); d = novo;
    aoTrocar();
    avisoArquivo(`Lista aberta de “${arquivo.name}”: ${d.resumo()}.`);
  }, () => avisoArquivo('Não foi possível ler o arquivo.', true));
}

/* ---------- Início ---------- */
async function iniciar() {
  try {
    await init();
  } catch (e) {
    raiz.replaceChildren(h('div', { class: 'vb-erro-geral' }, 'Não foi possível carregar o motor de cálculo (WebAssembly). Abra o site por um servidor local, não direto pelo arquivo. ', (e && e.message) || String(e)));
    return;
  }
  let salvo = null;
  try {
    salvo = localStorage.getItem(CHAVE);
    const t = JSON.parse(localStorage.getItem(CHAVE_TELA) || '{}');
    if (t.visao === 'tag') tela.visao = 'tag';
    if (['manual', 'nome', 'preco', 'prioridade', 'valor'].includes(t.ordem)) tela.ordem = t.ordem;
    // a partir da versão 2 o padrão é agrupar por tag; preferências antigas não tinham escolha real
    tela.agrupar = t.v === 2 ? t.agrupar !== false : true;
    if (t.aba === 'distribuicao') tela.aba = 'distribuicao';
    if (t.exibir === 'blocos') tela.exibir = 'blocos';
  } catch (e) { /* sem armazenamento */ }
  try { d = salvo ? Distribuidor.carregar(salvo) : new Distribuidor(); } catch (e) { d = new Distribuidor(); }

  const verba = h('input', { type: 'text', id: 'vb-verba', inputmode: 'decimal', autocomplete: 'off' });
  verba.value = d.verba_campo();
  verba.addEventListener('input', () => { d.definir_verba(verba.value); agendar(); });
  verba.addEventListener('blur', () => { verba.value = d.verba_campo(); });

  const recarregar = () => { verba.value = d.verba_campo(); limparFiltro(); desenharLista(); atualizar(); };
  recarregarTudo = recarregar;

  const ordem = h('select', { id: 'vb-ordem', 'aria-label': 'Ordem dos produtos' },
    h('option', { value: 'manual' }, 'Ordem manual (arrastar)'),
    h('option', { value: 'nome' }, 'Nome (A–Z)'),
    h('option', { value: 'preco' }, 'Maior preço'),
    h('option', { value: 'prioridade' }, 'Maior prioridade'),
    h('option', { value: 'valor' }, 'Maior valor recebido'));
  ordem.value = tela.ordem;
  ordem.addEventListener('change', () => { tela.ordem = ordem.value; guardarTela(); desenharLista(); atualizar(); });
  const exibir = h('div', { class: 'vb-exibir', role: 'group', 'aria-label': 'Mostrar os produtos em' },
    [['lista', 'Lista'], ['blocos', 'Blocos']].map(([v, rotulo]) => h('button', { type: 'button', class: 'vb-exibir-bt', 'data-exibir': v, 'aria-pressed': String(tela.exibir === v),
      onclick: () => {
        tela.exibir = v; guardarTela();
        exibir.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.exibir === v)));
        desenharLista();
      } }, h('span', { class: 'vb-exibir-ic', html: v === 'lista'
        ? SVG('<path d="M4 6h16M4 12h16M4 18h16"/>')
        : SVG('<rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><rect x="13" y="13" width="7" height="7"/>') }), rotulo)));
  const agrupar = h('input', { type: 'checkbox', id: 'vb-agrupar' });
  agrupar.checked = tela.agrupar;
  agrupar.addEventListener('change', () => { tela.agrupar = agrupar.checked; guardarTela(); desenharLista(); });

  const resumo = (id, rotulo, extra) => h('div', null, h('span', { class: 'vb-rotulo', id: extra }, rotulo), h('span', { class: 'vb-valor', id }, '—'));
  const etapa = (n, titulo, ...filhos) => h('section', { class: 'vb-etapa', 'aria-labelledby': `vb-etapa-${n}` },
    h('h2', { class: 'vb-etapa-titulo', id: `vb-etapa-${n}` }, h('span', { class: 'vb-etapa-n' }, n), titulo), ...filhos);
  const aba = (valor, rotulo) => h('button', { type: 'button', class: 'vb-aba', role: 'tab', 'data-visao': valor, 'aria-selected': String(tela.visao === valor),
    onclick: () => { tela.visao = valor; guardarTela(); atualizar(); } }, rotulo);

  raiz.replaceChildren(guias(), h('div', { class: 'vb-colunas' },
    h('div', { class: 'vb-painel', id: 'vb-guia-painel-lista', role: 'tabpanel', 'aria-labelledby': 'vb-guia-lista' },
      etapa(1, 'Quanto você tem para comprar',
        h('div', { class: 'vb-verba' }, h('label', { class: 'vb-rotulo', for: 'vb-verba' }, 'Valor guardado para as compras (R$)'), verba)),
      etapa(2, 'Objetivos de compra',
        h('div', { class: 'vb-barra-ferramentas' },
          h('button', { type: 'button', class: 'btn', onclick: () => {
            const id = d.adicionar(); limparFiltro(); desenharLista(); atualizar(); const n = $(`vb-nome-${id}`); if (n) n.focus();
          } }, '+ Produto'),
          h('button', { type: 'button', class: 'btn', onclick: () => {
            const id = d.adicionar_projeto(); limparFiltro(); desenharLista(); atualizar(); const n = $(`vb-pnome-${id}`); if (n) n.focus();
          } }, '+ Projeto'),
          h('button', { type: 'button', class: 'bt-leve vb-selecionar', id: 'vb-selecionar', 'aria-pressed': 'false',
            title: 'Marque vários produtos para recortar ou duplicar num projeto', onclick: () => alternarSelecao(!selecao.ativa) }, 'Selecionar'),
          h('span', { class: 'vb-contagem', id: 'vb-contagem' })),
        h('div', { class: 'vb-filtro', id: 'vb-filtro' },
          h('div', { class: 'vb-organizar' },
            h('label', { class: 'vb-organizar-ordem' }, h('span', { class: 'vb-rotulo' }, 'Ordem'), ordem),
            h('label', { class: 'vb-check', for: 'vb-agrupar' }, agrupar, ' Agrupar por tag'),
            exibir),
          h('div', { class: 'vb-filtro-tags', id: 'vb-filtro-tags', role: 'group', 'aria-label': 'Filtrar por tag' }),
          h('p', { class: 'vb-filtro-info', id: 'vb-filtro-info', role: 'status', hidden: true }),
          h('p', { class: 'vb-filtro-info', id: 'vb-ordem-dica', hidden: true }, 'Arraste pela alça ⠿ para levar um produto a um projeto. Para mudar a ordem arrastando, escolha “Ordem manual”.'),
          h('details', { class: 'vb-mais', id: 'vb-tags-gerenciar' },
            h('summary', null, 'Gerenciar tags', h('span', { id: 'vb-tags-gerenciar-n' })),
            h('p', { class: 'vb-filtro-info' }, 'Escolha a cor de cada tag, renomeie (se o novo nome já existir, as duas viram uma) ou apague de todos os produtos.'),
            h('div', { class: 'vb-gtags', id: 'vb-tags-gerenciar-lista' }))),
        h('datalist', { id: 'vb-tags-sugestoes' }),
        h('div', { class: 'vb-tabela' },
          h('div', { class: 'vb-cabeca', 'aria-hidden': 'true' },
            h('span'), h('span'), h('span', { class: 'vb-rotulo' }, 'Produto'), h('span', { class: 'vb-rotulo vb-dir' }, 'Preço (R$)'), h('span', { class: 'vb-rotulo' }, 'Prioridade'), h('span')),
          h('div', { id: 'vb-lista', class: 'vb-lista' })),
        h('details', { class: 'vb-mais' },
          h('summary', null, 'Mais ações da lista'),
          h('div', { class: 'vb-acoes' },
            h('button', { type: 'button', class: 'bt-leve', onclick: () => { d.destravar_todos(); desenharLista(); atualizar(); } }, 'Destravar todos'),
            h('button', { type: 'button', class: 'bt-leve bt-perigo', onclick: () => {
              if ((d.total_produtos() || d.total_projetos()) && !confirm('Apagar todos os produtos e projetos da lista?')) return;
              d.limpar(); limparFiltro(); desenharLista(); atualizar();
            } }, 'Limpar lista'))))),
    h('section', { class: 'vb-painel vb-painel-resultado', id: 'vb-guia-painel-distribuicao', role: 'tabpanel', 'aria-labelledby': 'vb-guia-distribuicao' },
      h('div', { class: 'vb-resumo' },
        resumo('vb-necessario', 'Necessário'), resumo('vb-travado', 'Mínimos'),
        resumo('vb-distribuido', 'Distribuído'), resumo('vb-sobra', 'Sobra', 'vb-sobra-rotulo')),
      h('div', { class: 'vb-barra', id: 'vb-barra', role: 'img', 'aria-label': '' }, h('i', { class: 'l', id: 'vb-barra-l' }), h('i', { class: 'a', id: 'vb-barra-a' })),
      h('p', { class: 'vb-aviso', id: 'vb-aviso', hidden: true }),
      h('div', { class: 'vb-abas', role: 'tablist', 'aria-label': 'Agrupar o resultado' }, aba('prioridade', 'Por prioridade'), aba('tag', 'Por tag')),
      h('div', { id: 'vb-resultado', 'aria-live': 'polite' }),
      h('details', { class: 'vb-como' },
        h('summary', null, 'Como funciona a divisão'),
        h('div', { class: 'vb-pesos' },
          h('span', { class: 'vb-rotulo' }, 'Peso de cada prioridade'),
          h('div', { class: 'vb-pesos-grade' }, JSON.parse(d.pesos()).map((p) => h('div', { class: 'vb-peso' }, h('span', null, `Prior. ${p.prioridade}`), h('b', null, `×${p.peso}`))))),
        h('p', { class: 'vb-nota' }, 'O valor que cada item recebe é proporcional ao peso da sua prioridade, não importa o preço: todos os itens da mesma prioridade recebem o mesmo valor, e um item de prioridade 5 (peso 6) recebe seis vezes o valor de um de prioridade 0 (peso 1). Quando um item atinge o preço cheio, para de receber e o excedente é redividido entre os demais.'),
        h('p', { class: 'vb-nota' }, 'O cadeado trava o valor atual como mínimo: o produto continua na divisão e pode receber mais, mas não fica abaixo do mínimo se as prioridades mudarem ou a verba diminuir. Só quando a verba não cobre a soma dos mínimos eles são reduzidos, na mesma proporção.'),
        h('p', { class: 'vb-nota' }, 'Um projeto junta vários produtos num só item: ele entra na divisão com a prioridade dele e o preço igual à soma dos produtos, e recebe o mesmo valor que um produto avulso da mesma prioridade. O valor que o projeto recebe é então repartido entre os produtos de dentro, pela prioridade de cada um. Dá para travar o projeto inteiro ou um produto de dentro; o projeto nunca recebe menos que a soma dos mínimos dos seus produtos.'),
        h('p', { class: 'vb-nota' }, 'As tags são etiquetas livres e coloridas (casa, lazer, saúde…). Elas não mudam a divisão: servem para filtrar e agrupar a lista e para ver, na aba “Por tag”, quanto cada assunto recebe. A ordem escolhida vale para a lista e para o resultado.')))),
    montarSeletor(),
    barraMovel(),
    barraSelecao());
  vigiarResultado();
  mudarAba(tela.aba);
  $('vb-lista').addEventListener('pointerdown', (e) => {
    const l = e.target.closest('.vb-linha');
    document.querySelectorAll('#vb-lista .vb-linha.ativa').forEach((x) => { if (x !== l) x.classList.remove('ativa'); });
    if (l) l.classList.add('ativa');
  });

  // Travar = guardar o valor de agora; destravar = voltar à divisão
  $('vb-resultado').addEventListener('click', (e) => {
    const b = e.target.closest('.vb-trava');
    if (!b) return;
    const alvo = { tipo: b.dataset.tipo, id: b.dataset.id };
    if (alvo.tipo === 'projeto') d.alternar_trava_projeto(Number(alvo.id));
    else d.alternar_trava(Number(alvo.id));
    atualizar(alvo);
  });

  desenharLista();
  atualizar();
  marcarPendente(d.exportar());
}

iniciar();
