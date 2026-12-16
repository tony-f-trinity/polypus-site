/* Polypus · Distribuidor de verba — tela da ferramenta.
   A lista, a leitura dos valores, o algoritmo, as travas e os textos do resultado ficam no
   núcleo em Rust (rust/verba, compilado para wasm/). Este arquivo só desenha a tela e guarda
   a lista no localStorage do navegador. */
import init, { Distribuidor } from '../wasm/verba.js';

const CHAVE = 'pp-verba-v1';
const raiz = document.getElementById('vb-app');
let d;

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
const ICONE_FECHADO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
const ICONE_ABERTO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/></svg>';
const ICONE_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

function guardar() {
  try { localStorage.setItem(CHAVE, d.exportar()); } catch (e) { /* modo privado: segue só na memória */ }
}

/* ---------- Lista editável ----------
   Projetos são contêineres: cada um mostra os seus produtos dentro de uma caixa; os produtos
   sem projeto aparecem depois, em "Produtos avulsos". */
function linhaProduto(p, opcoes, projetos) {
  const nome = h('input', { type: 'text', class: 'vb-nome', id: `vb-nome-${p.id}`, 'aria-label': 'Nome do produto', placeholder: 'Nome do produto', autocomplete: 'off' });
  const preco = h('input', { type: 'text', class: 'vb-preco', inputmode: 'decimal', 'aria-label': 'Preço em reais', placeholder: '0,00', autocomplete: 'off' });
  const prio = h('select', { 'aria-label': 'Prioridade' },
    opcoes.map((o) => h('option', { value: o.prioridade }, `${o.prioridade}${o.prioridade === 5 ? ' · máx.' : o.prioridade === 0 ? ' · mín.' : ''}`)));
  nome.value = p.nome;
  preco.value = p.preco_campo;
  prio.value = String(p.prioridade);
  nome.addEventListener('input', () => { d.definir_nome(p.id, nome.value); atualizar(); });
  preco.addEventListener('input', () => { d.definir_preco(p.id, preco.value); atualizar(); });
  preco.addEventListener('blur', () => { preco.value = d.preco_campo(p.id); });
  prio.addEventListener('change', () => { d.definir_prioridade(p.id, Number(prio.value)); atualizar(); });
  const filhos = [nome, preco, prio];
  if (projetos.length) {
    const onde = h('select', { class: 'vb-onde', 'aria-label': 'Projeto do produto' },
      h('option', { value: 0 }, 'Avulso'),
      projetos.map((j) => h('option', { value: j.id }, j.nome.trim() || 'Projeto sem nome')));
    onde.value = String(p.projeto || 0);
    onde.addEventListener('change', () => {
      d.definir_projeto(p.id, Number(onde.value)); desenharLista(); atualizar();
      const n = $(`vb-nome-${p.id}`); if (n) n.focus();
    });
    filhos.push(onde);
  }
  filhos.push(h('button', { type: 'button', class: 'vb-del', 'aria-label': `Remover ${p.nome || 'produto'}`, title: 'Remover produto', html: ICONE_X,
    onclick: () => { d.remover(p.id); desenharLista(); atualizar(); } }));
  return h('div', { class: 'vb-linha', id: `vb-linha-${p.id}`, 'data-travado': p.travado ? 'true' : null }, filhos);
}

function caixaProjeto(j, dentro, opcoes, projetos) {
  const nome = h('input', { type: 'text', class: 'vb-pnome', id: `vb-pnome-${j.id}`, 'aria-label': 'Nome do projeto', placeholder: 'Nome do projeto', autocomplete: 'off' });
  nome.value = j.nome;
  nome.addEventListener('input', () => {
    d.definir_nome_projeto(j.id, nome.value);
    // o nome aparece nos seletores "Projeto" de cada produto
    document.querySelectorAll(`.vb-onde option[value="${j.id}"]`).forEach((o) => { o.textContent = nome.value.trim() || 'Projeto sem nome'; });
    atualizar();
  });
  const prio = h('select', { 'aria-label': 'Prioridade do projeto' },
    opcoes.map((o) => h('option', { value: o.prioridade }, `${o.prioridade}${o.prioridade === 5 ? ' · máx.' : o.prioridade === 0 ? ' · mín.' : ''}`)));
  prio.value = String(j.prioridade);
  prio.addEventListener('change', () => { d.definir_prioridade_projeto(j.id, Number(prio.value)); atualizar(); });
  const del = h('button', { type: 'button', class: 'vb-del', 'aria-label': `Desfazer o projeto ${j.nome || 'sem nome'}`, title: 'Desfazer o projeto (os produtos ficam como avulsos)', html: ICONE_X,
    onclick: () => { d.remover_projeto(j.id, false); desenharLista(); atualizar(); } });
  return h('div', { class: 'vb-projeto', id: `vb-projeto-${j.id}`, 'data-travado': j.travado ? 'true' : null },
    h('div', { class: 'vb-projeto-topo' },
      h('span', { class: 'vb-rotulo vb-projeto-tag' }, 'Projeto'),
      nome, prio, del),
    h('div', { class: 'vb-projeto-corpo' },
      dentro.length ? dentro.map((p) => linhaProduto(p, opcoes, projetos))
        : h('p', { class: 'vb-vazio' }, 'Projeto vazio. Adicione produtos aqui ou mova produtos avulsos para ele.')),
    h('div', { class: 'vb-projeto-pe' },
      h('button', { type: 'button', class: 'bt-leve', onclick: () => {
        const id = d.adicionar(); d.definir_projeto(id, j.id); desenharLista(); atualizar(); const n = $(`vb-nome-${id}`); if (n) n.focus();
      } }, '+ Produto neste projeto'),
      h('span', { class: 'vb-projeto-total', id: `vb-ptotal-${j.id}` })));
}

