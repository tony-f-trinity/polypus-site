/* Polypus · Receitas — tela da ferramenta.
   As contas, validações, conversões e o formato do arquivo ficam no núcleo em Rust
   (rust/receitas, compilado para wasm/). Este arquivo só desenha a tela e guarda o
   caderno no localStorage do navegador. */
import init, { Livro, formatar_moeda as moeda, formatar_numero, ler_numero } from '../wasm/receitas.js';

const CHAVE = 'pp-receitas-v1';
const raiz = document.getElementById('rc-app');
const num = (v, casas = 1) => formatar_numero(v, casas, true);
const UNID = { g: 'g', ml: 'ml', un: 'un' };
const NUTS = [
  ['energia_kcal', 'Valor energético', 'kcal'],
  ['carboidratos_g', 'Carboidratos', 'g'],
  ['acucares_g', 'Açúcares totais', 'g'],
  ['proteinas_g', 'Proteínas', 'g'],
  ['gorduras_totais_g', 'Gorduras totais', 'g'],
  ['gorduras_saturadas_g', 'Gorduras saturadas', 'g'],
  ['fibras_g', 'Fibra alimentar', 'g'],
  ['sodio_mg', 'Sódio', 'mg']
];
const SUB = new Set(['acucares_g', 'gorduras_saturadas_g']);

let livro;
let aba = 'receitas';
let atual = null;        // id da receita aberta (0 = nova)
let rascunho = null;     // cópia em edição da receita aberta
let sujo = false;
let buscaAl = '';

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
const ICONE_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const valorCampo = (v) => (v == null || Number.isNaN(v) ? '' : num(v, 3).replace(/\./g, ''));
const lerOuNulo = (s) => { const v = ler_numero(s); return Number.isNaN(v) ? null : v; };

function guardar() {
  try { localStorage.setItem(CHAVE, livro.exportar()); } catch (e) { /* modo privado: segue só na memória */ }
}
function msgErro(e) { return (e && e.message) || String(e); }

/* ---------- Abas ---------- */
function desenhar() {
  const conteudo = document.getElementById('rc-conteudo');
  conteudo.replaceChildren(aba === 'receitas' ? telaReceitas() : aba === 'plano' ? telaPlano() : telaAlimentos());
  const noPlano = JSON.parse(livro.plano()).linhas.length;
  document.querySelectorAll('[data-aba]').forEach((b) => {
    b.setAttribute('aria-pressed', b.dataset.aba === aba ? 'true' : 'false');
    const n = b.dataset.aba === 'receitas' ? livro.total_receitas() : b.dataset.aba === 'plano' ? noPlano : livro.total_alimentos();
    b.querySelector('span').textContent = n;
  });
  if (aba === 'receitas') atualizarResultado();
  if (aba === 'plano') atualizarPlano();
}
function irPara(nova) {
  if (nova === aba) return;
  if (sujo && !confirm('A receita aberta tem mudanças não salvas. Sair mesmo assim?')) return;
  if (sujo) { sujo = false; rascunho = atual ? JSON.parse(livro.receita(atual) || 'null') : null; if (!rascunho) atual = null; }
  aba = nova;
  desenhar();
}

/* ======================================================================
   RECEITAS
   ====================================================================== */
function receitaVazia() {
  return { id: 0, nome: '', porcoes: 1, peso_final_g: null, margem_pct: null, ingredientes: [], preparo: '' };
}
function abrirReceita(id) {
  if (sujo && !confirm('A receita aberta tem mudanças não salvas. Trocar mesmo assim?')) return;
  atual = id;
  rascunho = id ? JSON.parse(livro.receita(id)) : receitaVazia();
  if (!id && livro.total_alimentos() > 0) rascunho.ingredientes.push(novoIngrediente());
  sujo = false;
  desenhar();
  const nome = document.getElementById('rc-nome');
  if (!id && nome) nome.focus();
}
function novoIngrediente() {
  return { alimento_id: 0, quantidade: NaN, medida: 'g' };
}

function telaReceitas() {
  const lista = JSON.parse(livro.receitas());
  if (atual == null && lista.length) { atual = lista[0].id; rascunho = JSON.parse(livro.receita(atual)); }

  const coluna = h('nav', { class: 'rc-lista', 'aria-label': 'Suas receitas' },
    h('button', { type: 'button', class: 'btn', onclick: () => abrirReceita(0) }, '+ Nova receita'),
    lista.map((r) => h('button', {
      type: 'button', class: 'rc-item', 'aria-current': r.id === atual ? 'true' : 'false', onclick: () => abrirReceita(r.id)
    },
      h('strong', null, r.nome),
      h('span', null, `${moeda(r.custo_porcao)} por porção · ${num(r.kcal_porcao, 0)} kcal`),
      h('span', null, `${num(r.porcoes, 2)} ${r.porcoes === 1 ? 'porção' : 'porções'} · ${r.ingredientes} ${r.ingredientes === 1 ? 'ingrediente' : 'ingredientes'}`)
    ))
  );

  if (!rascunho) {
    return h('div', { class: 'rc-receitas' }, coluna, h('div', { class: 'vazio' },
      h('strong', null, 'Nenhuma receita ainda'),
      h('span', null, 'Esta ferramenta é opcional: use se quiser saber quanto custa o que você cozinha. Para começar:'),
      h('ol', { class: 'rc-como' },
        h('li', null, 'Clique em “+ Nova receita” e dê um nome (ex.: arroz com feijão).'),
        h('li', null, 'Adicione cada ingrediente com a quantidade usada na receita, em gramas ou ml (ex.: arroz 500 g).'),
        h('li', null, 'Ingrediente que ainda não está na aba Alimentos entra só com o nome e o preço por kg; depois, se quiser, complete lá o preço da embalagem e a tabela nutricional.'),
        h('li', null, 'Diga quantas porções a receita rende. O custo por porção e a tabela nutricional aparecem na hora.')),
      h('div', null, h('button', { type: 'button', class: 'btn', onclick: () => abrirReceita(0) }, '+ Nova receita'))
    ));
  }
  return h('div', { class: 'rc-receitas' }, coluna,
    h('div', { class: 'rc-area' }, editorReceita(), h('section', { class: 'rc-resultado', id: 'rc-resultado', 'aria-live': 'polite', 'aria-label': 'Resultado' }))
  );
}

