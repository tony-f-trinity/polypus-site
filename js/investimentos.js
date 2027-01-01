/* Polypus · Divisor de investimentos — tela da ferramenta.
   O aporte, a divisão entre as classes (pelos pesos ou rebalanceando), os modelos e os textos
   ficam no núcleo em Rust (rust/investimentos, compilado para wasm/). Este arquivo só desenha
   a tela e guarda os valores no localStorage do navegador. */
import init, { Carteira } from '../wasm/investimentos.js';

const CHAVE = 'pp-investimentos-v1';
const CHAVE_CALENDARIO = 'pp-calendario-v1';
const raiz = document.getElementById('iv-app');
let c;
let desfazer = null; // JSON de antes do último "registrar aporte"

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
/** replaceChildren que ignora null/false (filhos condicionais). */
const por = (n, ...filhos) => n.replaceChildren(...filhos.flat().filter((x) => x != null && x !== false));
const ICONE_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const ICONE_CIMA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>';
const ICONE_BAIXO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
const moeda = (centavos) => (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function guardar() {
  try { localStorage.setItem(CHAVE, c.exportar()); } catch (e) { /* modo privado: segue só na memória */ }
}

/* Campo com prefixo/sufixo: lê a cada tecla, reformata ao sair. */
function entrada({ id, rotulo, prefixo, sufixo, valor, definir, campo, classe, modo = 'decimal', placeholder }) {
  const input = h('input', { type: 'text', id, inputmode: modo, autocomplete: 'off', 'aria-label': rotulo, placeholder });
  input.value = valor;
  input.addEventListener('input', () => { definir(input.value); atualizar(); });
  if (campo) input.addEventListener('blur', () => { input.value = campo(); });
  return h('div', { class: `iv-entrada ${classe || ''}` }, prefixo && h('span', null, prefixo), input, sufixo && h('span', null, sufixo));
}

/* ---------- Renda vinda do Calendário ---------- */
function rendaCalendario() {
  try {
    const d = JSON.parse(localStorage.getItem(CHAVE_CALENDARIO) || 'null');
    if (!d || !Array.isArray(d.pagamentos)) return 0;
    return d.pagamentos.reduce((s, p) => s + (Number(p.valor) > 0 ? Number(p.valor) : 0), 0);
  } catch (e) { return 0; }
}
function desenharCalendario() {
  const alvo = $('iv-cal');
  const renda = rendaCalendario();
  if (!renda || renda === c.salario_centavos()) { por(alvo, ); return; }
  if (!c.confirmado()) { c.definir_salario_centavos(renda); $('iv-salario').value = c.salario_campo(); atualizar(); return; }
  por(alvo, h('button', { type: 'button', class: 'bt-leve', onclick: () => {
    c.definir_salario_centavos(renda);
    $('iv-salario').value = c.salario_campo();
    atualizar();
  } }, `Usar a renda do Calendário (${moeda(renda)})`));
}

/* ---------- Confirmar a divisão ----------
   O exemplo (a divisão recomendada) aparece já calculado, mas só conta no Caminho depois que a
   pessoa mexe em algo ou clica em "Usar esta divisão". */
function desenharConfirmar() {
  const alvo = $('iv-confirmar');
  if (!alvo) return;
  if (c.confirmado()) { por(alvo); alvo.hidden = true; return; }
  alvo.hidden = false;
  por(alvo,
    h('p', null, h('b', null, 'Esta é a divisão recomendada. '), 'Ajuste o salário, a porcentagem ou as classes, ou use como está. Na primeira vez a porcentagem pode ser provisória: você revê no fim do Caminho das finanças.'),
    h('button', { type: 'button', class: 'btn', id: 'iv-usar', onclick: () => { confirmar(); avisar('Divisão confirmada.'); } }, 'Usar esta divisão ✓'));
}
function confirmar() {
  if (c.confirmado()) return;
  c.confirmar();
  guardar();
  desenharConfirmar();
}

/* ---------- Porcentagem ---------- */
function preencherPct() {
  $('iv-pct').value = c.pct_campo();
  $('iv-pct-faixa').value = c.pct_inteiro();
}

/* ---------- Classes ---------- */
function desenharClasses(focar) {
  const lista = $('iv-classes');
  const classes = JSON.parse(c.classes());
  const comSaldo = c.modo() === 'rebalancear';
  lista.classList.toggle('com-saldo', comSaldo);
  if (!classes.length) {
    por(lista, h('p', { class: 'mudo' }, 'Nenhuma classe. Adicione uma ou comece por um modelo.'));
  } else {
    por(lista, 
      h('div', { class: 'iv-classe iv-classe-cabeca', 'aria-hidden': 'true' },
        h('span'), h('span', null, 'Classe'), h('span', null, 'Peso'), comSaldo ? h('span', null, 'Já tenho') : null, h('span')),
      ...classes.map((k, i) => h('div', { class: 'iv-classe', 'data-id': k.id },
        h('span', { class: 'iv-cor', 'data-cor': k.cor, 'aria-hidden': 'true' }),
        h('input', { type: 'text', class: 'iv-nome', id: `iv-nome-${k.id}`, value: k.nome, maxlength: '60', placeholder: `Classe ${i + 1}`,
          'aria-label': `Nome da classe ${i + 1}`, autocomplete: 'off',
          oninput: (e) => { c.definir_nome(k.id, e.target.value); atualizar(); } }),
        entrada({ id: `iv-peso-${k.id}`, rotulo: `Peso de ${k.nome || `classe ${i + 1}`}`, sufixo: '%', valor: k.peso, classe: 'iv-peso',
          definir: (t) => c.definir_peso(k.id, t), campo: () => c.peso_campo(k.id) }),
        comSaldo ? entrada({ id: `iv-saldo-${k.id}`, rotulo: `Quanto já tem em ${k.nome || `classe ${i + 1}`}`, prefixo: 'R$', valor: k.saldo,
          classe: 'iv-saldo', placeholder: '0,00', definir: (t) => c.definir_saldo(k.id, t), campo: () => c.saldo_campo(k.id) }) : null,
        h('div', { class: 'iv-classe-acoes' },
          h('button', { type: 'button', class: 'iv-icone', 'aria-label': 'Subir', title: 'Subir', html: ICONE_CIMA, disabled: i === 0,
            onclick: () => { c.mover(k.id, -1); depoisDeMudarClasses(`iv-nome-${k.id}`); } }),
          h('button', { type: 'button', class: 'iv-icone', 'aria-label': 'Descer', title: 'Descer', html: ICONE_BAIXO, disabled: i === classes.length - 1,
            onclick: () => { c.mover(k.id, 1); depoisDeMudarClasses(`iv-nome-${k.id}`); } }),
          h('button', { type: 'button', class: 'iv-icone iv-del', 'aria-label': `Remover ${k.nome || `classe ${i + 1}`}`, title: 'Remover', html: ICONE_X,
            onclick: () => { c.remover(k.id); depoisDeMudarClasses(); } })))),
    );
  }
  $('iv-adicionar').disabled = c.total_classes() >= Carteira.limite_classes();
  if (focar) { const n = $(focar); if (n) n.focus(); }
}
function depoisDeMudarClasses(focar) {
  desenharClasses(focar);
  atualizar();
}

function preencherModo() {
  const m = c.modo();
  $('iv-m-pesos').setAttribute('aria-pressed', String(m === 'pesos'));
  $('iv-m-rebalancear').setAttribute('aria-pressed', String(m === 'rebalancear'));
  $('iv-modo-ajuda').textContent = m === 'pesos'
    ? 'O aporte é dividido na proporção dos pesos, todo mês igual.'
    : 'Informe quanto já tem em cada classe: o aporte vai para as que estão abaixo da meta, na proporção do que falta a cada uma.';
}

/* ---------- Resultado ---------- */
const dica = h('div', { class: 'iv-tip', role: 'tooltip', hidden: true });
function mostrarDica(seg, l) {
  dica.replaceChildren(h('strong', null, l.nome), h('span', null, `${l.valor_texto} · ${l.fatia_texto} do aporte`));
  dica.hidden = false;
  const barra = seg.parentElement.getBoundingClientRect();
  const r = seg.getBoundingClientRect();
  const meio = r.left + r.width / 2 - barra.left;
  dica.style.left = `${Math.max(0, Math.min(barra.width, meio))}px`;
  destacar(l.id);
}
function esconderDica() { dica.hidden = true; destacar(null); }
function destacar(id) {
  document.querySelectorAll('.iv-item').forEach((n) => n.classList.toggle('destaque', id != null && n.dataset.id === String(id)));
}

function atualizar() {
  guardar();
  const r = JSON.parse(c.resultado());

  $('iv-aporte-linha').textContent = r.aporte > 0
    ? `${r.aporte_texto} por mês para investir · ${r.resto_texto} ficam para o resto`
    : 'Nada vai para investimentos ainda.';

  const soma = $('iv-soma');
  por(soma, ...[
    h('span', { class: r.pesos_ok ? 'iv-ok' : 'iv-alerta' }, `Soma dos pesos: ${r.soma_pesos_texto}`),
    !r.pesos_ok && r.linhas.length ? h('button', { type: 'button', class: 'bt-leve', onclick: () => {
      c.ajustar_pesos(); desenharClasses(); atualizar();
    } }, 'Ajustar para 100%') : null].filter(Boolean));
  $('iv-aviso').textContent = r.aviso || '';
  $('iv-aviso').hidden = !r.aviso;

  const saida = $('iv-saida');
  if (r.falta) {
    por(saida, h('p', { class: 'iv-falta' }, r.falta));
    $('iv-acoes-resultado').hidden = true;
    desenharCalendario();
    return;
  }
  $('iv-acoes-resultado').hidden = false;
  const rebal = r.modo === 'rebalancear';
  const visiveis = r.linhas.filter((l) => l.valor > 0);

  const barra = h('div', { class: 'iv-barra', role: 'img', 'aria-label': `Divisão do aporte: ${visiveis.map((l) => `${l.nome} ${l.fatia_texto}`).join(', ')}` },
    visiveis.map((l) => {
      const seg = h('i', { 'data-cor': l.cor, style: `flex-grow:${l.valor}` });
      seg.addEventListener('pointerenter', () => mostrarDica(seg, l));
      seg.addEventListener('pointerleave', esconderDica);
      return seg;
    }),
    dica);

  por(saida, 
    h('div', { class: 'iv-heroi' },
      h('span', { class: 'iv-rotulo' }, `${r.pct_texto} do salário`),
      h('strong', null, r.aporte_texto),
      h('small', null, `por mês · ${r.ano_texto} em 12 meses, sem contar o rendimento`)),
    barra,
    h('ul', { class: 'iv-itens' }, r.linhas.map((l) => h('li', {
      class: `iv-item${l.valor === 0 ? ' zero' : ''}`, 'data-id': l.id,
      onpointerenter: () => destacar(l.id), onpointerleave: () => destacar(null),
    },
      h('span', { class: 'iv-cor', 'data-cor': l.cor, 'aria-hidden': 'true' }),
      h('span', { class: 'iv-item-nome' }, l.nome,
        h('small', null, rebal
          ? `Carteira: ${l.agora_texto} hoje → ${l.depois_texto} depois · meta ${l.meta_texto} (${l.desvio_texto})`
          : `${l.fatia_texto} do aporte · ${l.ano_texto} em 12 meses`)),
      h('b', null, l.valor_texto)))),
    rebal ? h('p', { class: 'iv-carteira' }, `Carteira hoje ${r.carteira_agora} → depois do aporte ${r.carteira_depois}`) : null,
  );
  desenharCalendario();
}

function registrar() {
  const antes = c.exportar();
  if (!c.registrar_aporte()) return;
  confirmar();
  desfazer = antes;
  if (c.modo() !== 'rebalancear') { c.definir_modo('rebalancear'); preencherModo(); }
  desenharClasses();
  atualizar();
  avisar('Aporte somado ao “Já tenho” de cada classe.', () => {
    if (!desfazer) return;
    c = Carteira.carregar(desfazer);
    desfazer = null;
    preencherGeral();
    desenharClasses();
    atualizar();
    avisar('Registro desfeito.');
  });
}

let esperaAviso = null;
function avisar(texto, aoDesfazer) {
  const n = $('iv-recado');
  por(n, h('span', null, texto), aoDesfazer ? h('button', { type: 'button', class: 'bt-leve', onclick: aoDesfazer }, 'Desfazer') : null);
  n.hidden = false;
  clearTimeout(esperaAviso);
  esperaAviso = setTimeout(() => { n.hidden = true; desfazer = null; }, 8000);
}

async function copiar() {
  const t = c.texto();
  try {
    await navigator.clipboard.writeText(t);
    avisar('Divisão copiada.');
  } catch (e) {
    window.prompt('Copie a divisão:', t);
  }
}

/* ---------- Início ---------- */
function preencherGeral() {
  $('iv-salario').value = c.salario_campo();
  preencherPct();
  preencherModo();
}

async function iniciar() {
  try {
    await init();
  } catch (e) {
    raiz.replaceChildren(h('div', { class: 'iv-erro-geral' }, 'Não foi possível carregar o motor de cálculo (WebAssembly). Abra o site por um servidor local, não direto pelo arquivo. ', (e && e.message) || String(e)));
    return;
  }
  let salvo = null;
  try { salvo = localStorage.getItem(CHAVE); } catch (e) { /* sem armazenamento */ }
  try { c = salvo ? Carteira.carregar(salvo) : Carteira.exemplo(); } catch (e) { c = Carteira.exemplo(); }
  // Ainda não decidido: o salário vem direto da renda do Calendário (sem precisar digitar de novo).
  if (!c.confirmado() && rendaCalendario() > 0) c.definir_salario_centavos(rendaCalendario());

  const modo = (m) => { c.definir_modo(m); preencherModo(); desenharClasses(); atualizar(); };
  const modelo = (m, nome) => {
    if (c.total_classes() && !confirm(`Trocar as classes atuais pelo modelo ${nome}? O que você já tem em classes de mesmo nome é mantido.`)) return;
    c.aplicar_modelo(m); desenharClasses(); atualizar();
  };

  const faixa = h('input', { type: 'range', id: 'iv-pct-faixa', min: '0', max: '100', step: '1', 'aria-label': 'Porcentagem do salário para investir',
    oninput: (e) => { c.definir_pct_inteiro(Number(e.target.value)); $('iv-pct').value = c.pct_campo(); atualizar(); } });

  raiz.replaceChildren(
    h('div', { class: 'iv-colunas' },
      h('section', { class: 'iv-painel', 'aria-label': 'Entrada' },
        h('div', { class: 'iv-confirmar', id: 'iv-confirmar', role: 'status', hidden: true }),
        h('div', { class: 'iv-campo' },
          h('label', { class: 'iv-rotulo', for: 'iv-salario' }, 'Salário líquido do mês'),
          entrada({ id: 'iv-salario', rotulo: 'Salário líquido do mês', prefixo: 'R$', valor: '', classe: 'iv-grande', placeholder: '0,00',
            definir: (t) => c.definir_salario(t), campo: () => c.salario_campo() }),
          h('div', { id: 'iv-cal', class: 'iv-cal' })),
        h('div', { class: 'iv-campo' },
          h('label', { class: 'iv-rotulo', for: 'iv-pct' }, 'Quanto do salário vai para investimentos'),
          h('div', { class: 'iv-pct' },
            faixa,
            entrada({ id: 'iv-pct', rotulo: 'Porcentagem do salário', sufixo: '%', valor: '', classe: 'iv-pct-campo',
              definir: (t) => { c.definir_pct(t); $('iv-pct-faixa').value = c.pct_inteiro(); }, campo: () => c.pct_campo() })),
          h('p', { class: 'iv-aporte-linha', id: 'iv-aporte-linha', 'aria-live': 'polite' })),
        h('div', { class: 'iv-campo' },
          h('span', { class: 'iv-rotulo', id: 'iv-modo-rot' }, 'Como dividir'),
          h('div', { class: 'iv-seg', role: 'group', 'aria-labelledby': 'iv-modo-rot' },
            h('button', { type: 'button', id: 'iv-m-pesos', onclick: () => modo('pesos') }, 'Pelos pesos'),
            h('button', { type: 'button', id: 'iv-m-rebalancear', onclick: () => modo('rebalancear') }, 'Rebalancear a carteira')),
          h('p', { class: 'iv-ajuda', id: 'iv-modo-ajuda' })),
        h('div', { class: 'iv-campo' },
          h('span', { class: 'iv-rotulo' }, 'Classes de investimento'),
          h('div', { class: 'iv-modelos' },
            h('span', null, 'Começar por um modelo:'),
            h('button', { type: 'button', class: 'bt-leve', onclick: () => modelo('conservador', 'Conservador') }, 'Conservador'),
            h('button', { type: 'button', class: 'bt-leve', onclick: () => modelo('moderado', 'Moderado') }, 'Moderado'),
            h('button', { type: 'button', class: 'bt-leve', onclick: () => modelo('arrojado', 'Arrojado') }, 'Arrojado')),
          h('div', { id: 'iv-classes', class: 'iv-classes' }),
          h('div', { class: 'iv-soma', id: 'iv-soma' }),
          h('p', { class: 'iv-aviso', id: 'iv-aviso', hidden: true })),
        h('div', { class: 'iv-acoes' },
          h('button', { type: 'button', class: 'btn', id: 'iv-adicionar', onclick: () => {
            const id = c.adicionar(); if (!id) return; desenharClasses(`iv-nome-${id}`); atualizar();
          } }, '+ Adicionar classe'),
          h('button', { type: 'button', class: 'bt-leve', onclick: () => {
            if (!confirm('Trocar os valores atuais pelo exemplo?')) return;
            c.restaurar_exemplo(); preencherGeral(); desenharClasses(); atualizar();
          } }, 'Restaurar exemplo'))),
      h('section', { class: 'iv-painel iv-resultado', 'aria-label': 'Divisão' },
        h('h2', null, 'Divisão do mês'),
        h('div', { id: 'iv-saida', 'aria-live': 'polite' }),
        h('div', { class: 'iv-acoes', id: 'iv-acoes-resultado' },
          h('button', { type: 'button', class: 'btn', onclick: registrar, title: 'Soma a divisão ao “Já tenho” de cada classe' }, 'Já investi: somar à carteira'),
          h('button', { type: 'button', class: 'bt-leve', onclick: copiar }, 'Copiar divisão')),
        h('p', { class: 'iv-recado', id: 'iv-recado', role: 'status', hidden: true }),
        h('ul', { class: 'iv-regras' },
          h('li', null, 'Pelos pesos: cada classe recebe a fatia do aporte igual ao seu peso. Se os pesos não somam 100%, vale a proporção entre eles.'),
          h('li', null, 'Rebalancear: calcula quanto cada classe deveria ter depois do aporte (carteira inteira × peso) e manda o dinheiro só para as que estão abaixo disso, na proporção do que falta. Nada é vendido.'),
          h('li', null, 'Os valores fecham no centavo: o que sobra do arredondamento vai para quem teve a maior fração.'),
          h('li', null, 'Os modelos Conservador, Moderado e Arrojado são só pontos de partida, não uma recomendação. Ajuste os pesos ao seu objetivo, prazo e reserva.')))));

  preencherGeral();
  desenharClasses();
  atualizar();
  desenharConfirmar();
  // Mexer em qualquer campo ou botão da divisão conta como decidir (copiar, não).
  const entradaPainel = raiz.querySelector('.iv-painel');
  entradaPainel.addEventListener('input', confirmar);
  entradaPainel.addEventListener('click', (e) => { if (e.target.closest('button') && !e.target.closest('#iv-confirmar')) confirmar(); });

  // o Calendário (em outra aba ou no Painel) pode mudar a renda
  window.addEventListener('storage', (e) => { if (e.key === CHAVE_CALENDARIO) desenharCalendario(); });
}

iniciar();