function desenharLista() {
  const lista = $('vb-lista');
  const produtos = JSON.parse(d.produtos());
  const projetos = JSON.parse(d.projetos());
  lista.parentElement.classList.toggle('com-projetos', projetos.length > 0);
  if (!produtos.length && !projetos.length) {
    lista.replaceChildren(h('p', { class: 'vb-vazio' }, 'Nenhum produto. Use “Adicionar produto” ou “Novo projeto” para começar.'));
    return;
  }
  const opcoes = JSON.parse(d.pesos());
  const avulsos = produtos.filter((p) => !p.projeto);
  const partes = projetos.map((j) => caixaProjeto(j, produtos.filter((p) => p.projeto === j.id), opcoes, projetos));
  if (projetos.length) partes.push(h('p', { class: 'vb-rotulo vb-avulsos' }, 'Produtos avulsos'));
  if (avulsos.length) partes.push(...avulsos.map((p) => linhaProduto(p, opcoes, projetos)));
  else if (projetos.length) partes.push(h('p', { class: 'vb-vazio' }, 'Nenhum produto avulso.'));
  lista.replaceChildren(...partes);
}

/* ---------- Resultado ---------- */
function linhaResultado(i, dentroDeProjeto) {
  const tipo = i.projeto ? 'projeto' : 'produto';
  return h('div', { class: `vb-item${i.projeto ? ' vb-item-projeto' : ''}` },
    h('button', { type: 'button', class: 'vb-trava', id: `vb-trava-${tipo}-${i.id}`, 'data-id': i.id, 'data-tipo': tipo, 'aria-pressed': String(i.travado),
      'aria-label': i.rotulo_trava, title: i.travado ? 'Destravar o mínimo' : 'Travar este valor como mínimo', html: i.travado ? ICONE_FECHADO : ICONE_ABERTO }),
    h('span', { class: 'vb-item-nome' },
      i.projeto && h('span', { class: 'vb-projeto-tag' }, 'Projeto'),
      dentroDeProjeto && h('span', { class: 'vb-pchip vb-pchip-mini', 'data-p': i.prioridade, title: `Prioridade ${i.prioridade} dentro do projeto` }, i.prioridade),
      i.nome),
    h('span', { class: 'vb-item-valor' }, i.alocado, ' ', h('small', null, `/ ${i.preco}`)),
    h('div', { class: 'vb-item-barra' },
      h('div', { class: 'vb-trilho' }, h('i', { class: i.estado, style: `width:${(i.fracao * 100).toFixed(2)}%` }),
        i.marca_minimo != null && h('b', { class: 'vb-marca', style: `left:${(i.marca_minimo * 100).toFixed(2)}%`, 'aria-hidden': 'true' })),
      h('span', { class: `vb-selo ${i.estado}` }, i.etiqueta)),
    i.itens && h('div', { class: 'vb-subitens', role: 'group', 'aria-label': `Produtos do projeto ${i.nome}` },
      i.itens.map((sub) => linhaResultado(sub, true))));
}