function marcarSujo() {
  sujo = true;
  const s = document.getElementById('rc-sujo');
  if (s) s.hidden = false;
  const desfazer = document.getElementById('rc-desfazer');
  if (desfazer) desfazer.hidden = false;
  atualizarResultado();
}

function campoNumero(rotulo, valor, aoMudar, extra = {}) {
  const input = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: valorCampo(valor), placeholder: extra.placeholder || '', id: extra.id });
  input.addEventListener('input', () => {
    const v = lerOuNulo(input.value);
    input.setAttribute('aria-invalid', input.value.trim() && v == null ? 'true' : 'false');
    aoMudar(v);
  });
  return h('label', { class: 'rc-campo' + (extra.largo ? ' largo' : '') }, h('span', null, rotulo), input, extra.dica ? h('small', null, extra.dica) : null);
}

function editorReceita() {
  const r = rascunho;
  let alimentos = JSON.parse(livro.alimentos());

  const nome = h('input', { id: 'rc-nome', type: 'text', value: r.nome, autocomplete: 'off', placeholder: 'Ex.: Bolo de cenoura' });
  nome.addEventListener('input', () => { r.nome = nome.value; marcarSujo(); });

  const linhas = h('div', null);
  const desenharLinhas = () => linhas.replaceChildren(...r.ingredientes.map((ing, i) => linhaIngrediente(ing, i, alimentos, desenharLinhas)));
  desenharLinhas();

  const preparo = h('textarea', { rows: 4, placeholder: 'Opcional' });
  preparo.value = r.preparo || '';
  preparo.addEventListener('input', () => { r.preparo = preparo.value; marcarSujo(); });

  const msg = h('p', { class: 'rc-msg', id: 'rc-msg', role: 'status' });

  return h('section', { class: 'rc-editor', 'aria-label': 'Editar receita' },
    h('div', { class: 'rc-titulo' },
      h('h2', null, r.id ? 'Editar receita' : 'Nova receita'),
      h('span', { class: 'rc-sujo', id: 'rc-sujo', hidden: !sujo }, 'Não salva')
    ),
    h('div', { class: 'rc-campos' },
      h('label', { class: 'rc-campo largo' }, h('span', null, 'Nome da receita'), nome),
      campoNumero('Rende (porções)', r.porcoes, (v) => { r.porcoes = v ?? 0; marcarSujo(); }),
      campoNumero('Peso final (g)', r.peso_final_g, (v) => { r.peso_final_g = v; marcarSujo(); }, { placeholder: 'Opcional', dica: 'Pronta, depois de assar' }),
      campoNumero('Margem (%)', r.margem_pct, (v) => { r.margem_pct = v; marcarSujo(); }, { placeholder: 'Opcional', dica: 'Para sugerir preço de venda' })
    ),
    h('div', { class: 'rc-ings' },
      h('div', { class: 'rc-ings-topo' }, h('h3', null, 'Ingredientes'), h('span', { class: 'mudo', style: 'font-size:12px' }, 'custo')),
      linhas,
      h('button', { type: 'button', class: 'bt-leve', onclick: () => {
        r.ingredientes.push(novoIngrediente()); desenharLinhas(); marcarSujo();
        const sels = linhas.querySelectorAll('select.sel-alimento'); sels[sels.length - 1]?.focus();
      } }, '+ Adicionar ingrediente'),
      cadastroRapido(() => alimentos, (novos) => { alimentos = novos; }, desenharLinhas, linhas)
    ),
    h('label', { class: 'rc-campo' }, h('span', null, 'Modo de preparo'), preparo),
    h('div', { class: 'rc-acoes' },
      h('button', { type: 'button', class: 'btn', onclick: salvarReceita }, 'Salvar receita'),
      r.id ? h('button', { type: 'button', class: 'bt-leve', onclick: () => {
        if (sujo && !confirm('Duplicar a versão salva? As mudanças não salvas ficam de fora.')) return;
        try { const id = livro.duplicar_receita(r.id); guardar(); sujo = false; abrirReceita(id); } catch (e) { alert(msgErro(e)); }
      } }, 'Duplicar') : null,
      r.id ? h('button', { type: 'button', class: 'bt-leve', id: 'rc-desfazer', hidden: !sujo, onclick: () => { sujo = false; abrirReceita(r.id); } }, 'Desfazer mudanças') : null,
      r.id ? h('button', { type: 'button', class: 'bt-leve bt-perigo', onclick: () => {
        if (!confirm(`Apagar a receita "${r.nome}"? Não dá para desfazer.`)) return;
        livro.remover_receita(r.id); guardar(); sujo = false; atual = null; rascunho = null; desenhar();
      } }, 'Apagar') : null
    ),
    msg
  );
}

/* Cadastro rápido: ingrediente novo entra na receita só com o nome e o preço por kg.
   O alimento é criado por peso, sem tabela nutricional (marcado para completar depois).
   Se o nome já existe, usa o alimento cadastrado. */
