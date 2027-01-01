/* Polypus — tema claro/escuro, menu do celular e montagem das listas a partir de js/dados.js */
(function () {
  'use strict';
  var raiz = document.documentElement;
  var dados = window.POLYPUS || { ferramentas: [], projetos: [] };
  dados.servicos = dados.servicos || [];

  /* ---------- Tema ---------- */
  function escuroAgora() {
    var t = raiz.getAttribute('data-theme');
    if (t === 'dark') return true;
    if (t === 'light') return false;
    try { return window.matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) { return false; }
  }
  /* Cor da barra do navegador / do app instalado acompanha o tema escolhido */
  function corDaBarra(escuro) {
    document.querySelectorAll('meta[name="theme-color"]').forEach(function (m) {
      m.removeAttribute('media');
      m.setAttribute('content', escuro ? '#140708' : '#F7F0EC');
    });
  }
  function rotularTema() {
    var escuro = escuroAgora();
    corDaBarra(escuro);
    document.querySelectorAll('[data-tema]').forEach(function (b) {
      b.setAttribute('aria-label', escuro ? 'Mudar para o tema claro' : 'Mudar para o tema escuro');
    });
  }
  document.querySelectorAll('[data-tema]').forEach(function (b) {
    b.addEventListener('click', function () {
      var novo = !escuroAgora();
      raiz.setAttribute('data-theme', novo ? 'dark' : 'light');
      try { window.localStorage.setItem('pp-tema', novo ? 'escuro' : 'claro'); } catch (e) {}
      rotularTema();
    });
  });
  try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', rotularTema); } catch (e) {}
  /* Tema trocado em outra aba ou na página que embute esta (Painel Polypus) */
  window.addEventListener('storage', function (e) {
    if (e.key !== 'pp-tema') return;
    if (e.newValue === 'escuro' || e.newValue === 'claro') raiz.setAttribute('data-theme', e.newValue === 'escuro' ? 'dark' : 'light');
    else raiz.removeAttribute('data-theme');
    rotularTema();
  });
  rotularTema();

  /* ---------- App (PWA): funciona offline e pode ser instalado ---------- */
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !raiz.classList.contains('embutido')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }
  if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) raiz.classList.add('app');

  /* ---------- Introdução da página: no celular mostra 3 linhas e um "Ler mais" ---------- */
  (function () {
    var p = document.querySelector('main.interna .cabeca-pagina > p:last-child');
    if (!p || !window.matchMedia || !window.matchMedia('(max-width: 760px)').matches) return;
    p.classList.add('intro', 'intro-curta');
    if (p.scrollHeight <= p.clientHeight + 2) { p.classList.remove('intro-curta'); return; }
    if (!p.id) p.id = 'intro-pagina';
    var bt = document.createElement('button');
    bt.type = 'button'; bt.className = 'bt-ler-mais'; bt.textContent = 'Ler mais';
    bt.setAttribute('aria-expanded', 'false'); bt.setAttribute('aria-controls', p.id);
    bt.addEventListener('click', function () {
      var abrir = p.classList.contains('intro-curta');
      p.classList.toggle('intro-curta', !abrir);
      bt.textContent = abrir ? 'Ler menos' : 'Ler mais';
      bt.setAttribute('aria-expanded', String(abrir));
    });
    p.after(bt);
  })();

  /* ---------- Menu do celular ---------- */
  var botaoMenu = document.querySelector('[data-menu]');
  var painel = document.getElementById('pp-painel');
  if (botaoMenu && painel) {
    botaoMenu.addEventListener('click', function () {
      var abrir = painel.hidden;
      painel.hidden = !abrir;
      botaoMenu.setAttribute('aria-expanded', abrir ? 'true' : 'false');
      botaoMenu.querySelector('.ic-abrir').hidden = abrir;
      botaoMenu.querySelector('.ic-fechar').hidden = !abrir;
    });
  }

  /* ---------- Ajudantes ---------- */
  function el(tag, cls, texto) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (texto != null) n.textContent = texto;
    return n;
  }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }
  function casa(item, campos, palavras) {
    var t = norm(campos.map(function (c) { return item[c]; }).join(' '));
    return palavras.every(function (w) { return t.indexOf(w) >= 0; });
  }
  function externo(link) { return /^https?:\/\//.test(link || ''); }

  var SELO_SITUACAO = { 'Em andamento': 'selo-cheio', 'Planejado': 'selo-contorno', 'Concluído': 'selo-tracejado', 'Rascunho': 'selo-rascunho' };

  function cartaoFerramenta(f) {
    var a = el('article', 'cartao');
    var meta = el('div', 'cartao-meta');
    meta.appendChild(el('span', 'selo selo-cheio', 'Do Polypus'));
    if (f.situacao === 'Rascunho') meta.appendChild(el('span', 'selo selo-rascunho', 'Rascunho'));
    meta.appendChild(el('span', 'braco', f.braco));
    a.appendChild(meta);
    a.appendChild(el('h3', null, f.nome));
    a.appendChild(el('p', null, f.descricao));
    var pe = el('div', 'rodape-cartao');
    if (f.link) {
      var b = el('a', 'btn', 'Abrir ferramenta');
      b.href = f.link;
      if (externo(f.link)) { b.target = '_blank'; b.rel = 'noopener noreferrer'; }
      pe.appendChild(b);
    } else {
      pe.appendChild(el('span', 'em-breve', 'Em breve'));
    }
    a.appendChild(pe);
    return a;
  }

  function cartaoServico(s) {
    var a = el('article', 'cartao cartao-servico');
    var meta = el('div', 'cartao-meta');
    meta.appendChild(el('span', 'selo selo-cheio', 'Serviço'));
    if (s.braco) meta.appendChild(el('span', 'braco', s.braco));
    a.appendChild(meta);
    a.appendChild(el('h3', null, s.nome));
    a.appendChild(el('p', null, s.descricao));
    if (s.inclui && s.inclui.length) {
      var ul = el('ul', 'servico-inclui');
      ul.setAttribute('aria-label', 'Reúne');
      s.inclui.forEach(function (n) { ul.appendChild(el('li', null, n)); });
      a.appendChild(ul);
    }
    var pe = el('div', 'rodape-cartao');
    if (s.link) {
      var b = el('a', 'btn', 'Abrir serviço');
      b.href = s.link;
      if (externo(s.link)) { b.target = '_blank'; b.rel = 'noopener noreferrer'; }
      pe.appendChild(b);
    } else {
      pe.appendChild(el('span', 'em-breve', 'Em breve'));
    }
    a.appendChild(pe);
    return a;
  }

  function linhaRecomendada(f) {
    var a = el('article', 'linha');
    var c1 = el('div', 'col-selo');
    c1.appendChild(el('span', 'selo selo-contorno', 'Recomendada'));
    c1.appendChild(el('span', 'lado', f.braco));
    a.appendChild(c1);
    var c2 = el('div', 'col-texto');
    c2.appendChild(el('h3', null, f.nome));
    c2.appendChild(el('p', null, f.descricao));
    if (f.quem) c2.appendChild(el('span', 'lado', 'Mantida por ' + f.quem));
    a.appendChild(c2);
    if (f.link) {
      var b = el('a', 'btn-sair', 'Acessar ↗');
      b.href = f.link; b.target = '_blank'; b.rel = 'noopener noreferrer';
      b.setAttribute('aria-label', 'Acessar ' + f.nome + ' (abre em nova aba)');
      a.appendChild(b);
    }
    return a;
  }

  /* Visualizador 3D: o <model-viewer> (Google) só é carregado se algum projeto tiver modelo. */
  var MODEL_VIEWER = 'https://cdn.jsdelivr.net/npm/@google/model-viewer@3.5.0/dist/model-viewer.min.js';
  var viewerPedido = false;
  function carregarViewer() {
    if (viewerPedido) return;
    viewerPedido = true;
    var s = document.createElement('script');
    s.type = 'module';
    s.src = MODEL_VIEWER;
    document.head.appendChild(s);
  }

  var ICONE_CUBO = '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M32 6 56 19v26L32 58 8 45V19z"/><path d="M8 19l24 13 24-13M32 32v26"/></svg>';

  function vitrine(p) {
    var v = el('div', 'projeto-3d');
    if (p.modelo) {
      carregarViewer();
      var m = document.createElement('model-viewer');
      m.setAttribute('src', p.modelo);
      if (p.imagem) m.setAttribute('poster', p.imagem);
      m.setAttribute('alt', 'Modelo 3D: ' + p.nome);
      m.setAttribute('camera-controls', '');
      m.setAttribute('auto-rotate', '');
      m.setAttribute('auto-rotate-delay', '0');
      m.setAttribute('rotation-per-second', '20deg');
      m.setAttribute('disable-zoom', '');
      m.setAttribute('interaction-prompt', 'none');
      m.setAttribute('shadow-intensity', '1');
      m.setAttribute('touch-action', 'pan-y');
      v.appendChild(m);
      v.appendChild(el('span', 'projeto-3d-dica', 'Arraste para girar'));
    } else if (p.imagem) {
      var img = el('img');
      img.src = p.imagem; img.alt = p.nome; img.loading = 'lazy';
      v.appendChild(img);
    } else {
      v.classList.add('sem-modelo');
      var ph = el('div', 'projeto-3d-vazio');
      ph.innerHTML = ICONE_CUBO;
      ph.appendChild(el('span', null, 'Modelo 3D em breve'));
      v.appendChild(ph);
    }
    return v;
  }

  /* Endereço da página de um projeto: link próprio, se houver; senão projeto.html?id=... */
  function paginaProjeto(p) {
    if (p.link) return p.link;
    return p.id ? 'projeto.html?id=' + encodeURIComponent(p.id) : '';
  }
  function infoProjeto(p) {
    var info = [];
    if (p.inicio) info.push((p.situacao === 'Planejado' ? 'Previsto para ' : 'Desde ') + p.inicio);
    if (p.atualizado) info.push('Atualizado em ' + p.atualizado);
    return info;
  }

  function cartaoProjeto(p) {
    var a = el('article', 'projeto');
    a.appendChild(vitrine(p));
    var corpo = el('div', 'projeto-corpo');
    var meta = el('div', 'cartao-meta');
    meta.appendChild(el('span', 'selo ' + (SELO_SITUACAO[p.situacao] || 'selo-contorno'), p.situacao));
    if (p.braco) meta.appendChild(el('span', 'braco', p.braco));
    corpo.appendChild(meta);
    var destino = paginaProjeto(p);
    var titulo = el('h3');
    if (destino) {
      var ln = el('a', 'projeto-titulo', p.nome);
      ln.href = destino;
      if (externo(destino)) { ln.target = '_blank'; ln.rel = 'noopener noreferrer'; }
      titulo.appendChild(ln);
    } else {
      titulo.textContent = p.nome;
    }
    corpo.appendChild(titulo);
    if (p.descricao) corpo.appendChild(el('p', null, p.descricao));
    var info = infoProjeto(p);
    var pe = el('div', 'rodape-cartao');
    if (info.length) pe.appendChild(el('span', 'lado', info.join(' · ')));
    if (destino) {
      var b = el('a', 'btn-sair', 'Ver projeto');
      b.href = destino;
      b.setAttribute('aria-label', 'Ver projeto ' + p.nome);
      if (externo(destino)) { b.target = '_blank'; b.rel = 'noopener noreferrer'; }
      pe.appendChild(b);
    }
    corpo.appendChild(pe);
    a.appendChild(corpo);
    return a;
  }

  function encher(alvo, itens, fazer) {
    alvo.replaceChildren();
    itens.forEach(function (i) { alvo.appendChild(fazer(i)); });
  }

  function chips(alvo, opcoes, ativa, escolher) {
    alvo.replaceChildren();
    opcoes.forEach(function (o) {
      var b = el('button', 'chip', o.nome + ' · ' + o.n);
      b.type = 'button';
      b.setAttribute('aria-pressed', o.nome === ativa ? 'true' : 'false');
      b.addEventListener('click', function () { escolher(o.nome); });
      alvo.appendChild(b);
    });
  }

  var nossas = dados.ferramentas.filter(function (f) { return f.tipo === 'Nossa'; });
  var recomendadas = dados.ferramentas.filter(function (f) { return f.tipo !== 'Nossa'; });

  /* ---------- Início ---------- */
  var homeF = document.getElementById('home-ferramentas');
  if (homeF) {
    var dest = nossas.filter(function (f) { return f.destaque; }).slice(0, 3);
    encher(homeF, dest.length ? dest : nossas.slice(0, 3), cartaoFerramenta);
  }
  var homeS = document.getElementById('home-servicos');
  if (homeS) {
    var destS = dados.servicos.filter(function (s) { return s.destaque; }).slice(0, 2);
    encher(homeS, destS.length ? destS : dados.servicos.slice(0, 2), cartaoServico);
  }
  var listaServ = document.getElementById('lista-servicos');
  if (listaServ) {
    encher(listaServ, dados.servicos, cartaoServico);
    var contaS = document.getElementById('conta-servicos');
    if (contaS) contaS.textContent = dados.servicos.length + (dados.servicos.length === 1 ? ' serviço' : ' serviços');
  }
  var homeP = document.getElementById('home-projetos');
  if (homeP) {
    var destP = dados.projetos.filter(function (p) { return p.destaque; }).slice(0, 4);
    encher(homeP, destP.length ? destP : dados.projetos.slice(0, 4), cartaoProjeto);
  }
  document.querySelectorAll('[data-conta]').forEach(function (n) {
    var k = n.getAttribute('data-conta');
    var v = k === 'servicos' ? dados.servicos.length : k === 'nossas' ? nossas.length
      : k === 'ativos' ? dados.projetos.filter(function (p) { return p.situacao !== 'Concluído'; }).length
      : k === 'projetos' ? dados.projetos.length : '';
    n.textContent = String(v);
  });

  /* ---------- Ferramentas ---------- */
  var listaNossas = document.getElementById('lista-nossas');
  if (listaNossas) {
    var estF = { q: '', tipo: 'Todas' };
    var campoF = document.getElementById('busca-ferramentas');
    var desenharF = function () {
      var palavras = norm(estF.q).split(/\s+/).filter(Boolean);
      var campos = ['nome', 'braco', 'descricao', 'quem'];
      var n = nossas.filter(function (f) { return casa(f, campos, palavras); });
      var r = recomendadas.filter(function (f) { return casa(f, campos, palavras); });
      var alvoChips = document.getElementById('chips-ferramentas');
      alvoChips.hidden = recomendadas.length === 0; /* sem recomendadas, só há um grupo */
      chips(alvoChips,
        [{ nome: 'Todas', n: n.length + r.length }, { nome: 'Do Polypus', n: n.length }, { nome: 'Recomendadas', n: r.length }],
        estF.tipo, function (t) { estF.tipo = t; desenharF(); });
      var verN = estF.tipo !== 'Recomendadas' && n.length > 0;
      var verR = estF.tipo !== 'Do Polypus' && r.length > 0;
      document.getElementById('sec-nossas').hidden = !verN;
      document.getElementById('sec-recomendadas').hidden = !verR;
      encher(listaNossas, n, cartaoFerramenta);
      encher(document.getElementById('lista-recomendadas'), r, linhaRecomendada);
      var total = (estF.tipo !== 'Recomendadas' ? n.length : 0) + (estF.tipo !== 'Do Polypus' ? r.length : 0);
      document.getElementById('vazio-ferramentas').hidden = total > 0;
      document.getElementById('conta-ferramentas').textContent = total + (total === 1 ? ' ferramenta' : ' ferramentas');
    };
    campoF.addEventListener('input', function (e) { estF.q = e.target.value; desenharF(); });
    estF.q = campoF.value || '';
    desenharF();
  }

  /* ---------- Projetos ---------- */
  var listaProj = document.getElementById('lista-projetos');
  if (listaProj) {
    var estP = { q: '', sit: 'Todos' };
    var MAPA = { 'Em andamento': 'Em andamento', 'Planejados': 'Planejado', 'Concluídos': 'Concluído', 'Rascunhos': 'Rascunho' };
    var campoP = document.getElementById('busca-projetos');
    var desenharP = function () {
      var palavras = norm(estP.q).split(/\s+/).filter(Boolean);
      var base = dados.projetos.filter(function (p) { return casa(p, ['nome', 'braco', 'descricao', 'situacao'], palavras); });
      var conta = function (s) { return base.filter(function (p) { return p.situacao === s; }).length; };
      chips(document.getElementById('chips-projetos'),
        [{ nome: 'Todos', n: base.length }, { nome: 'Em andamento', n: conta('Em andamento') },
         { nome: 'Planejados', n: conta('Planejado') }, { nome: 'Concluídos', n: conta('Concluído') },
         { nome: 'Rascunhos', n: conta('Rascunho') }],
        estP.sit, function (s) { estP.sit = s; desenharP(); });
      var lista = estP.sit === 'Todos' ? base : base.filter(function (p) { return p.situacao === MAPA[estP.sit]; });
      encher(listaProj, lista, cartaoProjeto);
      document.getElementById('vazio-projetos').hidden = lista.length > 0;
      document.getElementById('conta-projetos').textContent = lista.length + (lista.length === 1 ? ' projeto' : ' projetos');
    };
    campoP.addEventListener('input', function (e) { estP.q = e.target.value; desenharP(); });
    estP.q = campoP.value || '';
    desenharP();
  }

  /* ---------- Página de um projeto (projeto.html?id=...) ---------- */
  var paginaP = document.getElementById('pagina-projeto');
  if (paginaP) {
    var idP = '';
    try { idP = new URLSearchParams(window.location.search).get('id') || ''; } catch (e) {}
    var proj = dados.projetos.filter(function (p) { return p.id && p.id === idP; })[0];

    if (!proj) {
      document.getElementById('projeto-nao-encontrado').hidden = false;
      document.getElementById('nome-projeto').textContent = 'Projeto não encontrado';
      document.getElementById('descricao-projeto').hidden = true;
    } else {
      document.title = proj.nome + ' | Polypus';
      document.getElementById('trilha-projeto').textContent = proj.nome;
      document.getElementById('nome-projeto').textContent = proj.nome;
      document.getElementById('descricao-projeto').textContent = proj.descricao || '';

      var ficha = document.getElementById('ficha-projeto');
      ficha.appendChild(vitrine(proj));
      var fc = el('div', 'projeto-corpo');
      var fm = el('div', 'cartao-meta');
      fm.appendChild(el('span', 'selo ' + (SELO_SITUACAO[proj.situacao] || 'selo-contorno'), proj.situacao));
      if (proj.braco) fm.appendChild(el('span', 'braco', proj.braco));
      fc.appendChild(fm);
      infoProjeto(proj).forEach(function (t) { fc.appendChild(el('span', 'lado', t)); });
      if (proj.link) {
        var ext = el('a', 'btn-sair', 'Página externa ↗');
        ext.href = proj.link;
        if (externo(proj.link)) { ext.target = '_blank'; ext.rel = 'noopener noreferrer'; }
        fc.appendChild(ext);
      }
      ficha.appendChild(fc);
      paginaP.hidden = false;

      /* Anotações: salvas no localStorage com a chave pp-notas-<id> */
      var PREFIXO = 'pp-notas-';
      var chave = PREFIXO + proj.id;
      var campoN = document.getElementById('campo-anotacoes');
      var estado = document.getElementById('estado-anotacoes');
      var guardaOk = true;
      function ler(k) { try { return window.localStorage.getItem(k); } catch (e) { guardaOk = false; return null; } }
      function hora(d) { return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }
      function quando(iso) {
        var d = new Date(iso);
        if (isNaN(d)) return '';
        var hoje = new Date().toDateString() === d.toDateString();
        return hoje ? 'hoje às ' + hora(d) : d.toLocaleDateString('pt-BR') + ' às ' + hora(d);
      }
      function lerNota(k) {
        var bruto = ler(k);
        if (!bruto) return null;
        try { var o = JSON.parse(bruto); if (o && typeof o.texto === 'string') return o; } catch (e) {}
        return { texto: bruto, salvo: '' };
      }

      var atual = lerNota(chave);
      campoN.value = atual ? atual.texto : '';
      estado.textContent = !guardaOk ? 'Este navegador não permite salvar: copie o texto antes de sair.'
        : atual && atual.salvo ? 'Salvo ' + quando(atual.salvo) : '';

      var espera = null;
      function salvar() {
        espera = null;
        var agora = new Date().toISOString();
        try {
          if (campoN.value.trim() === '') window.localStorage.removeItem(chave);
          else window.localStorage.setItem(chave, JSON.stringify({ texto: campoN.value, salvo: agora }));
          estado.textContent = 'Salvo ' + quando(agora);
        } catch (e) {
          estado.textContent = 'Não foi possível salvar neste navegador. Copie o texto antes de sair.';
        }
      }
      campoN.addEventListener('input', function () {
        estado.textContent = 'Salvando…';
        if (espera) clearTimeout(espera);
        espera = setTimeout(salvar, 500);
      });
      window.addEventListener('pagehide', function () { if (espera) { clearTimeout(espera); salvar(); } });
      window.addEventListener('storage', function (e) { /* outra aba editou o mesmo projeto */
        if (e.key === chave && document.activeElement !== campoN) {
          var n = lerNota(chave);
          campoN.value = n ? n.texto : '';
        }
      });

      /* Cópia de segurança: todas as anotações num .json */
      document.getElementById('exportar-anotacoes').addEventListener('click', function () {
        if (espera) { clearTimeout(espera); salvar(); }
        var tudo = { polypus: 'anotacoes', versao: 1, exportado: new Date().toISOString(), projetos: {} };
        dados.projetos.forEach(function (p) {
          if (!p.id) return;
          var n = lerNota(PREFIXO + p.id);
          if (n) tudo.projetos[p.id] = { nome: p.nome, texto: n.texto, salvo: n.salvo };
        });
        var blob = new Blob([JSON.stringify(tudo, null, 2)], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var d = new Date();
        var a = el('a');
        a.href = url;
        a.download = 'polypus-anotacoes-' + d.toISOString().slice(0, 10) + '.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        estado.textContent = 'Cópia baixada (' + Object.keys(tudo.projetos).length + ' projeto(s))';
      });

      document.getElementById('restaurar-anotacoes').addEventListener('click', function () {
        document.getElementById('importar-anotacoes').click();
      });
      document.getElementById('importar-anotacoes').addEventListener('change', function (ev) {
        var arq = ev.target.files && ev.target.files[0];
        ev.target.value = '';
        if (!arq) return;
        var leitor = new FileReader();
        leitor.onload = function () {
          try {
            var o = JSON.parse(leitor.result);
            if (!o || o.polypus !== 'anotacoes' || typeof o.projetos !== 'object') throw new Error('formato');
            var n = 0;
            Object.keys(o.projetos).forEach(function (id) {
              var item = o.projetos[id];
              if (!item || typeof item.texto !== 'string') return;
              window.localStorage.setItem(PREFIXO + id, JSON.stringify({ texto: item.texto, salvo: item.salvo || new Date().toISOString() }));
              n++;
            });
            var agoraN = lerNota(chave);
            campoN.value = agoraN ? agoraN.texto : '';
            estado.textContent = 'Cópia restaurada: ' + n + ' projeto(s)';
          } catch (e) {
            estado.textContent = 'Arquivo inválido: escolha um .json baixado por “Baixar cópia de segurança”.';
          }
        };
        leitor.readAsText(arq);
      });
    }
  }
})();