function atualizar(focarId) {
  guardar();
  const r = JSON.parse(d.resultado());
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
  document.querySelectorAll('.vb-linha').forEach((l) => l.toggleAttribute('data-travado', travados.has(Number(l.id.slice(9)))));
  document.querySelectorAll('.vb-projeto').forEach((c) => c.toggleAttribute('data-travado', pTravados.has(Number(c.id.slice(11)))));
  for (const j of JSON.parse(d.projetos())) {
    const t = $(`vb-ptotal-${j.id}`);
    if (t) t.textContent = `${j.total_produtos} ${j.total_produtos === 1 ? 'produto' : 'produtos'} · ${j.total}`;
  }

  const out = $('vb-resultado');
  if (r.vazio) {
    out.replaceChildren(h('p', { class: 'vb-vazio' }, 'Cadastre produtos com preço para ver a distribuição.'));
    return;
  }
  out.replaceChildren(...r.faixas.map((f) => h('div', { class: 'vb-faixa' },
    h('div', { class: 'vb-faixa-topo' },
      h('span', { class: 'vb-faixa-titulo' },
        h('span', { class: 'vb-pchip', 'data-p': f.prioridade }, f.prioridade),
        `Prioridade ${f.prioridade} `, h('small', null, `peso ×${f.peso}`)),
      h('span', { class: 'vb-faixa-soma' }, f.soma)),
    f.itens.map((i) => linhaResultado(i, false)))));
  if (focarId) { const b = $(focarId); if (b) b.focus(); }
}

/* ---------- Arquivos: exportar e importar ----------
   O conteúdo dos arquivos (JSON e planilha CSV), a validação e as mensagens de erro vêm do Rust. */