function cadastroRapido(lerAlimentos, trocarAlimentos, redesenhar, linhas) {
  const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const nome = h('input', { type: 'text', id: 'rc-rapido-nome', autocomplete: 'off', list: 'rc-rapido-nomes', placeholder: 'Ex.: Gengibre' });
  const preco = h('input', { type: 'text', id: 'rc-rapido-preco', inputmode: 'decimal', autocomplete: 'off', placeholder: 'Ex.: 24,90' });
  const nomes = h('datalist', { id: 'rc-rapido-nomes' });
  const dica = h('p', { class: 'rc-rapido-dica', id: 'rc-rapido-dica', role: 'status' });
  const existente = () => lerAlimentos().find((a) => norm(a.nome) === norm(nome.value));
  const ajustar = () => {
    nomes.replaceChildren(...lerAlimentos().map((a) => h('option', { value: a.nome })));
    const a = nome.value.trim() ? existente() : null;
    preco.disabled = !!a;
    dica.classList.remove('erro');
    dica.textContent = a ? `“${a.nome}” já está cadastrado: entra com o preço salvo (${moeda(a.preco_referencia)} ${a.rotulo_referencia}).` : '';
  };
  nome.addEventListener('input', ajustar);
  preco.addEventListener('input', () => preco.setAttribute('aria-invalid', preco.value.trim() && lerOuNulo(preco.value) == null ? 'true' : 'false'));

  const adicionar = (ev) => {
    ev.preventDefault();
    const ja = existente();
    const valor = lerOuNulo(preco.value);
    if (!nome.value.trim()) { dica.textContent = 'Escreva o nome do ingrediente.'; dica.classList.add('erro'); nome.focus(); return; }
    if (!ja && valor == null) { dica.textContent = 'Informe o preço por kg (pode ser 0).'; dica.classList.add('erro'); preco.focus(); return; }
    let id;
    try { id = livro.cadastro_rapido(nome.value, ja ? 0 : valor); } catch (e) { dica.textContent = msgErro(e); dica.classList.add('erro'); return; }
    guardar();
    trocarAlimentos(JSON.parse(livro.alimentos()));
    const r = rascunho;
    const vazia = r.ingredientes.findIndex((g) => !g.alimento_id);
    const ing = { alimento_id: id, quantidade: NaN, medida: ja ? (JSON.parse(livro.medidas_do_alimento(id))[0]?.valor || 'g') : 'g' };
    const pos = vazia >= 0 ? vazia : r.ingredientes.length;
    r.ingredientes[pos] = ing;
    redesenhar(); marcarSujo();
    const qtds = linhas.querySelectorAll('input.qtd'); qtds[pos]?.focus();
    const nomeFeito = lerAlimentos().find((a) => a.id === id)?.nome || nome.value;
    nome.value = ''; preco.value = ''; preco.disabled = false;
    ajustar();
    dica.textContent = ja ? `“${nomeFeito}” entrou na receita. Agora a quantidade.`
      : `“${nomeFeito}” cadastrado a ${moeda(valor)} por kg e incluído. Agora a quantidade; a tabela nutricional dá para completar depois em Alimentos.`;
  };
  ajustar();
  return h('form', { class: 'rc-rapido', novalidate: true, onsubmit: adicionar, 'aria-labelledby': 'rc-rapido-titulo' },
    h('p', { class: 'rc-rapido-titulo', id: 'rc-rapido-titulo' }, h('strong', null, 'Ingrediente novo?'), ' Só o nome e o preço por kg.'),
    h('div', { class: 'rc-rapido-campos' },
      h('label', { class: 'rc-campo' }, h('span', null, 'Nome'), nome),
      h('label', { class: 'rc-campo' }, h('span', null, 'Preço por kg (R$)'), preco),
      h('button', { type: 'submit', class: 'btn' }, 'Adicionar')),
    nomes, dica);
}

function linhaIngrediente(ing, i, alimentos, redesenhar) {
  const r = rascunho;
  const sel = h('select', { class: 'sel-alimento', 'aria-label': `Alimento do ingrediente ${i + 1}` },
    h('option', { value: '0' }, 'Escolha o alimento…'),
    alimentos.map((a) => h('option', { value: a.id, selected: a.id === ing.alimento_id }, a.nome))
  );
  const med = h('select', { class: 'med', 'aria-label': 'Medida' });
  const preencherMedidas = () => {
    const ops = JSON.parse(livro.medidas_do_alimento(ing.alimento_id));
    if (ops.length && !ops.some((o) => o.valor === ing.medida)) ing.medida = ops[0].valor;
    med.replaceChildren(...ops.map((o) => h('option', { value: o.valor, selected: o.valor === ing.medida }, o.nome)));
    med.disabled = !ops.length;
  };
  preencherMedidas();
  sel.addEventListener('change', () => { ing.alimento_id = Number(sel.value); preencherMedidas(); marcarSujo(); });
  med.addEventListener('change', () => { ing.medida = med.value; marcarSujo(); });

  const qtd = h('input', { class: 'qtd', type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: 'Qtd.', 'aria-label': 'Quantidade', value: valorCampo(ing.quantidade) });
  qtd.addEventListener('input', () => {
    const v = lerOuNulo(qtd.value);
    qtd.setAttribute('aria-invalid', qtd.value.trim() && v == null ? 'true' : 'false');
    ing.quantidade = v ?? NaN; marcarSujo();
  });
  return h('div', { class: 'rc-ing' },
    sel, qtd, med,
    h('span', { class: 'custo', 'data-custo': i }, ''),
    h('button', { type: 'button', class: 'tirar', 'aria-label': 'Tirar este ingrediente', html: ICONE_X, onclick: () => {
      r.ingredientes.splice(i, 1); redesenhar(); marcarSujo();
    } })
  );
}

