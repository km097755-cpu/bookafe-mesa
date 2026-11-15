// Pedido na mesa (cardápio de DENTRO do Bookafé).
// O atendente escolhe a mesa, marca os itens e envia; o pedido vai para a lista "Pedidos".
// Tudo fica guardado neste PC (localStorage do programa). Não usa internet.
(function () {
  'use strict';

  // ?teste: roda o autoteste com chaves separadas, sem tocar nos pedidos de verdade
  // só roda no programa de PC ou em servidor local: no endereço publicado o ?teste não faz nada
  var TESTE = /[?&]teste\b/.test(location.search) &&
    (location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].indexOf(location.hostname) !== -1);
  var SUFIXO = TESTE ? '-teste' : '';
  var CH_PEDIDOS = 'bookafe-mesa-pedidos-v1' + SUFIXO;
  var CH_RASCUNHO = 'bookafe-mesa-rascunho-v1' + SUFIXO;
  var MENU = window.CARDAPIO || [];
  var MESAS = 12;
  var QTD_MAX = 99;
  var $ = function (id) { return document.getElementById(id); };

  var pedidos = [];              // enviados: abertos e entregues
  var rascunho = novoRascunho(); // pedido que está sendo anotado
  var falhouGravar = false;

  function novoRascunho() { return { mesa: '', itens: [], obs: '' }; }

  // ---------- utilidades ----------
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dinheiro(c) { return 'R$ ' + (c / 100).toFixed(2).replace('.', ','); }
  function semAcento(s) { return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function rotuloMesa(m) { return m === 'Balcão' ? 'Balcão' : 'Mesa ' + m; }
  function nomeLinha(l) { return l.tam ? l.nome + ' (' + l.tam + ')' : l.nome; }
  function totalDe(itens) { return itens.reduce(function (s, l) { return s + l.centavos * l.qtd; }, 0); }
  function hhmm(iso) { var d = new Date(iso); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function haQuanto(iso) {
    var min = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
    if (min < 1) return 'agora';
    if (min < 60) return 'há ' + min + ' min';
    return 'há ' + Math.floor(min / 60) + ' h' + (min % 60 ? ' ' + (min % 60) + ' min' : '');
  }
  function el(tag, props, filhos) {
    var e = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      if (k === 'text') e.textContent = props[k];
      else if (k === 'cls') e.className = props[k];
      else if (k === 'on') Object.keys(props.on).forEach(function (ev) { e.addEventListener(ev, props.on[ev]); });
      else e.setAttribute(k, props[k]);
    });
    (filhos || []).forEach(function (f) { if (f) e.appendChild(f); });
    return e;
  }

  var tempoAviso = null;
  function avisar(texto, erro) {
    var a = $('aviso');
    a.textContent = texto;
    a.className = 'mostra' + (erro ? ' erro' : '');
    clearTimeout(tempoAviso);
    tempoAviso = setTimeout(function () { a.className = ''; }, erro ? 5000 : 3000);
  }

  // ---------- guardar e ler ----------
  // Nenhum pedido some calado: se não der para gravar, aparece um aviso vermelho fixo.
  function guardar(chave, valor) {
    try { localStorage.setItem(chave, JSON.stringify(valor)); return true; }
    catch (e) {
      if (!falhouGravar) {
        falhouGravar = true;
        var b = el('div', { id: 'falha-gravar', role: 'alert', text: 'Atenção: este PC NÃO está guardando os pedidos. Não feche o programa: anote os pedidos em aberto antes de fechar.' });
        document.body.insertBefore(b, document.body.firstChild);
      }
      return false;
    }
  }
  function ler(chave) {
    var texto = null;
    try { texto = localStorage.getItem(chave); } catch (e) { return null; }
    if (!texto) return null;
    try { return JSON.parse(texto); }
    catch (e) {
      // dado danificado: guarda uma cópia do texto antes de qualquer gravação nova passar por cima
      try { localStorage.setItem(chave + '-danificado', texto); } catch (e2) { /* a cópia é só uma ajuda */ }
      avisar('Os pedidos guardados estavam danificados e não puderam ser lidos.', true);
      return null;
    }
  }
  function linhaValida(l) {
    return l && typeof l.nome === 'string' && typeof l.tam === 'string' &&
      Number.isInteger(l.centavos) && l.centavos > 0 && Number.isInteger(l.qtd) && l.qtd > 0;
  }
  function pedidoValido(p) {
    return p && typeof p.id === 'string' && typeof p.mesa === 'string' && p.mesa &&
      Array.isArray(p.itens) && p.itens.length && p.itens.every(linhaValida) &&
      (p.status === 'aberto' || p.status === 'entregue') && !isNaN(new Date(p.hora).getTime());
  }
  function carregar() {
    var p = ler(CH_PEDIDOS);
    pedidos = Array.isArray(p) ? p.filter(pedidoValido) : [];
    var r = ler(CH_RASCUNHO);
    rascunho = r && Array.isArray(r.itens)
      ? { mesa: String(r.mesa || ''), itens: r.itens.filter(linhaValida), obs: String(r.obs || '').slice(0, 200) }
      : novoRascunho();
  }
  function guardarRascunho() { guardar(CH_RASCUNHO, rascunho); }
  function guardarPedidos() { guardar(CH_PEDIDOS, pedidos); }

  // ---------- pedido em andamento ----------
  function adicionar(nome, tam, centavos) {
    var l = rascunho.itens.find(function (x) { return x.nome === nome && x.tam === tam; });
    if (l) { if (l.qtd < QTD_MAX) l.qtd += 1; }
    else rascunho.itens.push({ nome: nome, tam: tam, centavos: centavos, qtd: 1 });
    guardarRascunho(); desenharPedido();
  }
  function mudarQtd(i, d) {
    var l = rascunho.itens[i];
    if (!l) return;
    l.qtd = Math.min(QTD_MAX, l.qtd + d);
    if (l.qtd < 1) rascunho.itens.splice(i, 1);
    guardarRascunho(); desenharPedido();
  }
  function tirar(i) { rascunho.itens.splice(i, 1); guardarRascunho(); desenharPedido(); }
  function escolherMesa(m) { rascunho.mesa = m; guardarRascunho(); desenharMesas(); }
  function limparRascunho() { rascunho = novoRascunho(); guardarRascunho(); desenharMesas(); desenharPedido(); }

  function enviar() {
    if (!rascunho.itens.length) { avisar('Marque pelo menos um item.', true); return null; }
    if (!rascunho.mesa) { avisar('Escolha a mesa antes de enviar.', true); return null; }
    var p = {
      id: Date.now() + '-' + Math.random().toString(36).slice(2, 8),
      mesa: rascunho.mesa,
      hora: new Date().toISOString(),
      itens: rascunho.itens.map(function (l) { return { nome: l.nome, tam: l.tam, centavos: l.centavos, qtd: l.qtd }; }),
      obs: rascunho.obs.trim(),
      total: totalDe(rascunho.itens),
      status: 'aberto',
      entregueEm: ''
    };
    pedidos.push(p);
    guardarPedidos();
    rascunho = novoRascunho();
    guardarRascunho();
    desenharTudo();
    avisar('Pedido enviado: ' + rotuloMesa(p.mesa) + ', ' + dinheiro(p.total) + '.');
    return p;
  }

  // ---------- lista de pedidos ----------
  function achar(id) { return pedidos.find(function (p) { return p.id === id; }); }
  function entregar(id) {
    var p = achar(id); if (!p) return;
    p.status = 'entregue'; p.entregueEm = new Date().toISOString();
    guardarPedidos(); desenharPedidos();
  }
  function voltarParaAbertos(id) {
    var p = achar(id); if (!p) return;
    p.status = 'aberto'; p.entregueEm = '';
    guardarPedidos(); desenharPedidos();
  }
  function limparEntregues() {
    pedidos = pedidos.filter(function (p) { return p.status !== 'entregue'; });
    guardarPedidos(); desenharPedidos();
  }

  // ---------- desenhar ----------
  function desenharCardapio() {
    var caixa = $('lista-cardapio');
    caixa.textContent = '';
    MENU.forEach(function (g) {
      var sec = el('section', { cls: 'grupo' }, [el('h2', { text: g.grupo })]);
      g.itens.forEach(function (it) {
        var botoes = el('div', { cls: 'botoes' });
        it.precos.forEach(function (pr) {
          var b = el('button', {
            type: 'button', cls: 'preco', 'data-nome': it.nome, 'data-tam': pr.tam,
            'aria-label': 'Adicionar ' + it.nome + (pr.tam ? ' tamanho ' + pr.tam : '') + ', ' + dinheiro(pr.centavos),
            on: { click: function () { adicionar(it.nome, pr.tam, pr.centavos); } }
          }, [pr.tam ? el('b', { text: pr.tam }) : null, document.createTextNode(dinheiro(pr.centavos))]);
          botoes.appendChild(b);
        });
        sec.appendChild(el('div', { cls: 'item', 'data-busca': semAcento(it.nome + ' ' + g.grupo) }, [
          el('div', { cls: 'txt' }, [el('div', { cls: 'nome', text: it.nome }), el('div', { cls: 'desc', text: it.desc })]),
          botoes
        ]));
      });
      caixa.appendChild(sec);
    });
  }
  function filtrar() {
    var q = semAcento($('busca').value.trim());
    var achou = 0;
    Array.prototype.forEach.call(document.querySelectorAll('#lista-cardapio .grupo'), function (sec) {
      var visiveis = 0;
      Array.prototype.forEach.call(sec.querySelectorAll('.item'), function (it) {
        var mostra = !q || it.getAttribute('data-busca').indexOf(q) !== -1;
        it.hidden = !mostra;
        if (mostra) visiveis++;
      });
      sec.hidden = !visiveis;
      achou += visiveis;
    });
    $('sem-resultado').hidden = achou > 0;
  }

  function desenharMesas() {
    var caixa = $('mesas');
    var foco = document.activeElement && document.activeElement.id === 'mesa-outra';
    caixa.textContent = '';
    function botao(valor, texto, cls) {
      return el('button', {
        type: 'button', cls: cls || '', 'data-mesa': valor, 'aria-pressed': String(rascunho.mesa === valor),
        'aria-label': rotuloMesa(valor), text: texto,
        on: { click: function () { escolherMesa(valor); } }
      });
    }
    for (var i = 1; i <= MESAS; i++) caixa.appendChild(botao(String(i), String(i)));
    caixa.appendChild(botao('Balcão', 'Balcão', 'balcao'));
    var n = parseInt(rascunho.mesa, 10);
    var outra = el('input', { id: 'mesa-outra', type: 'number', min: String(MESAS + 1), max: '99', inputmode: 'numeric', placeholder: 'nº' });
    if (n > MESAS) outra.value = String(n);
    outra.addEventListener('input', function () {
      var v = parseInt(outra.value, 10);
      var valida = /^\d+$/.test(outra.value.trim()) && v >= 1 && v <= 99;
      var antes = parseInt(rascunho.mesa, 10);
      if (valida) rascunho.mesa = String(v);
      else if (antes > MESAS) rascunho.mesa = '';   // apagou ou digitou número inválido
      guardarRascunho();
      desenharRotuloMesa();
      Array.prototype.forEach.call(caixa.querySelectorAll('button'), function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute('data-mesa') === rascunho.mesa));
      });
    });
    caixa.appendChild(el('label', { cls: 'outra' }, [document.createTextNode('Outra'), outra]));
    if (foco) outra.focus();
    desenharRotuloMesa();
  }
  function desenharRotuloMesa() {
    var p = $('mesa-atual');
    p.textContent = '';
    if (!rascunho.mesa) { p.textContent = 'Escolha a mesa.'; return; }
    p.appendChild(document.createTextNode('Pedido para '));
    p.appendChild(el('b', { text: rotuloMesa(rascunho.mesa) }));
  }

  function desenharPedido() {
    var ul = $('linhas');
    ul.textContent = '';
    rascunho.itens.forEach(function (l, i) {
      ul.appendChild(el('li', null, [
        el('span', { cls: 'nome', text: nomeLinha(l) }),
        el('span', { cls: 'sub', text: dinheiro(l.centavos * l.qtd) }),
        el('span', { cls: 'qtd' }, [
          el('button', { type: 'button', 'aria-label': 'Diminuir ' + nomeLinha(l), text: '−', on: { click: function () { mudarQtd(i, -1); } } }),
          el('output', { 'aria-label': 'Quantidade', text: String(l.qtd) }),
          el('button', { type: 'button', 'aria-label': 'Somar ' + nomeLinha(l), text: '+', on: { click: function () { mudarQtd(i, 1); } } })
        ]),
        el('button', { type: 'button', cls: 'tirar', 'aria-label': 'Tirar ' + nomeLinha(l), text: 'Tirar', on: { click: function () { tirar(i); } } })
      ]));
    });
    $('vazio').hidden = rascunho.itens.length > 0;
    $('total').textContent = dinheiro(totalDe(rascunho.itens));
    var unidades = rascunho.itens.reduce(function (s, l) { return s + l.qtd; }, 0);
    $('barra-texto').textContent = 'Ver pedido · ' + unidades + (unidades === 1 ? ' item' : ' itens');
    $('barra-total').textContent = dinheiro(totalDe(rascunho.itens));
    if ($('obs').value !== rascunho.obs) $('obs').value = rascunho.obs;
  }

  function cartao(p) {
    var aberto = p.status === 'aberto';
    var lista = el('ul');
    p.itens.forEach(function (l) {
      lista.appendChild(el('li', null, [
        el('span', { text: l.qtd + '× ' + nomeLinha(l) }),
        el('span', { text: dinheiro(l.centavos * l.qtd) })
      ]));
    });
    return el('article', { cls: 'cartao ' + (aberto ? 'aberto' : 'entregue'), 'data-id': p.id }, [
      el('div', { cls: 'cima' }, [
        el('span', { cls: 'mesa', text: rotuloMesa(p.mesa) }),
        el('span', { cls: 'hora', text: aberto ? hhmm(p.hora) + ' · ' + haQuanto(p.hora) : 'pedido ' + hhmm(p.hora) + ' · entregue ' + hhmm(p.entregueEm || p.hora) })
      ]),
      lista,
      p.obs ? el('div', { cls: 'nota', text: 'Obs.: ' + p.obs }) : null,
      el('div', { cls: 'soma' }, [el('span', { text: 'Total' }), el('span', { text: dinheiro(p.total) })]),
      aberto
        ? el('button', { type: 'button', cls: 'principal', text: 'Entregue', 'aria-label': 'Marcar como entregue: ' + rotuloMesa(p.mesa), on: { click: function () { entregar(p.id); } } })
        : el('button', { type: 'button', cls: 'secundario', text: 'Voltar para abertos', 'aria-label': 'Voltar para abertos: ' + rotuloMesa(p.mesa), on: { click: function () { voltarParaAbertos(p.id); } } })
    ]);
  }
  function desenharPedidos() {
    var abertos = pedidos.filter(function (p) { return p.status === 'aberto'; })
      .sort(function (a, b) { return new Date(a.hora) - new Date(b.hora); });           // mais antigo primeiro
    var entregues = pedidos.filter(function (p) { return p.status === 'entregue'; })
      .sort(function (a, b) { return new Date(b.entregueEm || b.hora) - new Date(a.entregueEm || a.hora); }); // último entregue primeiro
    var ca = $('abertos'), ce = $('entregues');
    ca.textContent = ''; ce.textContent = '';
    abertos.forEach(function (p) { ca.appendChild(cartao(p)); });
    entregues.forEach(function (p) { ce.appendChild(cartao(p)); });
    $('sem-abertos').hidden = abertos.length > 0;
    $('sem-entregues').hidden = entregues.length > 0;
    $('limpar-entregues').hidden = entregues.length === 0;
    var conta = $('conta-abertos');
    conta.textContent = String(abertos.length);
    conta.className = 'conta' + (abertos.length ? '' : ' zero');
    conta.setAttribute('aria-label', abertos.length + ' em aberto');
  }
  function desenharTudo() { desenharMesas(); desenharPedido(); desenharPedidos(); }

  function mostrarAba(qual) {
    var novo = qual === 'novo';
    $('tela-novo').hidden = !novo;
    $('tela-pedidos').hidden = novo;
    $('aba-novo').setAttribute('aria-selected', String(novo));
    $('aba-pedidos').setAttribute('aria-selected', String(!novo));
    if (!novo) desenharPedidos();
  }

  // Botão que pede um segundo toque antes de apagar
  function doisToques(botao, texto, precisa, acao) {
    var t = null;
    function normal() { clearTimeout(t); botao.classList.remove('confirma'); botao.textContent = texto; }
    botao.addEventListener('click', function () {
      if (botao.classList.contains('confirma')) { normal(); acao(); return; }
      if (!precisa()) return;
      botao.classList.add('confirma');
      botao.textContent = 'Toque de novo para confirmar';
      t = setTimeout(normal, 4000);
    });
  }

  // ---------- ligar ----------
  $('aba-novo').addEventListener('click', function () { mostrarAba('novo'); });
  $('aba-pedidos').addEventListener('click', function () { mostrarAba('pedidos'); });
  $('busca').addEventListener('input', filtrar);
  $('obs').addEventListener('input', function () { rascunho.obs = $('obs').value.slice(0, 200); guardarRascunho(); });
  $('enviar').addEventListener('click', function () {
    if (!enviar()) return;
    // no PC volta para a busca; no celular só sobe a tela (focar a busca abriria o teclado)
    if (getComputedStyle($('barra-pedido')).display === 'none') $('busca').focus();
    else document.querySelector('.cardapio').scrollIntoView({ block: 'start' });
  });
  $('barra-pedido').addEventListener('click', function () { document.querySelector('.pedido').scrollIntoView({ block: 'start' }); });
  // a barra some quando o total e o "Enviar pedido" já estão na tela, para não ficar por cima deles
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { $('barra-pedido').classList.toggle('some', es[es.length - 1].isIntersecting); })
      .observe(document.querySelector('.pedido .pe'));
  }
  // instalado no celular (endereço https): guarda a tela para abrir sem internet. No programa de PC não se aplica.
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('sw.js').catch(function (e) { console.warn('Sem cópia para usar sem internet:', e && e.message || e); });
  }
  doisToques($('limpar'), 'Limpar pedido',
    function () { return rascunho.itens.length > 0 || rascunho.mesa !== '' || rascunho.obs !== ''; },
    limparRascunho);
  doisToques($('limpar-entregues'), 'Limpar entregues',
    function () { return pedidos.some(function (p) { return p.status === 'entregue'; }); },
    limparEntregues);
  // "há X min" anda sozinho enquanto a lista está na tela
  setInterval(function () { if (!$('tela-pedidos').hidden) desenharPedidos(); }, 30000);

  carregar();
  desenharCardapio();
  desenharTudo();

  // ---------- autoteste (?teste) ----------
  if (TESTE) autoteste();

  function autoteste() {
    var res = [];
    function ok(nome, cond) { res.push({ nome: nome, ok: !!cond }); }
    function zerar() {
      localStorage.removeItem(CH_PEDIDOS); localStorage.removeItem(CH_RASCUNHO);
      localStorage.removeItem(CH_PEDIDOS + '-danificado');
      pedidos = []; rascunho = novoRascunho(); $('busca').value = ''; filtrar(); desenharTudo();
    }
    function botaoItem(nome, tam) {
      return Array.prototype.find.call(document.querySelectorAll('#lista-cardapio .preco'), function (b) {
        return b.getAttribute('data-nome') === nome && b.getAttribute('data-tam') === tam;
      });
    }
    function botaoMesa(m) { return document.querySelector('#mesas button[data-mesa="' + m + '"]'); }
    function guardado() { return JSON.parse(localStorage.getItem(CH_PEDIDOS) || '[]'); }

    try {
      zerar();
      var n = MENU.reduce(function (s, g) { return s + g.itens.length; }, 0);
      ok('cardápio: 6 grupos e 26 itens', MENU.length === 6 && n === 26);
      ok('cardápio: todo preço é inteiro em centavos', MENU.every(function (g) { return g.itens.every(function (i) { return i.precos.length && i.precos.every(function (p) { return Number.isInteger(p.centavos) && p.centavos > 0; }); }); }));
      ok('tela mostra os 26 itens', document.querySelectorAll('#lista-cardapio .item').length === 26);
      ok('dinheiro em reais', dinheiro(1500) === 'R$ 15,00' && dinheiro(350) === 'R$ 3,50' && dinheiro(1690) === 'R$ 16,90');

      botaoItem('Ice Ninho', '').click(); botaoItem('Ice Ninho', '').click();
      ok('mesmo item duas vezes: uma linha com quantidade 2', rascunho.itens.length === 1 && rascunho.itens[0].qtd === 2);
      ok('total na tela: R$ 30,00', $('total').textContent === 'R$ 30,00');
      botaoItem('Café coado', 'P').click(); botaoItem('Café coado', 'G').click();
      ok('tamanhos P e G viram linhas separadas', rascunho.itens.length === 3 && $('linhas').children.length === 3);
      ok('total com tamanhos: R$ 38,00', $('total').textContent === 'R$ 38,00');
      ok('barra do celular mostra itens e total', $('barra-texto').textContent === 'Ver pedido · 4 itens' && $('barra-total').textContent === 'R$ 38,00');

      ok('sem mesa não envia', enviar() === null && pedidos.length === 0 && $('aviso').classList.contains('erro'));
      botaoMesa('3').click();
      ok('mesa 3 marcada', rascunho.mesa === '3' && botaoMesa('3').getAttribute('aria-pressed') === 'true' && $('mesa-atual').textContent === 'Pedido para Mesa 3');
      $('obs').value = 'sem açúcar'; $('obs').dispatchEvent(new Event('input'));
      var p1 = enviar();
      ok('pedido enviado com mesa, total e observação', p1 && p1.mesa === '3' && p1.total === 3800 && p1.obs === 'sem açúcar' && p1.status === 'aberto');
      ok('pedido ficou guardado no PC', guardado().length === 1 && guardado()[0].total === 3800);
      ok('tela de pedido volta vazia', rascunho.itens.length === 0 && rascunho.mesa === '' && $('linhas').children.length === 0 && $('total').textContent === 'R$ 0,00' && $('obs').value === '');
      ok('contador de abertos: 1', $('conta-abertos').textContent === '1');

      botaoMesa('5').click();
      ok('sem itens não envia', enviar() === null && pedidos.length === 1);
      botaoItem('Mocha', 'G').click(); mudarQtd(0, -1);
      ok('quantidade zero tira o item', rascunho.itens.length === 0);
      botaoItem('Mocha', 'G').click();
      for (var k = 0; k < 120; k++) mudarQtd(0, 1);
      ok('quantidade para em 99', rascunho.itens[0].qtd === 99);
      mudarQtd(0, -98);
      botaoMesa('Balcão').click();
      var p2 = enviar();
      p1.hora = new Date(Date.now() - 5 * 60000).toISOString(); guardarPedidos(); desenharPedidos();
      var cartoes = $('abertos').querySelectorAll('.cartao');
      ok('dois pedidos em aberto, o mais antigo primeiro', cartoes.length === 2 && cartoes[0].getAttribute('data-id') === p1.id && cartoes[0].querySelector('.mesa').textContent === 'Mesa 3');
      ok('balcão aparece como Balcão', cartoes[1].querySelector('.mesa').textContent === 'Balcão' && p2.total === 1050);
      ok('mostra há quanto tempo', cartoes[0].querySelector('.hora').textContent.indexOf('há 5 min') !== -1);

      cartoes[0].querySelector('button').click();
      ok('entregue sai dos abertos', $('abertos').children.length === 1 && $('entregues').children.length === 1 && $('conta-abertos').textContent === '1' && guardado().filter(function (p) { return p.status === 'entregue'; }).length === 1);
      $('entregues').querySelector('button').click();
      ok('voltar para abertos', $('abertos').children.length === 2 && $('entregues').children.length === 0);
      entregar(p1.id);
      $('limpar-entregues').click();
      ok('limpar pede segundo toque', pedidos.length === 2 && $('limpar-entregues').classList.contains('confirma'));
      $('limpar-entregues').click();
      ok('limpar entregues tira só os entregues', pedidos.length === 1 && pedidos[0].id === p2.id && guardado().length === 1);

      botaoItem('Affogato', '').click(); botaoMesa('7').click();
      pedidos = []; rascunho = novoRascunho(); carregar(); desenharTudo();
      ok('fechar e abrir: pedidos e pedido em andamento continuam', pedidos.length === 1 && rascunho.itens.length === 1 && rascunho.mesa === '7' && $('linhas').children.length === 1);

      $('busca').value = 'cafe'; filtrar();
      var visiveis = Array.prototype.filter.call(document.querySelectorAll('#lista-cardapio .item'), function (i) { return !i.hidden; }).length;
      ok('busca sem acento acha os 4 itens de Cafés', visiveis === 4 && $('sem-resultado').hidden);
      $('busca').value = 'zzz'; filtrar();
      ok('busca sem resultado avisa', !$('sem-resultado').hidden);
      $('busca').value = ''; filtrar();

      var outra = $('mesa-outra');
      outra.value = '27'; outra.dispatchEvent(new Event('input'));
      ok('outra mesa: 27 vale', rascunho.mesa === '27' && $('mesa-atual').textContent === 'Pedido para Mesa 27');
      outra = $('mesa-outra'); outra.value = '100'; outra.dispatchEvent(new Event('input'));
      ok('outra mesa: 100 não vale', rascunho.mesa === '');

      limparRascunho();
      botaoItem('Vitamina', '').click(); botaoMesa('2').click();
      $('obs').value = '<img src=x onerror=alert(1)>'; $('obs').dispatchEvent(new Event('input'));
      var p3 = enviar();
      ok('observação aparece como texto, não como código', p3 && $('abertos').querySelector('img') === null && $('abertos').textContent.indexOf('<img src=x') !== -1);

      var original = Storage.prototype.setItem;
      Storage.prototype.setItem = function () { throw new Error('cheio'); };
      var p4 = null;
      try { botaoItem('Espresso', 'P').click(); botaoMesa('9').click(); p4 = enviar(); }
      finally { Storage.prototype.setItem = original; }
      ok('gravação falhou: aviso vermelho e pedido continua na tela', p4 && !!$('falha-gravar') && pedidos.some(function (p) { return p.id === p4.id; }) && $('abertos').querySelector('[data-id="' + p4.id + '"]') !== null);
      if ($('falha-gravar')) $('falha-gravar').remove();
      falhouGravar = false;

      localStorage.setItem(CH_PEDIDOS, '{quebrado');
      carregar();
      ok('dado danificado: lista vazia e cópia guardada', pedidos.length === 0 && localStorage.getItem(CH_PEDIDOS + '-danificado') === '{quebrado');
    } catch (e) {
      ok('autoteste rodou até o fim (' + (e && e.message || e) + ')', false);
    }

    // estado de exemplo para conferir a tela
    zerar();
    var agora = Date.now();
    pedidos = [
      { id: 'ex1', mesa: '3', hora: new Date(agora - 7 * 60000).toISOString(), itens: [{ nome: 'Ice Ninho', tam: '', centavos: 1500, qtd: 2 }, { nome: 'Café coado', tam: 'G', centavos: 450, qtd: 1 }], obs: 'sem açúcar no café', total: 3450, status: 'aberto', entregueEm: '' },
      { id: 'ex2', mesa: 'Balcão', hora: new Date(agora - 2 * 60000).toISOString(), itens: [{ nome: 'Cappuccino Bookafé', tam: 'G', centavos: 1650, qtd: 1 }], obs: '', total: 1650, status: 'aberto', entregueEm: '' },
      { id: 'ex3', mesa: '8', hora: new Date(agora - 30 * 60000).toISOString(), itens: [{ nome: 'Mocha', tam: 'G', centavos: 1050, qtd: 2 }], obs: '', total: 2100, status: 'entregue', entregueEm: new Date(agora - 20 * 60000).toISOString() }
    ];
    rascunho = { mesa: '5', itens: [{ nome: 'Ice Nutella', tam: '', centavos: 1600, qtd: 1 }, { nome: 'Chocolate quente', tam: 'P', centavos: 650, qtd: 2 }, { nome: 'Chantilly', tam: '', centavos: 400, qtd: 1 }], obs: 'chantilly à parte' };
    desenharTudo();
    clearTimeout(tempoAviso); $('aviso').className = ''; // tira o aviso deixado pelo último teste

    var falhas = res.filter(function (r) { return !r.ok; }).map(function (r) { return r.nome; });
    var barra = el('div', { id: 'teste-resultado', cls: falhas.length ? 'falhou' : 'ok', text: 'Autoteste: ' + (res.length - falhas.length) + '/' + res.length + (falhas.length ? ' — falhou: ' + falhas.join('; ') : ' — tudo certo') });
    document.body.appendChild(barra);
    window.__teste = { total: res.length, passou: res.length - falhas.length, falhas: falhas };
  }
})();
