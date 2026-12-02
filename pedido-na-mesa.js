// Pedido na mesa (cardápio de DENTRO do Bookafé).
// O atendente escolhe a mesa, marca os itens e envia; o pedido vai para a lista "Pedidos".
// Tudo fica guardado neste PC (localStorage do programa). A internet só é usada para o pedido do cliente chegar (nuvem-dados.js).
// "Cobrar no Pix" mostra o QR Code com o total do pedido (pix-dados.js e pix-qrcode.js); não confere pagamento.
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
  var WHATSAPP = '5517981131409'; // o mesmo número do cardápio de fora

  // Pedidos pela internet (nuvem-dados.js): o cliente grava o pedido num banco online (Firebase Realtime Database,
  // só HTTP, sem biblioteca) e o app do atendente busca de lá a cada 3 s. Sem endereço configurado: tudo como antes (WhatsApp).
  var LOCAL = location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].indexOf(location.hostname) !== -1;
  var CH_VISTOS = 'bookafe-mesa-vistos-v1' + SUFIXO;
  var DOZE_HORAS = 12 * 3600000;
  function configNuvem() {
    var c = window.NUVEM || {};
    var url = String(c.url || ''), segredo = String(c.segredo || '');
    if (LOCAL) { // só no PC ou em servidor local: o autoteste aponta para um servidor de mentira
      var qu = /[?&]nuvem=([^&#]*)/.exec(location.search), qs = /[?&]segredo=([^&#]*)/.exec(location.search);
      try { if (qu) url = decodeURIComponent(qu[1]); if (qs) segredo = decodeURIComponent(qs[1]); } catch (e) { /* fica o da configuração */ }
    }
    var urlBoa = /^https:\/\/[^\s\/]+/i.test(url) || (LOCAL && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(url));
    if (!urlBoa || !/^[A-Za-z0-9_-]{12,}$/.test(segredo)) return null;
    return { base: url.replace(/\/+$/, '') + '/pedidos/' + segredo };
  }
  var NUVEM = configNuvem();

  // QR Code da mesa: o endereço vem com ?mesa=3 (ou ?mesa=balcao). Aí quem usa é o CLIENTE, no celular dele:
  // a mesa já vem escolhida, o pedido vai pelo WhatsApp do Bookafé e o Pix é pago no próprio app.
  // Sem ?mesa= continua sendo a tela do atendente (programa de PC).
  function mesaDaUrl(busca) {
    var m = /[?&]mesa=([^&#]*)/.exec(busca || '');
    if (!m) return '';
    var v = '';
    try { v = decodeURIComponent(m[1]).trim().toLowerCase(); } catch (e) { return ''; }
    if (v === 'balcao' || v === 'balcão') return 'Balcão';
    return /^\d{1,2}$/.test(v) && Number(v) >= 1 ? String(Number(v)) : '';
  }
  var MESA_FIXA = TESTE ? '' : mesaDaUrl(location.search);
  var CLIENTE = MESA_FIXA !== '';
  var $ = function (id) { return document.getElementById(id); };

  var pedidos = [];              // enviados: abertos e entregues
  var rascunho = novoRascunho(); // pedido que está sendo anotado
  var falhouGravar = false;
  // o botão do Pix só aparece se a chave, o nome e a cidade de pix-dados.js estiverem certos
  var PIX_OK = !!(window.PixQR && window.PixQR.dadosValidos(window.PIX));
  var codigoPixAtual = '';

  function novoRascunho() { return { mesa: MESA_FIXA, itens: [], obs: '' }; }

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
    // no celular do cliente, "enviando" que ficou para trás (a página fechou no meio) conta como não enviado
    if (CLIENTE) pedidos.forEach(function (x) { if (x.nuvem === 'enviando') x.nuvem = 'falhou'; });
    carregarVistos();
    var r = ler(CH_RASCUNHO);
    rascunho = r && Array.isArray(r.itens)
      ? { mesa: String(r.mesa || ''), itens: r.itens.filter(linhaValida), obs: String(r.obs || '').slice(0, 200) }
      : novoRascunho();
    if (CLIENTE) rascunho.mesa = MESA_FIXA; // a mesa é a do QR Code, não a que ficou guardada
  }
  function guardarRascunho() { guardar(CH_RASCUNHO, rascunho); }
  function guardarPedidos() { return guardar(CH_PEDIDOS, pedidos); }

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
    // no celular do cliente com internet, o aviso vem depois que o banco confirma
    if (!(CLIENTE && NUVEM)) avisar('Pedido enviado: ' + rotuloMesa(p.mesa) + ', ' + dinheiro(p.total) + '.');
    return p;
  }

  // ---------- pedidos pela internet ----------
  function comLimite(ms) { return typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined; }
  // cliente: grava o pedido no banco (create-only pelas regras). Devolve uma promessa de true/false.
  function paraNuvem(p) {
    var corpo = { id: p.id, mesa: p.mesa, hora: p.hora, itens: p.itens, obs: p.obs, total: p.total };
    return fetch(NUVEM.base + '/' + encodeURIComponent(p.id) + '.json', { method: 'PUT', body: JSON.stringify(corpo), signal: comLimite(10000) })
      .then(function (r) { return r.ok; }, function () { return false; });
  }
  function mandarParaNuvem(p) {
    p.nuvem = 'enviando'; guardarPedidos(); desenharPedidos();
    return paraNuvem(p).then(function (ok) {
      p.nuvem = ok ? 'enviado' : 'falhou'; guardarPedidos(); desenharPedidos();
      if (ok) avisar('Pedido enviado para o Bookafé: ' + rotuloMesa(p.mesa) + ', ' + dinheiro(p.total) + '.');
      else avisar('Não deu para enviar o pedido. Toque em "Tentar enviar de novo" ou envie pelo WhatsApp.', true);
      return ok;
    });
  }

  // atendente: busca os pedidos dos clientes. Entra na lista o que ainda não entrou, guarda, e só então apaga do banco.
  var vistos = [];                 // ids que já entraram aqui (mesmo depois de "Limpar entregues"): não voltam
  var buscando = false, falhasSeguidas = 0, audioCtx = null;
  function carregarVistos() { var v = ler(CH_VISTOS); vistos = Array.isArray(v) ? v.filter(function (s) { return typeof s === 'string'; }) : []; }
  function marcarVisto(id) {
    if (vistos.indexOf(id) !== -1) return;
    vistos.push(id);
    if (vistos.length > 500) vistos = vistos.slice(-500);
    guardar(CH_VISTOS, vistos);
  }
  function pedidoDaNuvem(id, v) {
    if (!v || typeof v !== 'object') return null;
    // o banco devolve lista com números como chave às vezes como objeto: aceita os dois jeitos
    if (v.itens && typeof v.itens === 'object' && !Array.isArray(v.itens)) v = Object.assign({}, v, { itens: Object.keys(v.itens).map(function (k) { return v.itens[k]; }) });
    if (!Array.isArray(v.itens) || !v.itens.length || v.itens.length > 60) return null;
    var mesa = typeof v.mesa === 'string' ? v.mesa : '';
    if (!(mesa === 'Balcão' || (/^\d{1,2}$/.test(mesa) && Number(mesa) >= 1))) return null;
    var t = new Date(v.hora).getTime();
    if (isNaN(t)) return null;
    var itens = [];
    for (var i = 0; i < v.itens.length; i++) {
      var l = v.itens[i];
      if (!linhaValida(l) || l.nome.length > 80 || l.tam.length > 10 || l.centavos > 1000000 || l.qtd > QTD_MAX) return null;
      itens.push({ nome: l.nome, tam: l.tam, centavos: l.centavos, qtd: l.qtd });
    }
    // relógio do celular adiantado: vale a hora em que chegou aqui
    var hora = t > Date.now() + 5 * 60000 ? new Date().toISOString() : new Date(t).toISOString();
    return { id: id, mesa: mesa, hora: hora, itens: itens, obs: typeof v.obs === 'string' ? v.obs.slice(0, 200) : '',
      total: totalDe(itens), status: 'aberto', entregueEm: '', novo: true };
  }
  function estadoNuvem(conectado) {
    var e = $('nuvem-estado');
    if (!e) return;
    e.hidden = false;
    e.className = conectado ? 'ok' : 'erro';
    e.textContent = conectado ? 'Pedidos dos clientes: conectado' : 'Sem conexão com os pedidos dos clientes';
  }
  function bip() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      [0, 0.22].forEach(function (d) {
        var o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.frequency.value = 880; g.gain.value = 0.15; o.connect(g); g.connect(audioCtx.destination);
        o.start(audioCtx.currentTime + d); o.stop(audioCtx.currentTime + d + 0.15);
      });
    } catch (e) { /* sem som não atrapalha: o cartão aparece do mesmo jeito */ }
  }
  function apagarDaNuvem(id) {
    return fetch(NUVEM.base + '/' + encodeURIComponent(id) + '.json', { method: 'DELETE', signal: comLimite(10000) }).catch(function () { /* na próxima busca tenta de novo */ });
  }
  function buscarDaNuvem() {
    if (!NUVEM || CLIENTE || buscando) return Promise.resolve(0);
    buscando = true;
    return fetch(NUVEM.base + '.json', { cache: 'no-store', signal: comLimite(10000) })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (dados) {
        falhasSeguidas = 0; estadoNuvem(true);
        var ids = dados && typeof dados === 'object' ? Object.keys(dados) : [];
        var novos = [];
        ids.forEach(function (id) {
          if (achar(id) || vistos.indexOf(id) !== -1) return;
          var v = dados[id];
          if (!v || !(Date.now() - new Date(v.hora).getTime() < DOZE_HORAS)) return; // com mais de 12 h (ou sem hora) não entra
          var p = pedidoDaNuvem(id, v);
          if (p) novos.push(p);
        });
        var guardou = true;
        if (novos.length) {
          novos.forEach(function (p) { pedidos.push(p); });
          guardou = guardarPedidos();
          if (guardou) novos.forEach(function (p) { marcarVisto(p.id); });
          desenharTudo();
          bip();
          avisar(novos.length === 1 ? 'Novo pedido: ' + rotuloMesa(novos[0].mesa) + ', ' + dinheiro(novos[0].total) + '.' : novos.length + ' pedidos novos.');
        }
        // sem gravar no aparelho não apaga do banco: o pedido continua lá para a próxima busca
        if (!guardou) return novos.length;
        return Promise.all(ids.map(apagarDaNuvem)).then(function () { return novos.length; });
      })
      .catch(function () { falhasSeguidas += 1; if (falhasSeguidas >= 2) estadoNuvem(false); return 0; })
      .then(function (n) { buscando = false; return n; });
  }

  // ---------- WhatsApp (modo cliente) ----------
  function mensagemWhatsApp(p) {
    var linhas = ['Pedido Bookafé - ' + rotuloMesa(p.mesa)];
    p.itens.forEach(function (l) { linhas.push(l.qtd + 'x ' + nomeLinha(l) + ' - ' + dinheiro(l.centavos * l.qtd)); });
    if (p.obs) linhas.push('Obs.: ' + p.obs);
    linhas.push('Total: ' + dinheiro(p.total));
    return linhas.join('\n');
  }
  function abrirWhatsApp(p) {
    window.open('https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(mensagemWhatsApp(p)), '_blank', 'noopener');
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
    var marcaNovo = !!p.novo && !CLIENTE;
    var situacao = CLIENTE && p.nuvem
      ? { enviando: 'Enviando o pedido...', enviado: 'Pedido enviado para o Bookafé.', falhou: 'Pedido NÃO enviado: sem internet ou o servidor não respondeu.' }[p.nuvem]
      : '';
    var art = el('article', { cls: 'cartao ' + (aberto ? 'aberto' : 'entregue') + (marcaNovo ? ' novo' : ''), 'data-id': p.id }, [
      el('div', { cls: 'cima' }, [
        el('span', { cls: 'mesa', text: rotuloMesa(p.mesa) }),
        marcaNovo ? el('span', { cls: 'novo-etq', text: 'NOVO' }) : null,
        el('span', { cls: 'hora', text: aberto ? hhmm(p.hora) + ' · ' + haQuanto(p.hora) : 'pedido ' + hhmm(p.hora) + ' · entregue ' + hhmm(p.entregueEm || p.hora) })
      ]),
      lista,
      p.obs ? el('div', { cls: 'nota', text: 'Obs.: ' + p.obs }) : null,
      el('div', { cls: 'soma' }, [el('span', { text: 'Total' }), el('span', { text: dinheiro(p.total) })]),
      situacao ? el('div', { cls: 'nota situacao ' + p.nuvem, text: situacao }) : null,
      CLIENTE && p.nuvem === 'falhou'
        ? el('button', { type: 'button', cls: 'principal', text: 'Tentar enviar de novo', on: { click: function () { mandarParaNuvem(p); } } })
        : null,
      CLIENTE
        ? el('button', { type: 'button', cls: 'secundario zap', text: 'Enviar de novo pelo WhatsApp', on: { click: function () { abrirWhatsApp(p); } } })
        : aberto
        ? el('button', { type: 'button', cls: 'principal', text: 'Entregue', 'aria-label': 'Marcar como entregue: ' + rotuloMesa(p.mesa), on: { click: function () { entregar(p.id); } } })
        : el('button', { type: 'button', cls: 'secundario', text: 'Voltar para abertos', 'aria-label': 'Voltar para abertos: ' + rotuloMesa(p.mesa), on: { click: function () { voltarParaAbertos(p.id); } } }),
      PIX_OK
        ? el('button', { type: 'button', cls: (CLIENTE ? 'principal' : 'secundario') + ' pix', text: CLIENTE ? 'Pagar com Pix' : 'Cobrar no Pix', 'aria-label': (CLIENTE ? 'Pagar com Pix: ' : 'Cobrar no Pix: ') + rotuloMesa(p.mesa) + ', ' + dinheiro(p.total), on: { click: function () { abrirPix(p); } } })
        : null
    ]);
    // tocar no cartão tira a marca "Novo"
    if (marcaNovo) art.addEventListener('click', function () { if (p.novo) { p.novo = false; guardarPedidos(); desenharPedidos(); } });
    return art;
  }

  // ---------- Pix ----------
  function desenhoQR(matriz) {
    var NS = 'http://www.w3.org/2000/svg', n = matriz.length, borda = 4, d = '';
    matriz.forEach(function (linha, y) {
      linha.forEach(function (escuro, x) { if (escuro) d += 'M' + (x + borda) + ' ' + (y + borda) + 'h1v1h-1z'; });
    });
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + (n + 2 * borda) + ' ' + (n + 2 * borda));
    svg.setAttribute('shape-rendering', 'crispEdges');
    var caminho = document.createElementNS(NS, 'path');
    caminho.setAttribute('d', d);
    caminho.setAttribute('fill', '#000');
    svg.appendChild(caminho);
    return svg;
  }
  function abrirPix(p) {
    var codigo = PIX_OK ? window.PixQR.codigoPix(p.total) : '';
    var matriz = codigo ? window.PixQR.matrizQR(codigo) : null;
    if (!matriz) { avisar('Não deu para montar o Pix deste pedido.', true); return; }
    codigoPixAtual = codigo;
    $('pix-titulo').textContent = 'Pix · ' + rotuloMesa(p.mesa);
    $('pix-valor').textContent = dinheiro(p.total);
    $('pix-quem').textContent = window.PIX.nome + ' · CNPJ ' + window.PixQR.cnpjFormatado(window.PIX.chave);
    var caixa = $('pix-qr');
    caixa.textContent = '';
    caixa.appendChild(desenhoQR(matriz));
    $('pix-copiar').textContent = 'Copiar código Pix';
    if (!$('pix').open) $('pix').showModal();
  }
  function copiarPix() {
    var b = $('pix-copiar');
    function deu() { b.textContent = 'Código copiado'; }
    function naoDeu() { b.textContent = 'Não deu para copiar'; }
    function jeitoAntigo() {
      var t = el('textarea', { readonly: '' });
      t.value = codigoPixAtual;
      $('pix').appendChild(t);
      t.select();
      var certo = false;
      try { certo = document.execCommand('copy'); } catch (e) { certo = false; }
      t.remove();
      if (certo) deu(); else naoDeu();
    }
    if (!codigoPixAtual) return;
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(codigoPixAtual).then(deu, jeitoAntigo);
    else jeitoAntigo();
  }
  function desenharPedidos() {
    // no celular do cliente só aparecem os pedidos das últimas 12 horas (os de outro dia não interessam)
    var lista = CLIENTE ? pedidos.filter(function (p) { return Date.now() - new Date(p.hora).getTime() < 12 * 3600000; }) : pedidos;
    var abertos = lista.filter(function (p) { return p.status === 'aberto'; })
      .sort(function (a, b) { return new Date(a.hora) - new Date(b.hora); });           // mais antigo primeiro
    var entregues = lista.filter(function (p) { return p.status === 'entregue'; })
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
    var p = enviar();
    if (!p) return;
    if (CLIENTE) {
      // com o banco configurado o pedido vai para o notebook; o WhatsApp fica só como segunda via ("Enviar de novo pelo WhatsApp")
      if (NUVEM) mandarParaNuvem(p); else abrirWhatsApp(p);
      mostrarAba('pedidos'); return;
    }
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
  $('pix-copiar').addEventListener('click', copiarPix);
  $('pix-fechar').addEventListener('click', function () { $('pix').close(); });
  doisToques($('limpar'), 'Limpar pedido',
    function () { return rascunho.itens.length > 0 || rascunho.mesa !== '' || rascunho.obs !== ''; },
    limparRascunho);
  doisToques($('limpar-entregues'), 'Limpar entregues',
    function () { return pedidos.some(function (p) { return p.status === 'entregue'; }); },
    limparEntregues);
  // "há X min" anda sozinho enquanto a lista está na tela
  setInterval(function () { if (!$('tela-pedidos').hidden) desenharPedidos(); }, 30000);

  if (CLIENTE) {
    document.body.classList.add('cliente');
    $('enviar').textContent = NUVEM ? 'Enviar pedido' : 'Enviar pedido pelo WhatsApp';
    $('titulo-abertos').textContent = 'Seus pedidos';
    $('sem-abertos').textContent = 'Nenhum pedido enviado ainda.';
    $('pix-dica').textContent = 'No app do banco: Pix, depois "Pix Copia e Cola". Confira o nome e o valor antes de confirmar.';
  }
  carregar();
  desenharCardapio();
  desenharTudo();

  // atendente com o banco configurado: busca os pedidos dos clientes a cada 3 s (o autoteste chama buscarDaNuvem sozinho)
  if (NUVEM && !CLIENTE && !TESTE) {
    // navegador só libera o som depois do primeiro toque na tela
    var prepararSom = function () {
      try { var AC = window.AudioContext || window.webkitAudioContext; if (AC && !audioCtx) audioCtx = new AC(); if (audioCtx) audioCtx.resume(); } catch (e) { /* sem som */ }
    };
    document.addEventListener('pointerdown', prepararSom, { once: true });
    document.addEventListener('keydown', prepararSom, { once: true });
    buscarDaNuvem();
    setInterval(buscarDaNuvem, 3000);
  }
  if (TESTE) {
    window.__nuvem = {
      ligada: !!NUVEM, buscar: buscarDaNuvem,
      pedidos: function () { return pedidos; }, vistos: function () { return vistos; },
      entregar: entregar, limparEntregues: limparEntregues, zerarPedidos: function () { pedidos = []; vistos = []; localStorage.removeItem(CH_VISTOS); guardarPedidos(); desenharTudo(); }
    };
  }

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
      ok('cardápio: 19 grupos e 116 itens', MENU.length === 19 && n === 116);
      ok('cardápio: todo preço é inteiro em centavos', MENU.every(function (g) { return g.itens.every(function (i) { return i.precos.length && i.precos.every(function (p) { return Number.isInteger(p.centavos) && p.centavos > 0; }); }); }));
      ok('tela mostra os 116 itens', document.querySelectorAll('#lista-cardapio .item').length === 116);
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

      // Pix: código "copia e cola" conferido contra um código calculado por fora (specs/002-pix-qr-code/conferir-qr.py)
      var PQ = window.PixQR;
      ok('Pix: verificador CRC16 bate com o exemplo conhecido', PQ.crc16('123456789') === 0x29B1);
      ok('Pix: CNPJ do recebedor é válido e sai formatado', PQ.cnpjValido(window.PIX.chave) && !PQ.cnpjValido('18716420000135') && PQ.cnpjFormatado(window.PIX.chave) === '18.716.420/0001-34');
      ok('Pix: código de R$ 34,50 igual ao calculado por fora', PQ.codigoPix(3450) === '00020126360014br.gov.bcb.pix011418716420000134520400005303986540534.505802BR5918BOMFIM GARCIA LTDA6009NHANDEARA62070503***6304F995');
      ok('Pix: sem valor ou com chave errada não gera código', PQ.codigoPix(0) === '' && PQ.codigoPix(12.5) === '' && PQ.codigoPix(1000, { chave: '18716420000135', nome: 'BOMFIM GARCIA LTDA', cidade: 'NHANDEARA' }) === '' && PQ.codigoPix(1000, { chave: window.PIX.chave, nome: '', cidade: 'NHANDEARA' }) === '');
      ok('Pix: código sem valor (cardápio de fora) igual ao calculado por fora', PQ.codigoPix(null) === '00020126360014br.gov.bcb.pix0114187164200001345204000053039865802BR5918BOMFIM GARCIA LTDA6009NHANDEARA62070503***6304B613');
      ok('QR Code da mesa: o endereço diz a mesa', mesaDaUrl('?mesa=3') === '3' && mesaDaUrl('?x=1&mesa=12') === '12' && mesaDaUrl('?mesa=balcao') === 'Balcão' && mesaDaUrl('?mesa=0') === '' && mesaDaUrl('?mesa=abc') === '' && mesaDaUrl('?mesa=100') === '' && mesaDaUrl('?mesa=%E0%A4%A') === '' && mesaDaUrl('') === '');
      ok('WhatsApp: mensagem do pedido com mesa, itens, observação e total', mensagemWhatsApp(p1) === 'Pedido Bookafé - Mesa 3\n2x Ice Ninho - R$ 30,00\n1x Café coado (P) - R$ 3,50\n1x Café coado (G) - R$ 4,50\nObs.: sem açúcar\nTotal: R$ 38,00');
      var mq = PQ.matrizQR(PQ.codigoPix(3450));
      ok('Pix: QR Code de 49 x 49 com os três cantos', mq && mq.length === 49 && mq.every(function (l) { return l.length === 49; }) && mq[3][3] && mq[3][45] && mq[45][3] && !mq[1][1] && mq[0][0] && !mq[7][7] && mq[41][8]);
      var botaoPix = $('abertos').querySelector('[data-id="' + p3.id + '"] .pix');
      if (botaoPix) botaoPix.click();
      ok('Pix: botão abre a janela com valor, recebedor e QR Code', !!botaoPix && $('pix').open && $('pix-valor').textContent === dinheiro(p3.total) && $('pix-titulo').textContent === 'Pix · Mesa 2' && $('pix-quem').textContent === 'BOMFIM GARCIA LTDA · CNPJ 18.716.420/0001-34' && $('pix-qr').querySelector('svg path') !== null && codigoPixAtual === PQ.codigoPix(p3.total));
      $('pix-fechar').click();
      ok('Pix: fechar volta para a lista sem mexer no pedido', !$('pix').open && achar(p3.id).status === 'aberto' && guardado().length === pedidos.length);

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