function paraRust(r) {
  // NaN não existe em JSON; quantidade vazia vira 0 e o Rust avisa.
  return JSON.stringify({ ...r, ingredientes: r.ingredientes.map((g) => ({ ...g, quantidade: Number.isFinite(g.quantidade) ? g.quantidade : 0 })) });
}

function atualizarResultado() {
  const alvo = document.getElementById('rc-resultado');
  if (!alvo || !rascunho) return;
  let res;
  try { res = JSON.parse(livro.calcular_rascunho(paraRust(rascunho))); } catch (e) { alvo.replaceChildren(h('p', { class: 'rc-msg erro' }, msgErro(e))); return; }

  // custo de cada linha do editor (linhas inválidas ficam com –)
  const porIndice = new Map(res.ingredientes.map((l) => [l.indice, l]));
  document.querySelectorAll('[data-custo]').forEach((span) => {
    const l = porIndice.get(Number(span.dataset.custo));
    span.textContent = l ? moeda(l.custo) : '–';
  });

  const n = res.porcoes;
  const pesoTxt = res.peso_porcao_g != null ? ` · ${num(res.peso_porcao_g, 0)} g` : '';
  const numeros = h('div', { class: 'rc-numeros' },
    h('div', { class: 'destaque' }, h('span', null, 'Custo por porção'), h('strong', null, moeda(res.custo_porcao))),
    h('div', null, h('span', null, `Custo total (${num(n, 2)} ${n === 1 ? 'porção' : 'porções'})`), h('strong', null, moeda(res.custo_total))),
    res.preco_sugerido_porcao != null ? h('div', null, h('span', null, `Preço sugerido por porção (+${num(rascunho.margem_pct, 1)}%)`), h('strong', null, moeda(res.preco_sugerido_porcao))) : null,
    res.preco_sugerido_total != null ? h('div', null, h('span', null, 'Preço sugerido da receita'), h('strong', null, moeda(res.preco_sugerido_total))) : null,
    h('div', null, h('span', null, 'Energia por porção'), h('strong', null, `${num(res.nutrientes[0].porcao, 0)} kcal`)),
    h('div', null, h('span', null, res.peso_final_g != null ? (rascunho.peso_final_g ? 'Peso final' : 'Peso (soma dos crus)') : 'Peso'), h('strong', null, res.peso_final_g != null ? `${num(res.peso_final_g, 0)} g` : '–'))
  );

  const tem100 = res.peso_final_g != null;
  const tabela = h('div', { class: 'rc-tabela-nut' },
    h('div', { class: 'cab' }, h('strong', null, 'Informação nutricional'),
      h('span', null, `Porção: 1/${num(n, 2)} da receita${pesoTxt}`)),
    h('table', null,
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, ''), tem100 ? h('th', { scope: 'col' }, '100 g') : null, h('th', { scope: 'col' }, 'Porção'), h('th', { scope: 'col' }, '%VD*'))),
      h('tbody', null, res.nutrientes.map((l) => {
        const casas = l.unidade === 'g' ? 1 : 0;
        return h('tr', null,
          h('td', { class: SUB.has(l.chave) ? 'sub' : null }, `${l.nome} (${l.unidade})`),
          tem100 ? h('td', null, num(l.por_100g, casas)) : null,
          h('td', null, num(l.porcao, casas)),
          h('td', null, l.vd_porcao_pct == null ? '–' : `${num(l.vd_porcao_pct, 0)}%`)
        );
      }))
    ),
    h('div', { class: 'pe' }, '*Percentual de valores diários fornecidos pela porção, com base numa dieta de 2.000 kcal. Valores estimados a partir dos alimentos cadastrados.')
  );

  const ordenados = [...res.ingredientes].sort((a, b) => b.custo - a.custo);
  const custos = ordenados.length ? h('div', { class: 'rc-custos' }, h('h3', null, 'Onde vai o dinheiro'),
    ordenados.map((l) => h('div', { class: 'rc-barra-custo' },
      h('span', null, l.nome),
      h('span', { class: 'valor' }, `${moeda(l.custo)} · ${num(l.parcela_custo_pct, 0)}%`),
      h('span', { class: 'trilho', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.max(0, Math.min(100, l.parcela_custo_pct))}%` }))
    ))) : null;

  const avisos = res.avisos.length ? h('ul', { class: 'rc-avisos' }, res.avisos.map((a) => h('li', null, a))) : null;
  const semTabela = res.sem_tabela.length ? h('p', { class: 'rc-sem-tabela' },
    h('strong', null, 'Tabela nutricional incompleta. '),
    `${res.sem_tabela.map((n) => `“${n}”`).join(', ')} ${res.sem_tabela.length === 1 ? 'foi cadastrado' : 'foram cadastrados'} só com o preço e não ${res.sem_tabela.length === 1 ? 'entra' : 'entram'} na tabela. `,
    h('button', { type: 'button', class: 'bt-link', onclick: () => irPara('alimentos') }, 'Completar em Alimentos')) : null;
  alvo.replaceChildren(numeros, avisos || '', semTabela || '', tabela, custos || '');
}

function salvarReceita() {
  const msg = document.getElementById('rc-msg');
  try {
    const id = livro.salvar_receita(paraRust(rascunho));
    guardar();
    sujo = false;
    atual = id;
    rascunho = JSON.parse(livro.receita(id));
    desenhar();
    const m = document.getElementById('rc-msg');
    if (m) { m.className = 'rc-msg'; m.textContent = 'Receita salva.'; }
  } catch (e) {
    msg.className = 'rc-msg erro';
    msg.textContent = msgErro(e);
  }
}

/* ======================================================================
   PLANO DA SEMANA (meal prep)
   ====================================================================== */
function telaPlano() {
  const p = JSON.parse(livro.plano());
  const todas = JSON.parse(livro.receitas());
  const fora = todas.filter((r) => !p.linhas.some((l) => l.receita_id === r.id));

  const linhas = h('tbody', { id: 'rc-plano-linhas' }, p.linhas.map((l) => {
    const campo = h('input', {
      type: 'text', inputmode: 'decimal', autocomplete: 'off', class: 'rc-plano-porcoes', id: `rc-plano-${l.receita_id}`,
      value: valorCampo(l.porcoes), 'aria-label': `Porções de ${l.nome} na semana`,
    });
    campo.addEventListener('input', () => {
      const v = lerOuNulo(campo.value);
      campo.setAttribute('aria-invalid', campo.value.trim() && v == null ? 'true' : 'false');
      if (v == null || v <= 0) return; // vazio ou zero não tira do plano enquanto digita
      livro.plano_definir(l.receita_id, v); guardar(); atualizarPlano();
    });
    campo.addEventListener('blur', () => { const v = lerOuNulo(campo.value); if (v == null || v <= 0) campo.value = valorCampo(JSON.parse(livro.plano()).linhas.find((x) => x.receita_id === l.receita_id)?.porcoes); });
    return h('tr', { 'data-receita': l.receita_id },
      h('td', { class: 'nome' }, h('strong', null, l.nome), h('span', { class: 'rc-plano-lotes' }, l.texto_lotes)),
      h('td', null, campo),
      h('td', { class: 'opc rc-plano-cp' }, moeda(l.custo_porcao)),
      h('td', { class: 'rc-plano-custo' }, moeda(l.custo)),
      h('td', { class: 'rc-plano-acao' }, h('button', {
        type: 'button', class: 'rc-plano-tirar', 'aria-label': `Tirar ${l.nome} do plano`, title: 'Tirar do plano', html: ICONE_X,
        onclick: () => { livro.plano_definir(l.receita_id, 0); guardar(); desenhar(); },
      })));
  }));

  const escolha = h('select', { id: 'rc-plano-add', 'aria-label': 'Receita para pôr no plano' },
    h('option', { value: '' }, fora.length ? 'Escolha uma receita…' : 'Todas as receitas já estão no plano'),
    fora.map((r) => h('option', { value: r.id }, `${r.nome} · ${moeda(r.custo_porcao)} por porção`)));
  const porcoesNova = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', id: 'rc-plano-add-porcoes', placeholder: 'Porções', 'aria-label': 'Porções na semana', value: '5' });
  const adicionar = () => {
    const id = Number(escolha.value);
    const v = lerOuNulo(porcoesNova.value);
    if (!id) { escolha.focus(); return; }
    if (v == null || v <= 0) { porcoesNova.focus(); porcoesNova.setAttribute('aria-invalid', 'true'); return; }
    livro.plano_definir(id, v); guardar(); desenhar();
    const n = document.getElementById(`rc-plano-${id}`); if (n) n.focus();
  };

  const outros = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', id: 'rc-plano-outros', value: p.outros ? valorCampo(p.outros) : '', placeholder: '0,00' });
  outros.addEventListener('input', () => {
    const v = lerOuNulo(outros.value);
    outros.setAttribute('aria-invalid', outros.value.trim() && v == null ? 'true' : 'false');
    livro.plano_outros(v == null ? 0 : v); guardar(); atualizarPlano();
  });

  const vazio = !todas.length
    ? h('div', { class: 'vazio' }, h('strong', null, 'Nenhuma receita ainda'), h('span', null, 'Crie receitas na aba Receitas e depois monte aqui o cardápio da semana.'),
      h('div', null, h('button', { type: 'button', class: 'btn', onclick: () => irPara('receitas') }, 'Ir para Receitas')))
    : null;

  return h('div', { class: 'rc-plano' },
    h('p', { class: 'rc-plano-intro' }, 'Monte o cardápio da semana: escolha as receitas e quantas porções você quer comer. Como a receita é feita inteira (meal prep), cada uma vira um número inteiro de lotes, e o custo conta os lotes: o que sobra vira porção extra, não falta de dinheiro.'),
    vazio,
    todas.length ? h('div', { class: 'rc-plano-grade' },
      h('section', { class: 'rc-plano-esq', 'aria-label': 'Cardápio da semana' },
        h('h2', null, 'Cardápio da semana'),
        p.linhas.length ? h('div', { class: 'rc-tabela-wrap' }, h('table', { class: 'rc-tabela-al rc-plano-tabela' },
          h('thead', null, h('tr', null,
            h('th', { scope: 'col' }, 'Receita'), h('th', { scope: 'col' }, 'Porções'),
            h('th', { scope: 'col', class: 'opc' }, 'Por porção'), h('th', { scope: 'col' }, 'Custo dos lotes'), h('th', { scope: 'col' }, h('span', { class: 'mudo' }, '')))),
          linhas)) : h('p', { class: 'rc-dica' }, 'Nenhuma receita no plano ainda.'),
        fora.length ? h('div', { class: 'rc-plano-add' }, escolha, porcoesNova,
          h('button', { type: 'button', class: 'btn', onclick: adicionar }, '+ Pôr no plano')) : null,
        h('label', { class: 'rc-campo rc-plano-outros' },
          h('span', null, 'Resto do mercado por semana'),
          h('div', { class: 'rc-prefixo' }, h('b', null, 'R$'), outros),
          h('small', null, 'Café, pão, frutas, lanches… o que não está nas receitas. Arredonde para cima (R$ 47,30 → R$ 50): a diferença vira sobra no fim do período.'))),
      h('section', { class: 'rc-plano-dir', 'aria-label': 'Custo e lista de compras', 'aria-live': 'polite' },
        h('div', { id: 'rc-plano-totais', class: 'rc-plano-totais' }),
        h('h2', null, 'Lista de compras da semana'),
        h('div', { id: 'rc-plano-compras' }))) : null);
}

function atualizarPlano() {
  const p = JSON.parse(livro.plano());
  for (const l of p.linhas) {
    const tr = document.querySelector(`#rc-plano-linhas tr[data-receita="${l.receita_id}"]`);
    if (!tr) continue;
    tr.querySelector('.rc-plano-lotes').textContent = l.texto_lotes;
    tr.querySelector('.rc-plano-custo').textContent = moeda(l.custo);
  }
  const totais = document.getElementById('rc-plano-totais');
  if (!totais) return;
  const caixa = (rotulo, valor, detalhe, classe) => h('div', { class: `rc-plano-numero ${classe || ''}` }, h('span', null, rotulo), h('strong', null, valor), detalhe ? h('small', null, detalhe) : null);
  totais.replaceChildren(...[
    caixa('Comer em casa por semana', moeda(p.total_semana), `receitas ${moeda(p.custo_receitas)} + resto do mercado ${moeda(p.outros)}`, 'grande'),
    caixa('Por mês', moeda(p.total_mes), 'semana × 4,35'),
    caixa('Por refeição', moeda(p.media_refeicao), `${num(p.refeicoes, 1)} ${p.refeicoes === 1 ? 'porção planejada' : 'porções planejadas'}`),
    p.avisos.length ? h('ul', { class: 'rc-plano-avisos' }, p.avisos.map((a) => h('li', null, a))) : null].filter(Boolean));
  const compras = document.getElementById('rc-plano-compras');
  compras.replaceChildren(p.compras.length
    ? h('div', null,
      h('ul', { class: 'rc-plano-lista' }, p.compras.map((c) => h('li', null,
        h('span', null, h('strong', null, c.nome), h('small', null, c.embalagem_texto ? `comprar ${c.embalagem_texto}` : '')),
        h('b', null, c.quantidade_texto), h('span', { class: 'rc-plano-lista-custo' }, moeda(c.custo))))),
      h('p', { class: 'rc-dica' }, `O custo é do que você usa. Sem nada em casa, comprando as embalagens inteiras, a ida ao mercado fica em ${moeda(p.custo_embalagens)} (mais o resto do mercado).`))
    : h('p', { class: 'rc-dica' }, 'A lista aparece quando houver receitas no plano.'));
}

/* ======================================================================
   ALIMENTOS
   ====================================================================== */
function telaAlimentos() {
  const todos = JSON.parse(livro.alimentos());
  const busca = h('input', { id: 'rc-busca-al', type: 'search', placeholder: 'Nome do alimento', autocomplete: 'off', value: buscaAl });
  const corpo = h('tbody');
  const vazio = h('div', { class: 'vazio', hidden: true });
  const tabela = h('div', { class: 'rc-tabela-wrap' }, h('table', { class: 'rc-tabela-al' },
    h('thead', null, h('tr', null,
      h('th', { scope: 'col' }, 'Alimento'),
      h('th', { scope: 'col' }, 'Embalagem'),
      h('th', { scope: 'col' }, 'Preço de ref.'),
      h('th', { scope: 'col', class: 'opc' }, 'Energia'),
      h('th', { scope: 'col', class: 'opc' }, 'Proteínas'),
      h('th', { scope: 'col' }, h('span', { class: 'mudo' }, ''))
    )), corpo));

  const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const filtrar = () => {
    const q = norm(buscaAl.trim());
    const lista = todos.filter((a) => !q || norm(a.nome).includes(q));
    corpo.replaceChildren(...lista.map((a) => {
      const u = UNID[a.unidade];
      const base = `${num(a.base_nutricional, 1)} ${u}`;
      return h('tr', null,
        h('td', { class: 'nome' }, h('strong', null, a.nome), a.sem_tabela ? h('span', { class: 'rc-selo-sem-tabela' }, 'Sem tabela nutricional') : null,
          h('span', null, a.usado_em.length ? `Em ${a.usado_em.length === 1 ? '1 receita' : a.usado_em.length + ' receitas'}: ${a.usado_em.join(', ')}` : 'Ainda não usado')),
        h('td', null, `${moeda(a.preco)}`, h('br'), h('span', { class: 'mudo', style: 'font-size:12px' }, `${num(a.qtd_embalagem, 1)} ${u}`)),
        h('td', null, moeda(a.preco_referencia), h('br'), h('span', { class: 'mudo', style: 'font-size:12px' }, a.rotulo_referencia)),
        h('td', { class: 'opc' }, `${num(a.nutrientes.energia_kcal, 0)} kcal`, h('br'), h('span', { class: 'mudo', style: 'font-size:12px' }, `em ${base}`)),
        h('td', { class: 'opc' }, `${num(a.nutrientes.proteinas_g, 1)} g`),
        h('td', { class: 'acoes' },
          h('button', { type: 'button', class: 'bt-leve', onclick: () => abrirAlimento(a.id) }, 'Editar'),
          h('button', { type: 'button', class: 'bt-leve bt-perigo', onclick: () => apagarAlimento(a) }, 'Apagar'))
      );
    }));
    tabela.hidden = !lista.length;
    vazio.hidden = !!lista.length;
    vazio.replaceChildren(
      h('strong', null, todos.length ? 'Nenhum alimento com esse nome' : 'Nenhum alimento cadastrado'),
      h('span', null, todos.length ? 'Tente outra palavra.' : 'Cadastre o preço da embalagem e a tabela nutricional de cada alimento que você usa.')
    );
  };
  busca.addEventListener('input', () => { buscaAl = busca.value; filtrar(); });
  filtrar();

  return h('div', { class: 'rc-alimentos' },
    h('div', { class: 'rc-alimentos-topo' },
      h('div', { class: 'campo' }, h('label', { for: 'rc-busca-al' }, 'Buscar alimento'), busca),
      h('button', { type: 'button', class: 'btn', onclick: () => abrirAlimento(0) }, '+ Novo alimento')
    ),
    h('p', { class: 'rc-dica' }, 'Dica: os valores nutricionais estão no rótulo, na tabela "por 100 g" ou "por porção". Para alimentos sem rótulo, a Tabela TACO (Unicamp) é uma boa fonte.'),
    tabela, vazio
  );
}

function apagarAlimento(a) {
  if (a.usado_em.length) {
    alert(`"${a.nome}" está em: ${a.usado_em.join(', ')}. Tire-o dessas receitas antes de apagar.`);
    return;
  }
  if (!confirm(`Apagar "${a.nome}"? Não dá para desfazer.`)) return;
  try { livro.remover_alimento(a.id); guardar(); desenhar(); } catch (e) { alert(msgErro(e)); }
}

function abrirAlimento(id) {
  const a = id ? JSON.parse(livro.alimento(id)) : {
    id: 0, nome: '', unidade: 'g', preco: NaN, qtd_embalagem: NaN, base_nutricional: 100,
    nutrientes: Object.fromEntries(NUTS.map(([k]) => [k, NaN])), gramas_por_unidade: null, obs: ''
  };
  const dlg = document.getElementById('rc-dialogo');
  const msg = h('p', { class: 'rc-msg erro', role: 'alert' });

  const numInput = (valor, rotulo, nome) => {
    const i = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', name: nome, value: valorCampo(valor), 'aria-label': rotulo });
    i.addEventListener('input', () => i.setAttribute('aria-invalid', i.value.trim() && lerOuNulo(i.value) == null ? 'true' : 'false'));
    return i;
  };
  const rotuloCampo = (texto, input, dica) => h('label', { class: 'rc-campo' }, h('span', null, texto), input, dica != null ? h('small', null, dica) : null);

  const nome = h('input', { type: 'text', value: a.nome, autocomplete: 'off', required: true, placeholder: 'Ex.: Farinha de trigo' });
  const unidades = h('div', { class: 'rc-opcoes', role: 'radiogroup', 'aria-label': 'Como você compra e mede' },
    [['g', 'Por peso (g)'], ['ml', 'Por volume (ml)'], ['un', 'Por unidade']].map(([v, t]) =>
      h('label', null, h('input', { type: 'radio', name: 'unidade', value: v, checked: a.unidade === v }), t))
  );
  const preco = numInput(a.preco, 'Preço da embalagem', 'preco');
  const qtd = numInput(a.qtd_embalagem, 'Quantidade na embalagem', 'qtd');
  const base = numInput(a.base_nutricional, 'Quantidade de referência da tabela', 'base');
  const gpu = numInput(a.gramas_por_unidade, 'Gramas por unidade', 'gpu');
  const obs = h('input', { type: 'text', value: a.obs || '', autocomplete: 'off', placeholder: 'Opcional: marca, onde comprou…' });
  const nutInputs = Object.fromEntries(NUTS.map(([k, t, u]) => [k, numInput(a.nutrientes[k], `${t} (${u})`, k)]));

  const rotQtd = h('span', null, '');
  const rotBase = h('span', null, '');
  const caixaGpu = rotuloCampo('', gpu, '');
  const precoRef = h('p', { class: 'rc-dica', role: 'status' });

  const unidadeAtual = () => dlg.querySelector('input[name="unidade"]:checked')?.value || 'g';
  const ajustar = () => {
    const u = unidadeAtual();
    rotQtd.textContent = `Quanto vem (${u})`;
    rotBase.textContent = u;
    caixaGpu.hidden = u === 'g';
    caixaGpu.querySelector('span').textContent = u === 'ml' ? 'Densidade (g por ml)' : 'Peso de 1 unidade (g)';
    caixaGpu.querySelector('small').textContent = u === 'ml' ? 'Opcional. Água e leite ≈ 1; óleo ≈ 0,92.' : 'Opcional. Usado para somar o peso da receita.';
    const p = lerOuNulo(preco.value), q = lerOuNulo(qtd.value);
    precoRef.textContent = p != null && q ? `Sai a ${moeda(p / q * (u === 'un' ? 1 : 100))} ${u === 'un' ? 'por unidade' : 'a cada 100 ' + u}.` : '';
  };
  unidades.addEventListener('change', () => {
    if (unidadeAtual() === 'un' && lerOuNulo(base.value) === 100) base.value = '1';
    else if (unidadeAtual() !== 'un' && lerOuNulo(base.value) === 1) base.value = '100';
    ajustar();
  });
  preco.addEventListener('input', ajustar);
  qtd.addEventListener('input', ajustar);

  const form = h('form', { method: 'dialog', novalidate: true },
    h('h2', null, id ? 'Editar alimento' : 'Novo alimento'),
    h('div', { class: 'rc-campos' }, h('label', { class: 'rc-campo largo' }, h('span', null, 'Nome'), nome)),
    h('fieldset', null, h('legend', null, 'Compra'),
      unidades,
      h('div', { class: 'rc-campos' },
        rotuloCampo('Preço pago (R$)', preco),
        h('label', { class: 'rc-campo' }, rotQtd, qtd),
        caixaGpu
      ),
      precoRef
    ),
    h('fieldset', null, h('legend', null, 'Tabela nutricional'),
      a.sem_tabela ? h('p', { class: 'rc-sem-tabela' }, 'Cadastrado pela receita só com o preço. Preencha a tabela para ele entrar na informação nutricional.') : null,
      h('div', { class: 'rc-base' }, 'Valores por', base, rotBase),
      h('div', { class: 'rc-campos' }, NUTS.map(([k, t, u]) => rotuloCampo(`${t} (${u})`, nutInputs[k])))
    ),
    h('div', { class: 'rc-campos' }, h('label', { class: 'rc-campo largo' }, h('span', null, 'Observação'), obs)),
    msg,
    h('div', { class: 'rc-acoes' },
      h('button', { type: 'submit', class: 'btn', value: 'salvar' }, 'Salvar alimento'),
      h('button', { type: 'button', class: 'bt-leve', onclick: () => dlg.close() }, 'Cancelar')
    )
  );
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const u = unidadeAtual();
    const nut = Object.fromEntries(NUTS.map(([k]) => [k, lerOuNulo(nutInputs[k].value) ?? 0]));
    const dados = {
      id: a.id, nome: nome.value, unidade: u,
      preco: lerOuNulo(preco.value) ?? -1,
      qtd_embalagem: lerOuNulo(qtd.value) ?? 0,
      base_nutricional: lerOuNulo(base.value) ?? 0,
      nutrientes: nut,
      gramas_por_unidade: u === 'g' ? null : lerOuNulo(gpu.value),
      obs: obs.value
    };
    if (preco.value.trim() === '') { msg.textContent = 'Informe o preço pago (pode ser 0).'; preco.focus(); return; }
    try {
      livro.salvar_alimento(JSON.stringify(dados));
      guardar();
      dlg.close();
      desenhar();
    } catch (e) { msg.textContent = msgErro(e); }
  });

  dlg.replaceChildren(form);
  ajustar();
  dlg.showModal();
  nome.focus();
}