function baixar(conteudo, nome, tipo) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = h('a', { href: url, download: nome });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const hoje = () => new Date().toISOString().slice(0, 10);
function avisoArquivo(texto, erro) {
  const m = $('vb-arquivo-msg');
  m.textContent = texto;
  m.classList.toggle('erro', !!erro);
  m.hidden = !texto;
}
function importar(arquivo, aoTrocar) {
  if (arquivo.size > 2_000_000) { avisoArquivo('O arquivo é grande demais (mais de 2 MB).', true); return; }
  arquivo.text().then((texto) => {
    let novo;
    try { novo = d.importar(texto); } catch (e) {
      avisoArquivo(`Não foi possível importar “${arquivo.name}”. ${(e && e.message) || e}`, true);
      return;
    }
    if ((d.total_produtos() || d.total_projetos()) && !confirm(`Trocar a lista atual (${d.resumo()}) pela do arquivo (${novo.resumo()})?`)) { novo.free(); return; }
    d.free(); d = novo;
    aoTrocar();
    avisoArquivo(`Lista importada de “${arquivo.name}”: ${d.resumo()}.`);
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
  try { salvo = localStorage.getItem(CHAVE); } catch (e) { /* sem armazenamento */ }
  try { d = salvo ? Distribuidor.carregar(salvo) : Distribuidor.exemplo(); } catch (e) { d = Distribuidor.exemplo(); }

  const verba = h('input', { type: 'text', id: 'vb-verba', inputmode: 'decimal', autocomplete: 'off' });
  verba.value = d.verba_campo();
  verba.addEventListener('input', () => { d.definir_verba(verba.value); atualizar(); });
  verba.addEventListener('blur', () => { verba.value = d.verba_campo(); });

  const recarregar = () => { verba.value = d.verba_campo(); desenharLista(); atualizar(); };
  const escolher = h('input', { type: 'file', accept: '.json,.csv,.txt,application/json,text/csv', hidden: true });
  escolher.addEventListener('change', () => { if (escolher.files[0]) importar(escolher.files[0], recarregar); escolher.value = ''; });

  const resumo = (id, rotulo, extra) => h('div', null, h('span', { class: 'vb-rotulo', id: extra }, rotulo), h('span', { class: 'vb-valor', id }, '—'));

  raiz.replaceChildren(h('div', { class: 'vb-colunas' },
    h('section', { class: 'vb-painel', 'aria-label': 'Entrada' },
      h('div', { class: 'vb-verba' }, h('label', { class: 'vb-rotulo', for: 'vb-verba' }, 'Verba disponível (R$)'), verba),
      h('div', { class: 'vb-pesos' },
        h('span', { class: 'vb-rotulo' }, 'Peso de cada prioridade'),
        h('div', { class: 'vb-pesos-grade' }, JSON.parse(d.pesos()).map((p) => h('div', { class: 'vb-peso' }, h('span', null, `Prior. ${p.prioridade}`), h('b', null, `×${p.peso}`))))),
      h('div', { class: 'vb-tabela' },
        h('div', { class: 'vb-cabeca' },
          h('span', { class: 'vb-rotulo' }, 'Produto'), h('span', { class: 'vb-rotulo vb-dir' }, 'Preço (R$)'), h('span', { class: 'vb-rotulo' }, 'Prioridade'), h('span')),
        h('div', { id: 'vb-lista', class: 'vb-lista' })),
      h('div', { class: 'vb-acoes' },
        h('button', { type: 'button', class: 'btn', onclick: () => {
          const id = d.adicionar(); desenharLista(); atualizar(); const n = $(`vb-nome-${id}`); if (n) n.focus();
        } }, '+ Adicionar produto'),
        h('button', { type: 'button', class: 'btn', onclick: () => {
          const id = d.adicionar_projeto(); desenharLista(); atualizar(); const n = $(`vb-pnome-${id}`); if (n) n.focus();
        } }, '+ Novo projeto'),
        h('button', { type: 'button', class: 'bt-leve', onclick: () => { d.destravar_todos(); atualizar(); } }, 'Destravar todos'),
        h('button', { type: 'button', class: 'bt-leve', onclick: () => {
          if ((d.total_produtos() || d.total_projetos()) && !confirm('Trocar a lista atual pelo exemplo?')) return;
          d.restaurar_exemplo(); verba.value = d.verba_campo(); desenharLista(); atualizar();
        } }, 'Restaurar exemplo'),
        h('button', { type: 'button', class: 'bt-leve bt-perigo', onclick: () => {
          if ((d.total_produtos() || d.total_projetos()) && !confirm('Apagar todos os produtos e projetos da lista?')) return;
          d.limpar(); desenharLista(); atualizar();
        } }, 'Limpar lista')),
      h('div', { class: 'vb-arquivo' },
        h('span', { class: 'vb-rotulo' }, 'Arquivo'),
        h('div', { class: 'vb-acoes' },
          h('button', { type: 'button', class: 'bt-leve', onclick: () => { baixar(d.exportar(), `verba-polypus-${hoje()}.json`, 'application/json'); avisoArquivo(''); } }, 'Exportar lista (.json)'),
          h('button', { type: 'button', class: 'bt-leve', onclick: () => { baixar(d.exportar_csv(), `verba-polypus-${hoje()}.csv`, 'text/csv;charset=utf-8'); avisoArquivo(''); } }, 'Exportar planilha (.csv)'),
          h('button', { type: 'button', class: 'bt-leve', onclick: () => escolher.click() }, 'Importar…'),
          escolher),
        h('p', { class: 'vb-arquivo-msg', id: 'vb-arquivo-msg', role: 'status', hidden: true }),
        h('p', { class: 'vb-arquivo-dica' }, 'O .json guarda a lista exatamente como está. A planilha abre no Excel ou no Google Planilhas com as colunas Produto, Preço, Prioridade, Mínimo travado e Projeto; dá para editar lá e importar de volta.'))),
    h('section', { class: 'vb-painel', 'aria-label': 'Resultado', 'aria-live': 'polite' },
      h('h2', null, 'Distribuição'),
      h('div', { class: 'vb-resumo' },
        resumo('vb-necessario', 'Necessário'), resumo('vb-travado', 'Mínimos'),
        resumo('vb-distribuido', 'Distribuído'), resumo('vb-sobra', 'Sobra', 'vb-sobra-rotulo')),
      h('div', { class: 'vb-barra', id: 'vb-barra', role: 'img', 'aria-label': '' }, h('i', { class: 'l', id: 'vb-barra-l' }), h('i', { class: 'a', id: 'vb-barra-a' })),
      h('p', { class: 'vb-aviso', id: 'vb-aviso', hidden: true }),
      h('div', { id: 'vb-resultado' }),
      h('p', { class: 'vb-nota' }, 'A porcentagem do preço que cada produto recebe é proporcional ao peso da sua prioridade: um produto de prioridade 5 (peso 6) recebe seis vezes a porcentagem de um de prioridade 0 (peso 1). Quando um produto atinge o preço cheio, o excedente volta para os demais. O cadeado trava o valor atual como mínimo: o produto continua na divisão e pode receber mais, mas não fica abaixo do mínimo se as prioridades mudarem ou a verba diminuir. Só quando a verba não cobre a soma dos mínimos eles são reduzidos, na mesma proporção.'),
      h('p', { class: 'vb-nota' }, 'Um projeto junta vários produtos num só item: ele entra na divisão com a prioridade dele e o preço igual à soma dos produtos. O valor que o projeto recebe é então repartido entre os produtos de dentro, pela prioridade de cada um. Dá para travar o projeto inteiro ou um produto de dentro; o projeto nunca recebe menos que a soma dos mínimos dos seus produtos.'))));

  // Travar = guardar o valor de agora; destravar = voltar à divisão
  $('vb-resultado').addEventListener('click', (e) => {
    const b = e.target.closest('.vb-trava');
    if (!b) return;
    if (b.dataset.tipo === 'projeto') d.alternar_trava_projeto(Number(b.dataset.id));
    else d.alternar_trava(Number(b.dataset.id));
    atualizar(b.id);
  });

  desenharLista();
  atualizar();
}

iniciar();