/* ======================================================================
   ARQUIVO: exportar, importar, recomeçar
   ====================================================================== */
function exportar() {
  const blob = new Blob([livro.exportar()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: `receitas-polypus-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function importar(arquivo) {
  if (arquivo.size > 5_000_000) { alert('O arquivo é grande demais (mais de 5 MB).'); return; }
  if (sujo && !confirm('A receita aberta tem mudanças não salvas, que serão perdidas ao importar. Continuar?')) return;
  arquivo.text().then((texto) => {
    let novo;
    try { novo = Livro.carregar(texto); } catch (e) { alert(`Não foi possível importar “${arquivo.name}”. ${msgErro(e)}`); return; }
    if (!confirm(`Trocar o que está aqui por ${novo.total_alimentos()} alimentos e ${novo.total_receitas()} receitas do arquivo?`)) { novo.free(); return; }
    livro.free(); livro = novo; guardar();
    atual = null; rascunho = null; sujo = false; desenhar();
  }, () => alert('Não foi possível ler o arquivo.'));
}
function recomecar() {
  if (!confirm('Apagar todos os alimentos e receitas deste navegador e começar do zero? Exporte antes se quiser guardar.')) return;
  livro.free(); livro = new Livro(); guardar();
  atual = null; rascunho = null; sujo = false; desenhar();
}

/* ---------- Início ---------- */
async function iniciar() {
  try {
    await init();
  } catch (e) {
    raiz.replaceChildren(h('div', { class: 'rc-erro-geral' }, 'Não foi possível carregar o motor de cálculo (WebAssembly). Abra o site por um servidor local, não direto pelo arquivo. ', msgErro(e)));
    return;
  }
  let salvo = null;
  try { salvo = localStorage.getItem(CHAVE); } catch (e) { /* sem armazenamento */ }
  try { livro = salvo ? Livro.carregar(salvo) : new Livro(); } catch (e) {
    alert('O caderno salvo neste navegador não pôde ser lido; a ferramenta começa vazia.\n\n' + msgErro(e));
    livro = new Livro();
  }

  const arquivo = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
  arquivo.addEventListener('change', () => { if (arquivo.files[0]) importar(arquivo.files[0]); arquivo.value = ''; });

  const aba_ = (id, texto) => h('button', { type: 'button', class: 'chip', 'data-aba': id, 'aria-pressed': 'false', onclick: () => irPara(id) }, texto, ' ', h('span', null, ''));
  raiz.replaceChildren(
    h('div', { class: 'rc-barra' },
      h('div', { class: 'chips', role: 'group', 'aria-label': 'Seções da ferramenta' }, aba_('receitas', 'Receitas'), aba_('plano', 'Plano da semana'), aba_('alimentos', 'Alimentos')),
      h('div', { class: 'acoes-arquivo' },
        h('button', { type: 'button', class: 'bt-leve', onclick: exportar }, 'Exportar'),
        h('button', { type: 'button', class: 'bt-leve', onclick: () => arquivo.click() }, 'Importar'),
        h('button', { type: 'button', class: 'bt-leve', onclick: recomecar }, 'Recomeçar'),
        arquivo
      )
    ),
    h('div', { id: 'rc-conteudo' })
  );
  if (location.hash === '#plano') aba = 'plano';
  window.addEventListener('beforeunload', (ev) => { if (sujo) { ev.preventDefault(); ev.returnValue = ''; } });
  desenhar();
}

iniciar();
