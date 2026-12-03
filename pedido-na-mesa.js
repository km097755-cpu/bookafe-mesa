// Pedido na mesa (cardápio de DENTRO do Bookafé).
// O atendente escolhe a mesa, marca os itens e envia; o pedido vai para a lista "Pedidos".
// Tudo fica guardado neste PC (localStorage do programa). A internet só é usada para o pedido do cliente chegar ao painel (nuvem-dados.js).
// No painel, "Cobrar no Pix" mostra o QR Code com o total do pedido (pix-dados.js e pix-qrcode.js); não confere pagamento.
// O cliente só paga no caixa. No painel cada unidade do pedido tem a caixa "pago" e a forma (dinheiro, cartão ou Pix).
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
  // Pedidos pela internet (nuvem-dados.js): Firebase Firestore por HTTP (sem biblioteca). O cliente grava o pedido;
  // o painel do atendente (sem ?mesa=) só abre depois do login e lê os pedidos novos a cada 3 s.
  var LOCAL = location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].indexOf(location.hostname) !== -1;
  var CH_VISTOS = 'bookafe-mesa-vistos-v1' + SUFIXO;
  var DOZE_HORAS = 12 * 3600000;
  function configNuvem() {
    var c = window.NUVEM || {};
    var projeto = String(c.projeto || ''), chave = String(c.chave || '');
    var fs = 'https://firestore.googleapis.com', auth = 'https://identitytoolkit.googleapis.com', tok = 'https://securetoken.googleapis.com';
    if (LOCAL) { // só no PC ou em servidor local: o autoteste aponta para um servidor de mentira
      var pega = function (nome) { var m = new RegExp('[?&]' + nome + '=([^&#]*)').exec(location.search); try { return m ? decodeURIComponent(m[1]) : null; } catch (e) { return null; } };
      if (pega('semnuvem')) return null; // autoteste: simula nuvem-dados.js vazio sem tocar no Firebase de verdade
      var u = pega('nuvem');
      if (u && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/i.test(u)) { fs = auth = tok = u.replace(/\/+$/, ''); if (pega('projeto')) projeto = pega('projeto'); if (pega('chave')) chave = pega('chave'); }
    }
    if (!/^[a-z][a-z0-9-]{2,38}[a-z0-9]$/.test(projeto) || !/^[A-Za-z0-9_-]{20,}$/.test(chave)) return null;
    return { projeto: projeto, chave: chave, fs: fs, auth: auth, tok: tok };
  }
  var NUVEM = configNuvem();

  // QR Code da mesa: o endereço vem com ?mesa=3 (ou ?mesa=balcao). Aí quem usa é o CLIENTE, no celular dele:
  // a mesa já vem escolhida, o pedido vai para o painel do Bookafé e o pagamento é no caixa.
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

  function novoRascunho() { return { mesa: MESA_FIXA, itens: [], obs: '', nome: '' }; }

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
      (p.status === 'aberto' || p.status === 'entregue' || p.status === 'cancelado') && !isNaN(new Date(p.hora).getTime());
  }
  function carregar() {
    var p = ler(CH_PEDIDOS);
    pedidos = Array.isArray(p) ? p.filter(pedidoValido) : [];
    // no celular do cliente, "enviando" que ficou para trás (a página fechou no meio) conta como não enviado
    if (CLIENTE) pedidos.forEach(function (x) { if (x.nuvem === 'enviando') x.nuvem = 'falhou'; });
    carregarVistos();
    var r = ler(CH_RASCUNHO);
    rascunho = r && Array.isArray(r.itens)
      ? { mesa: String(r.mesa || ''), itens: r.itens.filter(linhaValida), obs: String(r.obs || '').slice(0, 200), nome: String(r.nome || '').slice(0, 40) }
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
      nome: CLIENTE ? rascunho.nome.trim().slice(0, 40) : '',
      total: totalDe(rascunho.itens),
      status: 'aberto',
      entregueEm: ''
    };
    pedidos.push(p);
    guardarPedidos();
    var nomeDigitado = rascunho.nome;
    rascunho = novoRascunho();
    if (CLIENTE) rascunho.nome = nomeDigitado; // o cliente não precisa digitar o nome de novo no próximo pedido
    guardarRascunho();
    desenharTudo();
    // no celular do cliente o aviso vem depois que o Firestore confirma
    if (!CLIENTE) avisar('Pedido enviado: ' + rotuloMesa(p.mesa) + ', ' + dinheiro(p.total) + '.');
    return p;
  }

  // ---------- pedidos pela internet (Firebase Firestore + login do administrador) ----------
  // Só HTTP (REST), sem biblioteca. Cliente: grava o pedido (as regras só deixam CRIAR). Painel: só depois do login,
  // lê os pedidos novos, mostra na lista e marca o pedido no Firestore como "recebido" (e depois "entregue").
  var CH_SESSAO = 'bookafe-mesa-sessao-v1' + SUFIXO;
  var DB = NUVEM ? 'projects/' + NUVEM.projeto + '/databases/(default)/documents' : '';
  function comLimite(ms) { return typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined; }
  function comChave(url) { return url + (url.indexOf('?') === -1 ? '?' : '&') + 'key=' + encodeURIComponent(NUVEM.chave); }
  // devolve { ok, status, json }; falha de rede vira promessa rejeitada
  function chamar(url, o) {
    o = o || {};
    var cab = {}, init = { method: o.metodo || 'GET', headers: cab, cache: 'no-store', signal: comLimite(10000) };
    if (o.form) { cab['Content-Type'] = 'application/x-www-form-urlencoded'; init.body = o.form; }
    else if (o.corpo) { cab['Content-Type'] = 'application/json'; init.body = JSON.stringify(o.corpo); }
    if (o.token) cab.Authorization = 'Bearer ' + o.token;
    return fetch(url, init).then(function (r) {
      return r.text().then(function (t) {
        var j = null;
        try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; }
        return { ok: r.ok, status: r.status, json: j };
      });
    });
  }
  // valores do Firestore: { stringValue }, { integerValue: "12" }, { arrayValue: { values } }, { mapValue: { fields } }...
  function paraFs(v) {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === 'string') return { stringValue: v };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(paraFs) } };
    var f = {};
    Object.keys(v).forEach(function (k) { f[k] = paraFs(v[k]); });
    return { mapValue: { fields: f } };
  }
  function deFs(v) {
    if (!v || typeof v !== 'object') return null;
    if ('stringValue' in v) return v.stringValue;
    if ('integerValue' in v) return Number(v.integerValue);
    if ('doubleValue' in v) return Number(v.doubleValue);
    if ('booleanValue' in v) return v.booleanValue;
    if ('timestampValue' in v) return v.timestampValue;
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(deFs);
    if ('mapValue' in v) { var o = {}, f = v.mapValue.fields || {}; Object.keys(f).forEach(function (k) { o[k] = deFs(f[k]); }); return o; }
    return null;
  }

  // ----- cliente: número do pedido (contador) e gravação do pedido -----
  function proximoNumero() {
    return chamar(comChave(NUVEM.fs + '/v1/' + DB + ':commit'), { metodo: 'POST', corpo: { writes: [{
      update: { name: DB + '/contadores/pedidos' },
      updateMask: { fieldPaths: [] }, // sem isto o documento é regravado vazio e as regras (n == antigo + 1) negam
      updateTransforms: [{ fieldPath: 'n', increment: { integerValue: '1' } }]
    }] } }).then(function (r) {
      var t = r.ok && r.json && r.json.writeResults && r.json.writeResults[0] && r.json.writeResults[0].transformResults;
      var n = t && t[0] ? Number(t[0].integerValue) : 0;
      return Number.isInteger(n) && n > 0 ? n : 0;
    });
  }
  // true = o Firestore guardou. Pedido que já existe (409) conta como guardado: foi o envio anterior que chegou sem resposta.
  function paraNuvem(p) {
    return (p.numero ? Promise.resolve(p.numero) : proximoNumero()).then(function (n) {
      if (!n) return false;
      p.numero = n; guardarPedidos();
      var corpo = { fields: {
        id: { stringValue: p.id }, numero: { integerValue: String(n) }, mesa: { stringValue: p.mesa },
        itens: paraFs(p.itens), obs: { stringValue: p.obs }, totalCentavos: { integerValue: String(p.total) },
        criadoEm: { timestampValue: p.hora }, estado: { stringValue: 'novo' }
      } };
      if (p.nome) corpo.fields.nome = { stringValue: p.nome }; // só vai quando digitado (as regras antigas não conhecem o campo)
      return chamar(comChave(NUVEM.fs + '/v1/' + DB + '/pedidos?documentId=' + encodeURIComponent(p.id)), { metodo: 'POST', corpo: corpo })
        .then(function (r) { return r.ok || r.status === 409; });
    }).catch(function () { return false; });
  }
  function confirmar(p) {
    $('recebido-numero').textContent = String(p.numero);
    $('recebido-resumo').textContent = rotuloMesa(p.mesa) + ' · ' + dinheiro(p.total);
    if (!$('recebido').open) $('recebido').showModal();
  }
  function mandarParaNuvem(p) {
    if (!NUVEM) {
      p.nuvem = 'falhou'; guardarPedidos(); desenharPedidos();
      avisar('Os pedidos pela internet ainda não estão ligados. Chame o atendente.', true);
      return Promise.resolve(false);
    }
    p.nuvem = 'enviando'; guardarPedidos(); desenharPedidos();
    return paraNuvem(p).then(function (ok) {
      p.nuvem = ok ? 'enviado' : 'falhou'; guardarPedidos(); desenharPedidos();
      if (ok) confirmar(p);
      else avisar('Não deu para enviar o pedido. Toque em "Tentar enviar de novo".', true);
      return ok;
    });
  }

  // ----- cliente: chamar o garçom (grava um chamado; o painel do atendente toca o alerta) -----
  var ultimoChamado = 0;
  function chamarGarcom() {
    var b = $('chamar-garcom');
    if (!NUVEM) { avisar('Os pedidos pela internet ainda não estão ligados. Chame o atendente.', true); return Promise.resolve(false); }
    if (Date.now() - ultimoChamado < 60000) { avisar('O atendente já foi avisado. Aguarde um instante.'); return Promise.resolve(false); }
    var id = Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    var fields = { id: { stringValue: id }, mesa: { stringValue: MESA_FIXA }, criadoEm: { timestampValue: new Date().toISOString() }, estado: { stringValue: 'novo' } };
    var nome = rascunho.nome.trim().slice(0, 40);
    if (nome) fields.nome = { stringValue: nome };
    b.disabled = true; b.textContent = 'Solicitando...';
    var volta = function () { b.disabled = false; b.textContent = 'Solicitar Atendente'; };
    return chamar(comChave(NUVEM.fs + '/v1/' + DB + '/chamados?documentId=' + encodeURIComponent(id)), { metodo: 'POST', corpo: { fields: fields } })
      .then(function (r) { return r.ok || r.status === 409; }, function () { return false; })
      .then(function (ok) {
        if (ok) {
          ultimoChamado = Date.now();
          b.textContent = 'Atendente solicitado';
          avisar('Pronto! O atendente foi avisado e já vai até a mesa.');
          setTimeout(volta, 60000);
        } else {
          volta();
          avisar('Não deu para solicitar o atendente. Tente de novo.', true);
        }
        return ok;
      });
  }

  // ----- painel: login -----
  var sessao = null; // { idToken, expira, refresh, email } só existe depois do login; a senha nunca é guardada
  var relogio = null;
  function sessaoGuardada() { var s = ler(CH_SESSAO); return s && typeof s.refresh === 'string' && s.refresh ? s : null; }
  function novaSessao(idToken, refresh, expiraEm, email) {
    sessao = { idToken: idToken, refresh: refresh, expira: Date.now() + (Number(expiraEm) || 3600) * 1000 - 60000, email: email };
    guardar(CH_SESSAO, { refresh: refresh, email: email }); // só o código de renovação, que não revela a senha
  }
  function entrar(email, senha) {
    return chamar(comChave(NUVEM.auth + '/v1/accounts:signInWithPassword'), { metodo: 'POST', corpo: { email: email, password: senha, returnSecureToken: true } })
      .then(function (r) {
        if (r.ok && r.json && r.json.idToken) { novaSessao(r.json.idToken, r.json.refreshToken, r.json.expiresIn, r.json.email || email); return { ok: true }; }
        var cod = r.json && r.json.error && r.json.error.message || '';
        return { ok: false, msg: /TOO_MANY_ATTEMPTS/.test(cod) ? 'Muitas tentativas. Espere um pouco e tente de novo.'
          : /INVALID_LOGIN|INVALID_PASSWORD|EMAIL_NOT_FOUND|INVALID_EMAIL|MISSING_PASSWORD/.test(cod) ? 'E-mail ou senha incorretos.'
          : 'Não deu para entrar agora. Tente de novo.' };
      }, function () { return { ok: false, msg: 'Sem internet. Confira a conexão e tente de novo.' }; });
  }
  // 'ok' | 'negada' (o código de renovação não vale mais: pedir login) | 'erro' (sem internet agora)
  function renovar() {
    var g = sessao || sessaoGuardada();
    if (!g) return Promise.resolve('negada');
    return chamar(comChave(NUVEM.tok + '/v1/token'), { metodo: 'POST', form: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(g.refresh) })
      .then(function (r) {
        if (r.ok && r.json && r.json.id_token) { novaSessao(r.json.id_token, r.json.refresh_token || g.refresh, r.json.expires_in, g.email); return 'ok'; }
        return r.status >= 400 && r.status < 500 ? 'negada' : 'erro';
      }, function () { return 'erro'; });
  }
  function tokenPronto() {
    if (sessao && sessao.idToken && Date.now() < sessao.expira) return Promise.resolve(sessao.idToken);
    return renovar().then(function (r) {
      if (r === 'ok') return sessao.idToken;
      if (r === 'negada') sair('Sua sessão acabou. Entre de novo.');
      return null;
    });
  }
  function mostrarLogin(msg) {
    document.body.classList.add('bloqueado');
    $('login').hidden = false; $('sair').hidden = true;
    $('login-erro').hidden = !msg; $('login-erro').textContent = msg || '';
    $('login-entrar').disabled = false;
    $('login-email').focus();
  }
  function abrirPainel() {
    document.body.classList.remove('bloqueado');
    $('login').hidden = true; $('sair').hidden = false; $('login-senha').value = '';
    iniciarBusca();
  }
  function sair(msg) {
    sessao = null;
    try { localStorage.removeItem(CH_SESSAO); } catch (e) { /* sem acesso: a sessão some ao fechar */ }
    clearInterval(relogio); relogio = null;
    limparChamados();
    mostrarLogin(typeof msg === 'string' ? msg : '');
  }
  function iniciarBusca() {
    if (TESTE || relogio) return;
    // navegador só libera o som depois do primeiro toque na tela
    var prepararSom = function () {
      try { var AC = window.AudioContext || window.webkitAudioContext; if (AC && !audioCtx) audioCtx = new AC(); if (audioCtx) audioCtx.resume(); } catch (e) { /* sem som */ }
    };
    document.addEventListener('pointerdown', prepararSom, { once: true });
    document.addEventListener('keydown', prepararSom, { once: true });
    buscarDaNuvem(); buscarChamados();
    relogio = setInterval(function () { buscarDaNuvem(); buscarChamados(); }, 3000);
  }
  function iniciarPainel() {
    document.body.classList.add('bloqueado'); $('login').hidden = false;
    $('login-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var b = $('login-entrar');
      b.disabled = true; $('login-erro').hidden = true;
      entrar($('login-email').value.trim(), $('login-senha').value).then(function (r) {
        b.disabled = false;
        if (r.ok) abrirPainel();
        else { $('login-erro').textContent = r.msg; $('login-erro').hidden = false; $('login-senha').value = ''; $('login-senha').focus(); }
      });
    });
    $('sair').addEventListener('click', function () { sair(''); });
    var g = sessaoGuardada();
    if (!g) { mostrarLogin(''); return; }
    sessao = { idToken: '', refresh: g.refresh, expira: 0, email: g.email };
    renovar().then(function (r) { if (r === 'negada') sair('Sua sessão acabou. Entre de novo.'); else abrirPainel(); });
  }

  // ----- painel: pedidos -----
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
    if (!Array.isArray(v.itens) || !v.itens.length || v.itens.length > 60) return null;
    var mesa = typeof v.mesa === 'string' ? v.mesa : '';
    if (!(mesa === 'Balcão' || (/^\d{1,2}$/.test(mesa) && Number(mesa) >= 1))) return null;
    var t = new Date(v.criadoEm).getTime();
    if (isNaN(t)) return null;
    var itens = [];
    for (var i = 0; i < v.itens.length; i++) {
      var l = v.itens[i];
      if (!linhaValida(l) || l.nome.length > 80 || l.tam.length > 10 || l.centavos > 1000000 || l.qtd > QTD_MAX) return null;
      itens.push({ nome: l.nome, tam: l.tam, centavos: l.centavos, qtd: l.qtd });
    }
    // relógio do celular adiantado: vale a hora em que chegou aqui
    var hora = t > Date.now() + 5 * 60000 ? new Date().toISOString() : new Date(t).toISOString();
    return { id: id, numero: Number.isInteger(v.numero) && v.numero > 0 ? v.numero : 0, mesa: mesa, hora: hora, itens: itens,
      obs: typeof v.obs === 'string' ? v.obs.slice(0, 200) : '', nome: typeof v.nome === 'string' ? v.nome.slice(0, 40) : '',
      total: totalDe(itens), status: 'aberto', entregueEm: '', novo: true, daNuvem: true };
  }
  function estadoNuvem(conectado) {
    var e = $('nuvem-estado');
    if (!e) return;
    e.hidden = false;
    e.className = conectado ? 'ok' : 'erro';
    e.textContent = conectado ? 'Pedidos dos clientes: conectado' : 'Sem conexão com os pedidos dos clientes';
  }
  // tons: lista de [segundos depois, frequência]; sem lista toca o bip duplo de pedido novo
  function bip(tons) {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      (tons || [[0, 880], [0.22, 880]]).forEach(function (t) {
        var o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.frequency.value = t[1]; g.gain.value = tons ? 0.3 : 0.15; o.connect(g); g.connect(audioCtx.destination);
        o.start(audioCtx.currentTime + t[0]); o.stop(audioCtx.currentTime + t[0] + 0.15);
      });
    } catch (e) { /* sem som não atrapalha: o cartão aparece do mesmo jeito */ }
  }
  // muda o estado do pedido (ou do chamado do garçom) no Firestore: recebido | entregue | cancelado | expirado | invalido | atendido (só o administrador logado pode)
  function marcarNaNuvem(id, estado, colecao) {
    if (!NUVEM || !sessao) return Promise.resolve(false);
    return tokenPronto().then(function (tk) {
      if (!tk) return false;
      return chamar(comChave(NUVEM.fs + '/v1/' + DB + '/' + (colecao || 'pedidos') + '/' + encodeURIComponent(id) + '?updateMask.fieldPaths=estado'),
        { metodo: 'PATCH', token: tk, corpo: { fields: { estado: { stringValue: estado } } } }).then(function (r) { return r.ok; });
    }).catch(function () { return false; }); // na próxima busca tenta de novo
  }
  function buscarDaNuvem() {
    if (!NUVEM || CLIENTE || buscando || !sessao) return Promise.resolve(0);
    buscando = true;
    return tokenPronto().then(function (tk) {
      if (!tk) throw new Error('sem sessão');
      return chamar(comChave(NUVEM.fs + '/v1/' + DB + ':runQuery'), { metodo: 'POST', token: tk, corpo: { structuredQuery: {
        from: [{ collectionId: 'pedidos' }],
        where: { fieldFilter: { field: { fieldPath: 'estado' }, op: 'EQUAL', value: { stringValue: 'novo' } } },
        limit: 100
      } } });
    }).then(function (r) {
      if (r.status === 403) { sair('Esta conta não tem acesso ao painel de pedidos.'); throw new Error('negado'); }
      if (r.status === 401 && sessao) sessao.expira = 0; // o código venceu antes da hora: renova na próxima
      if (!r.ok || !Array.isArray(r.json)) throw new Error('http ' + r.status);
      falhasSeguidas = 0; estadoNuvem(true);
      var novos = [], paraMarcar = [];
      r.json.forEach(function (x) {
        var d = x && x.document;
        if (!d || typeof d.name !== 'string') return;
        var id = d.name.split('/').pop();
        if (achar(id) || vistos.indexOf(id) !== -1) { paraMarcar.push([id, 'recebido']); return; } // já está aqui: só faltou marcar
        var v = {};
        Object.keys(d.fields || {}).forEach(function (k) { v[k] = deFs(d.fields[k]); });
        if (!(Date.now() - new Date(v.criadoEm).getTime() < DOZE_HORAS)) { paraMarcar.push([id, 'expirado']); return; } // com mais de 12 h (ou sem hora) não entra
        var p = pedidoDaNuvem(id, v);
        if (p) novos.push(p); else paraMarcar.push([id, 'invalido']);
      });
      var guardou = true;
      if (novos.length) {
        novos.forEach(function (p) { pedidos.push(p); });
        guardou = guardarPedidos();
        if (guardou) novos.forEach(function (p) { marcarVisto(p.id); paraMarcar.push([p.id, 'recebido']); });
        desenharTudo();
        bip();
        avisar(novos.length === 1 ? 'Novo pedido: ' + rotuloMesa(novos[0].mesa) + ', ' + dinheiro(novos[0].total) + '.' : novos.length + ' pedidos novos.');
      }
      return Promise.all(paraMarcar.map(function (m) { return marcarNaNuvem(m[0], m[1]); })).then(function () { return novos.length; });
    }).catch(function (e) {
      if (e && e.message === 'negado') return 0;
      falhasSeguidas += 1; if (falhasSeguidas >= 2) estadoNuvem(false); return 0;
    }).then(function (n) { buscando = false; return n; });
  }

  // ----- painel: chamado do garçom (faixa laranja + som até alguém tocar em "Atendido") -----
  var chamadosAbertos = {};        // id -> { id, mesa, nome, hora }
  var atendendo = {};              // ids que o atendente já tocou em Atendido e ainda não deu para marcar no Firestore
  var buscandoChamados = false, somTimer = null, sonsTocados = 0;
  function somChamado() { sonsTocados += 1; bip([[0, 660], [0.2, 880], [0.4, 1100]]); }
  function desenharChamados() {
    var caixa = $('chamados');
    caixa.textContent = '';
    Object.keys(chamadosAbertos).map(function (id) { return chamadosAbertos[id]; })
      .sort(function (a, b) { return new Date(a.hora) - new Date(b.hora); })
      .forEach(function (x) {
        caixa.appendChild(el('div', { cls: 'chamado', role: 'alert', 'data-id': x.id }, [
          el('span', { cls: 'etq', text: 'CHAMADO' }),
          el('span', { cls: 'texto', text: rotuloMesa(x.mesa) + (x.nome ? ' · ' + x.nome : '') + ' solicita atendente' }),
          el('span', { cls: 'quando', text: haQuanto(x.hora) }),
          el('button', { type: 'button', text: 'Atendido', 'aria-label': 'Atendido: ' + rotuloMesa(x.mesa), on: { click: function () { atenderChamado(x.id); } } })
        ]));
      });
    caixa.hidden = !caixa.children.length;
    // enquanto houver chamado sem atender o som se repete (a cada 15 s)
    if (caixa.children.length && !somTimer && !TESTE) somTimer = setInterval(somChamado, 15000);
    if (!caixa.children.length && somTimer) { clearInterval(somTimer); somTimer = null; }
  }
  function atenderChamado(id) {
    delete chamadosAbertos[id];
    atendendo[id] = true;
    desenharChamados();
    return marcarNaNuvem(id, 'atendido', 'chamados').then(function (ok) { if (ok) delete atendendo[id]; return ok; });
  }
  function limparChamados() { chamadosAbertos = {}; atendendo = {}; desenharChamados(); }
  function buscarChamados() {
    if (!NUVEM || CLIENTE || buscandoChamados || !sessao) return Promise.resolve(0);
    buscandoChamados = true;
    return tokenPronto().then(function (tk) {
      if (!tk) throw new Error('sem sessão');
      return chamar(comChave(NUVEM.fs + '/v1/' + DB + ':runQuery'), { metodo: 'POST', token: tk, corpo: { structuredQuery: {
        from: [{ collectionId: 'chamados' }],
        where: { fieldFilter: { field: { fieldPath: 'estado' }, op: 'EQUAL', value: { stringValue: 'novo' } } },
        limit: 50
      } } });
    }).then(function (r) {
      // 403 aqui (regras sem a coleção "chamados") não desloga: só não há chamados até as regras serem publicadas
      if (!r.ok || !Array.isArray(r.json)) throw new Error('http ' + r.status);
      var noBanco = {}, novos = 0;
      r.json.forEach(function (x) {
        var d = x && x.document;
        if (!d || typeof d.name !== 'string') return;
        var id = d.name.split('/').pop();
        if (atendendo[id]) return;
        var v = {};
        Object.keys(d.fields || {}).forEach(function (k) { v[k] = deFs(d.fields[k]); });
        var t = new Date(v.criadoEm).getTime(), mesa = typeof v.mesa === 'string' ? v.mesa : '';
        if (isNaN(t) || !(mesa === 'Balcão' || (/^\d{1,2}$/.test(mesa) && Number(mesa) >= 1))) { marcarNaNuvem(id, 'invalido', 'chamados'); return; }
        if (Date.now() - t > 2 * 3600000) { marcarNaNuvem(id, 'expirado', 'chamados'); return; }
        noBanco[id] = true;
        if (!chamadosAbertos[id]) {
          chamadosAbertos[id] = { id: id, mesa: mesa, nome: typeof v.nome === 'string' ? v.nome.slice(0, 40) : '', hora: new Date(Math.min(t, Date.now())).toISOString() };
          novos += 1;
        }
      });
      Object.keys(chamadosAbertos).forEach(function (id) { if (!noBanco[id]) delete chamadosAbertos[id]; }); // atendido em outro aparelho
      desenharChamados();
      if (novos) somChamado();
      return novos;
    }).catch(function () { return 0; })
      .then(function (n) { buscandoChamados = false; return n; });
  }

  // ---------- lista de pedidos ----------
  function achar(id) { return pedidos.find(function (p) { return p.id === id; }); }
  // cancelar: o pedido não é apagado, fica marcado como "cancelado" (e no Firestore também)
  function cancelar(id) {
    var p = achar(id); if (!p || p.status !== 'aberto') return;
    p.status = 'cancelado'; p.canceladoEm = new Date().toISOString(); p.novo = false;
    guardarPedidos(); desenharPedidos();
    if (p.daNuvem) marcarNaNuvem(p.id, 'cancelado');
  }
  var cancelandoId = '', cancelandoItens = false;
  // cancelar item: os itens marcados (caixinhas) saem da conta: ficam riscados na lista, sem ser apagados, e o total diminui.
  // Se todos os itens forem cancelados, a comanda inteira vira "cancelada". Só neste notebook (o Firestore não muda).
  function cancelarItens(id) {
    var p = achar(id); if (!p || p.status !== 'aberto') return;
    var marc = selecionadas(p);
    if (!marc.length) return;
    p.canc = p.canc || {};
    marc.forEach(function (u) { p.canc[u.chave] = true; });
    delete selecao[p.id];
    if (unidades(p).every(function (u) { return canceladaItem(p, u.chave); })) { cancelar(id); return; }
    guardarPedidos(); desenharPedidos();
  }
  function pedirCancelarItens(p) {
    var marc = selecionadas(p);
    if (!marc.length) { avisar('Marque o item que quer cancelar.', true); return; }
    var soma = marc.reduce(function (t, u) { return t + u.linha.centavos; }, 0);
    cancelandoId = p.id; cancelandoItens = true;
    $('cancelar-titulo').textContent = marc.length === 1 ? 'Cancelar este item?' : 'Cancelar estes ' + marc.length + ' itens?';
    $('cancelar-texto').textContent = rotuloMesa(p.mesa) + ': ' + marc.map(function (u) { return nomeLinha(u.linha); }).join(', ') + ' · ' + dinheiro(soma);
    $('cancelar-aviso').hidden = true;
    $('cancelar-nota').textContent = 'O item fica riscado na lista, sem ser apagado, e sai do total.';
    $('cancelar-sim').textContent = 'Cancelar ' + (marc.length === 1 ? 'item' : 'itens');
    if (!$('cancelar').open) $('cancelar').showModal();
  }
  function pedirCancelar(p) {
    cancelandoId = p.id; cancelandoItens = false;
    $('cancelar-titulo').textContent = 'Cancelar esta comanda?';
    $('cancelar-nota').textContent = 'O pedido fica marcado como cancelado na lista, sem ser apagado.';
    $('cancelar-sim').textContent = 'Cancelar comanda';
    $('cancelar-texto').textContent = rotuloMesa(p.mesa) + (p.nome ? ' · ' + p.nome : '') + (p.numero ? ' · Pedido nº ' + p.numero : '') + ' · ' + dinheiro(totalVivo(p));
    var pagos = unidades(p).filter(function (u) { return pagoDe(p, u.chave); }).length;
    $('cancelar-aviso').hidden = !pagos;
    $('cancelar-aviso').textContent = pagos ? 'Atenção: já há ' + pagos + (pagos === 1 ? ' item' : ' itens') + ' com pagamento confirmado (' + dinheiro(valorPago(p)) + ').' : '';
    if (!$('cancelar').open) $('cancelar').showModal();
  }
  // pagamento por pessoa: uma linha por unidade (para itens iguais pagos por pessoas diferentes). A atendente marca os itens
  // de UMA pessoa, vê a soma, escolhe a forma (dinheiro, cartão crédito/débito ou Pix) e faz um único fechamento.
  var FORMAS = [['dinheiro', 'Dinheiro'], ['cartao', 'Cartão'], ['pix', 'Pix']];
  var TIPOS_CARTAO = [['credito', 'Crédito'], ['debito', 'Débito']];
  var ROTULO_FORMA = { dinheiro: 'Dinheiro', pix: 'Pix', credito: 'Cartão de crédito', debito: 'Cartão de débito' };
  var selecao = {};   // id do pedido -> { chaves: { '0-1': true }, forma: '', tipo: '' } (só na tela, ainda não é pagamento)
  function selDe(p) { return selecao[p.id] || (selecao[p.id] = { chaves: {}, forma: '', tipo: '' }); }
  function unidades(p) {
    var u = [];
    p.itens.forEach(function (l, i) { for (var k = 0; k < l.qtd; k++) u.push({ chave: i + '-' + k, linha: l, k: k }); });
    return u;
  }
  function canceladaItem(p, chave) { return !!(p.canc && p.canc[chave]); }
  function totalVivo(p) { return p.total - unidades(p).reduce(function (s, u) { return s + (canceladaItem(p, u.chave) ? u.linha.centavos : 0); }, 0); }
  function pagoDe(p, chave) { return !!(p.pag && p.pag[chave] && p.pag[chave].pago); }
  function valorPago(p) { return unidades(p).reduce(function (s, u) { return s + (pagoDe(p, u.chave) ? u.linha.centavos : 0); }, 0); }
  function selecionadas(p) { var s = selDe(p); return unidades(p).filter(function (u) { return s.chaves[u.chave] && !pagoDe(p, u.chave) && !canceladaItem(p, u.chave); }); }
  function marcarSelecao(p, chave, marcado) {
    var s = selDe(p);
    if (pagoDe(p, chave) || canceladaItem(p, chave)) return;
    if (marcado) s.chaves[chave] = true; else delete s.chaves[chave];
    desenharPedidos();
  }
  function escolherForma(p, forma) { var s = selDe(p); s.forma = forma; if (forma !== 'cartao') s.tipo = ''; desenharPedidos(); }
  function escolherTipo(p, tipo) { selDe(p).tipo = tipo; desenharPedidos(); }
  // fecha a conta da pessoa: os itens marcados ficam pagos, na forma escolhida, e entram na lista de fechamentos do pedido
  function fecharPessoa(p) {
    var s = selDe(p), marcadas = selecionadas(p);
    if (!marcadas.length) { avisar('Marque os itens que esta pessoa vai pagar.', true); return false; }
    if (!s.forma) { avisar('Escolha a forma: dinheiro, cartão ou Pix.', true); return false; }
    if (s.forma === 'cartao' && !s.tipo) { avisar('Escolha crédito ou débito.', true); return false; }
    var forma = s.forma === 'cartao' ? s.tipo : s.forma;
    var valor = marcadas.reduce(function (t, u) { return t + u.linha.centavos; }, 0);
    p.fechamentos = p.fechamentos || [];
    var n = p.fechamentos.reduce(function (m, f) { return Math.max(m, f.n); }, 0) + 1;
    p.pag = p.pag || {};
    marcadas.forEach(function (u) { p.pag[u.chave] = { pago: true, fech: n }; });
    p.fechamentos.push({ n: n, forma: forma, centavos: valor, chaves: marcadas.map(function (u) { return u.chave; }), em: new Date().toISOString() });
    delete selecao[p.id];
    guardarPedidos(); desenharPedidos();
    avisar('Pessoa ' + n + ': ' + dinheiro(valor) + ' · ' + ROTULO_FORMA[forma] + '.');
    return true;
  }
  function desfazerFechamento(p, n) {
    var f = (p.fechamentos || []).find(function (x) { return x.n === n; });
    if (!f) return;
    f.chaves.forEach(function (c) { if (p.pag) delete p.pag[c]; });
    p.fechamentos = p.fechamentos.filter(function (x) { return x.n !== n; });
    guardarPedidos(); desenharPedidos();
  }
  function entregar(id) {
    var p = achar(id); if (!p) return;
    p.status = 'entregue'; p.entregueEm = new Date().toISOString();
    guardarPedidos(); desenharPedidos();
    if (p.daNuvem) marcarNaNuvem(p.id, 'entregue');
  }
  function voltarParaAbertos(id) {
    var p = achar(id); if (!p) return;
    p.status = 'aberto'; p.entregueEm = '';
    guardarPedidos(); desenharPedidos();
    if (p.daNuvem) marcarNaNuvem(p.id, 'recebido');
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
    if ($('nome').value !== rascunho.nome) $('nome').value = rascunho.nome;
  }

  // painel: quem atende (garçom/garçonete) e o nome do cliente, para a atendente digitar ou corrigir; fica só neste notebook
  function campoId(rotulo, valor, onde, dica) {
    var c = el('input', { type: 'text', cls: 'id-campo', maxlength: '40', placeholder: dica, 'aria-label': rotulo, on: { input: function (e) { onde(e.target.value.slice(0, 40)); } } });
    c.value = valor || '';
    return el('label', { cls: 'id-linha' }, [el('span', { text: rotulo }), c]);
  }
  function identificacao(p) {
    return el('div', { cls: 'identifica' }, [
      campoId('Garçom(a)', p.garcom, function (v) { p.garcom = v; guardarPedidos(); }, 'quem atende'),
      campoId('Cliente', p.nome, function (v) { p.nome = v; guardarPedidos(); }, 'nome do cliente')
    ]);
  }

  // lista de pessoas que já fecharam a conta deste pedido (com "Desfazer" para corrigir engano)
  function blocoFechamentos(p) {
    if (!(p.fechamentos && p.fechamentos.length)) return null;
    return el('ul', { cls: 'fechados', 'aria-label': 'Contas fechadas' }, p.fechamentos.map(function (f) {
      return el('li', null, [
        el('span', { text: 'Pessoa ' + f.n + ' · ' + ROTULO_FORMA[f.forma] + ' · ' + dinheiro(f.centavos) }),
        el('button', { type: 'button', cls: 'desfazer', text: 'Desfazer', 'aria-label': 'Desfazer o fechamento da pessoa ' + f.n, on: { click: function () { desfazerFechamento(p, f.n); } } })
      ]);
    }));
  }
  // formas de pagamento: uma vez só, embaixo, para a soma dos itens marcados (uma pessoa por vez)
  function blocoFechar(p) {
    if (valorPago(p) >= totalVivo(p)) return null;
    var s = selDe(p), marcadas = selecionadas(p);
    var soma = marcadas.reduce(function (t, u) { return t + u.linha.centavos; }, 0);
    var formas = el('div', { cls: 'formas', role: 'group', 'aria-label': 'Forma de pagamento' }, FORMAS.map(function (f) {
      return el('button', { type: 'button', 'data-forma': f[0], 'aria-pressed': String(s.forma === f[0]), text: f[1], on: { click: function () { escolherForma(p, f[0]); } } });
    }));
    return el('div', { cls: 'fechamento' }, [
      el('div', { cls: 'sel-resumo', text: marcadas.length ? 'Marcados: ' + marcadas.length + (marcadas.length === 1 ? ' item' : ' itens') + ' · ' + dinheiro(soma) : 'Marque os itens de uma pessoa para fechar a conta dela.' }),
      formas,
      s.forma === 'cartao'
        ? el('div', { cls: 'formas', role: 'group', 'aria-label': 'Crédito ou débito' }, TIPOS_CARTAO.map(function (t) {
          return el('button', { type: 'button', 'data-tipo': t[0], 'aria-pressed': String(s.tipo === t[0]), text: t[1], on: { click: function () { escolherTipo(p, t[0]); } } });
        }))
        : null,
      // com Pix escolhido, o QR sai com a soma dos itens marcados (no lugar do antigo botão "Cobrar no Pix")
      s.forma === 'pix' && marcadas.length && PIX_OK
        ? el('button', { type: 'button', cls: 'secundario pix', text: 'Mostrar QR do Pix · ' + dinheiro(soma), on: { click: function () { abrirPix(p, soma); } } })
        : null,
      el('button', { type: 'button', cls: 'principal confirmar-pagamento', text: marcadas.length ? 'Fechar conta · ' + dinheiro(soma) : 'Fechar conta', 'aria-label': 'Fechar a conta desta pessoa', on: { click: function () { fecharPessoa(p); } } })
    ]);
  }

  function cartao(p) {
    var aberto = p.status === 'aberto', cancelado = p.status === 'cancelado';
    var lista = el('ul');
    if (CLIENTE || cancelado) {
      p.itens.forEach(function (l) {
        lista.appendChild(el('li', null, [
          el('span', { text: l.qtd + '× ' + nomeLinha(l) }),
          el('span', { text: dinheiro(l.centavos * l.qtd) })
        ]));
      });
    } else {
      // painel: uma linha por unidade, com a caixa na frente (marca quem vai pagar junto); a forma de pagamento fica embaixo do cartão
      unidades(p).forEach(function (u) {
        var g = (p.pag && p.pag[u.chave]) || {};
        var paga = !!g.pago, marcada = !!selDe(p).chaves[u.chave];
        var rot = '1× ' + nomeLinha(u.linha) + (u.linha.qtd > 1 ? ' (' + (u.k + 1) + ' de ' + u.linha.qtd + ')' : '');
        if (canceladaItem(p, u.chave)) {
          var morta = el('input', { type: 'checkbox', disabled: '', 'aria-label': 'Item cancelado: ' + rot });
          lista.appendChild(el('li', { cls: 'pg cancelada', 'data-item': u.chave }, [
            morta,
            el('span', { cls: 'nome-pg', text: rot }),
            el('span', { cls: 'preco-pg', text: dinheiro(u.linha.centavos) }),
            el('div', { cls: 'forma-paga', text: 'Item cancelado' })
          ]));
          return;
        }
        var fech = paga ? (p.fechamentos || []).find(function (x) { return x.n === g.fech; }) : null;
        var caixa = el('input', { type: 'checkbox', 'aria-label': (paga ? 'Já pago: ' : 'Marcar para pagar: ') + rot, on: { change: function (e) { marcarSelecao(p, u.chave, e.target.checked); } } });
        caixa.checked = paga || marcada;
        if (paga) caixa.disabled = true;
        lista.appendChild(el('li', { cls: 'pg' + (paga ? ' pago' : ''), 'data-item': u.chave }, [
          caixa,
          el('span', { cls: 'nome-pg', text: rot }),
          el('span', { cls: 'preco-pg', text: dinheiro(u.linha.centavos) }),
          fech ? el('div', { cls: 'forma-paga', text: 'Pessoa ' + fech.n + ' · ' + ROTULO_FORMA[fech.forma] }) : null
        ]));
      });
    }
    var pago = CLIENTE || cancelado ? 0 : valorPago(p);
    var marcaNovo = !!p.novo && !CLIENTE;
    var situacao = CLIENTE && p.nuvem
      ? { enviando: 'Enviando o pedido...', enviado: 'Pedido recebido pelo Bookafé.', falhou: 'Pedido NÃO enviado: sem internet ou o servidor não respondeu.' }[p.nuvem]
      : '';
    var art = el('article', { cls: 'cartao ' + (aberto ? 'aberto' : cancelado ? 'cancelado' : 'entregue') + (marcaNovo ? ' novo' : ''), 'data-id': p.id }, [
      el('div', { cls: 'cima' }, [
        el('span', { cls: 'mesa', text: rotuloMesa(p.mesa) }),
        p.numero ? el('span', { cls: 'numero', text: 'Pedido nº ' + p.numero }) : null,
        marcaNovo ? el('span', { cls: 'novo-etq', text: 'NOVO' }) : null,
        cancelado ? el('span', { cls: 'cancel-etq', text: 'CANCELADO' }) : null,
        el('span', { cls: 'hora', text: aberto ? hhmm(p.hora) + ' · ' + haQuanto(p.hora) : cancelado ? 'pedido ' + hhmm(p.hora) + ' · cancelado ' + hhmm(p.canceladoEm || p.hora) : 'pedido ' + hhmm(p.hora) + ' · entregue ' + hhmm(p.entregueEm || p.hora) })
      ]),
      CLIENTE || cancelado
        ? ((p.garcom || p.nome) ? el('div', { cls: 'nome-cli', text: [p.nome, p.garcom ? 'Garçom(a): ' + p.garcom : ''].filter(Boolean).join(' · ') }) : null)
        : identificacao(p),
      lista,
      p.obs ? el('div', { cls: 'nota', text: 'Obs.: ' + p.obs }) : null,
      el('div', { cls: 'soma' }, [el('span', { text: 'Total' }), el('span', { text: dinheiro(CLIENTE || cancelado ? p.total : totalVivo(p)) })]),
      pago ? el('div', { cls: 'pg-resumo', text: pago >= totalVivo(p) ? 'Tudo pago · ' + dinheiro(pago) : 'Pago ' + dinheiro(pago) + ' · Falta ' + dinheiro(totalVivo(p) - pago) }) : null,
      CLIENTE || cancelado ? null : blocoFechamentos(p),
      CLIENTE || cancelado ? null : blocoFechar(p),
      situacao ? el('div', { cls: 'nota situacao ' + p.nuvem, text: situacao }) : null,
      CLIENTE && p.nuvem === 'falhou'
        ? el('button', { type: 'button', cls: 'principal', text: 'Tentar enviar de novo', on: { click: function () { mandarParaNuvem(p); } } })
        : null,
      CLIENTE ? el('div', { cls: 'pagto-cli', text: 'Pagamento: pagar no caixa' }) : null,
      CLIENTE || cancelado
        ? null
        : aberto
        ? el('button', { type: 'button', cls: 'principal', text: 'Entregue', 'aria-label': 'Marcar como entregue: ' + rotuloMesa(p.mesa), on: { click: function () { entregar(p.id); } } })
        : el('button', { type: 'button', cls: 'secundario', text: 'Voltar para abertos', 'aria-label': 'Voltar para abertos: ' + rotuloMesa(p.mesa), on: { click: function () { voltarParaAbertos(p.id); } } }),
      aberto && !CLIENTE
        ? el('div', { cls: 'cancelar-duplo' }, [
          el('button', { type: 'button', cls: 'secundario cancelar-pedido', text: 'Cancelar comanda', 'aria-label': 'Cancelar a comanda toda: ' + rotuloMesa(p.mesa), on: { click: function () { pedirCancelar(p); } } }),
          el('button', { type: 'button', cls: 'secundario cancelar-item', text: 'Cancelar item', 'aria-label': 'Cancelar os itens marcados: ' + rotuloMesa(p.mesa), on: { click: function () { pedirCancelarItens(p); } } })
        ])
        : null
    ]);
    // tocar no cartão tira a marca "Novo"
    // (não em caixa ou botão: redesenhar a lista ali engole o toque)
    if (marcaNovo) art.addEventListener('click', function (e) { if (p.novo && !(e.target.closest && e.target.closest('input, button'))) { p.novo = false; guardarPedidos(); desenharPedidos(); } });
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
  function abrirPix(p, valor) {
    valor = valor || totalVivo(p);
    var codigo = PIX_OK ? window.PixQR.codigoPix(valor) : '';
    var matriz = codigo ? window.PixQR.matrizQR(codigo) : null;
    if (!matriz) { avisar('Não deu para montar o Pix deste pedido.', true); return; }
    codigoPixAtual = codigo;
    $('pix-titulo').textContent = 'Pix · ' + rotuloMesa(p.mesa);
    $('pix-valor').textContent = dinheiro(valor);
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
    var cancelados = lista.filter(function (p) { return p.status === 'cancelado'; })
      .sort(function (a, b) { return new Date(b.canceladoEm || b.hora) - new Date(a.canceladoEm || a.hora); }); // último cancelado primeiro
    var ca = $('abertos'), ce = $('entregues'), cc = $('cancelados');
    ca.textContent = ''; ce.textContent = ''; cc.textContent = '';
    abertos.forEach(function (p) { ca.appendChild(cartao(p)); });
    entregues.forEach(function (p) { ce.appendChild(cartao(p)); });
    cancelados.forEach(function (p) { cc.appendChild(cartao(p)); });
    $('sem-abertos').hidden = abertos.length > 0;
    $('sem-entregues').hidden = entregues.length > 0;
    $('sem-cancelados').hidden = cancelados.length > 0;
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
  $('nome').addEventListener('input', function () { rascunho.nome = $('nome').value.slice(0, 40); guardarRascunho(); });
  $('chamar-garcom').addEventListener('click', function () { if (CLIENTE) chamarGarcom(); });
  $('cancelar-nao').addEventListener('click', function () { $('cancelar').close(); });
  $('cancelar-sim').addEventListener('click', function () { var id = cancelandoId, itens = cancelandoItens; cancelandoId = ''; cancelandoItens = false; $('cancelar').close(); if (itens) cancelarItens(id); else cancelar(id); });
  $('enviar').addEventListener('click', function () {
    var p = enviar();
    if (!p) return;
    if (CLIENTE) {
      mandarParaNuvem(p);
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
  // (não redesenha enquanto a atendente digita garçom/nome, senão o campo perde o foco)
  setInterval(function () { if (!$('tela-pedidos').hidden && !(document.activeElement && document.activeElement.classList.contains('id-campo'))) desenharPedidos(); }, 30000);

  if (CLIENTE) {
    document.body.classList.add('cliente');
    $('enviar').textContent = 'Enviar pedido';
    $('titulo-abertos').textContent = 'Seus pedidos';
    $('sem-abertos').textContent = 'Nenhum pedido enviado ainda.';
  }
  carregar();
  desenharCardapio();
  desenharTudo();

  // confirmação do pedido no celular do cliente
  $('recebido-ok').addEventListener('click', function () { $('recebido').close(); });
  // painel do atendente com os pedidos pela internet ligados: só abre depois do login (a busca de 3 em 3 s começa nele)
  if (NUVEM && !CLIENTE) iniciarPainel();
  if (TESTE) {
    window.__nuvem = {
      ligada: !!NUVEM, buscar: buscarDaNuvem, buscarChamados: buscarChamados, chamados: function () { return chamadosAbertos; }, sons: function () { return sonsTocados; },
      pedidos: function () { return pedidos; }, vistos: function () { return vistos; },
      entregar: entregar, limparEntregues: limparEntregues, sessao: function () { return sessao; }, zerarPedidos: function () { pedidos = []; vistos = []; localStorage.removeItem(CH_VISTOS); guardarPedidos(); desenharTudo(); }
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

      cartoes[0].querySelector('button[aria-label^="Marcar como entregue"]').click();
      ok('entregue sai dos abertos', $('abertos').children.length === 1 && $('entregues').children.length === 1 && $('conta-abertos').textContent === '1' && guardado().filter(function (p) { return p.status === 'entregue'; }).length === 1);
      $('entregues').querySelector('button.secundario').click();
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
      var tipado = paraFs({ a: [1, 'x', { b: true }], c: 2450 });
      ok('Firestore: valores de ida e volta (texto, número, lista, mapa)', JSON.stringify(deFs(tipado)) === JSON.stringify({ a: [1, 'x', { b: true }], c: 2450 }) && tipado.mapValue.fields.c.integerValue === '2450');
      ok('Sem WhatsApp: nenhum botão nem texto de WhatsApp na tela', typeof window.abrirWhatsApp === 'undefined' && document.body.innerHTML.toLowerCase().indexOf('whatsapp') === -1);
      var mq = PQ.matrizQR(PQ.codigoPix(3450));
      ok('Pix: QR Code de 49 x 49 com os três cantos', mq && mq.length === 49 && mq.every(function (l) { return l.length === 49; }) && mq[3][3] && mq[3][45] && mq[45][3] && !mq[1][1] && mq[0][0] && !mq[7][7] && mq[41][8]);
      var cartaoP3 = function () { return $('abertos').querySelector('[data-id="' + p3.id + '"]'); };
      var semBotaoPix = !cartaoP3().querySelector('.pix');
      [].slice.call(cartaoP3().querySelectorAll('li.pg input:not(:disabled)')).forEach(function (c) { if (!c.checked) c.click(); });
      cartaoP3().querySelector('[data-forma="pix"]').click();
      var botaoPix = cartaoP3().querySelector('.pix');
      if (botaoPix) botaoPix.click();
      ok('Pix: sem botão "Cobrar no Pix" solto; com Pix escolhido o botão do QR abre a janela com valor, recebedor e QR Code', semBotaoPix && !!botaoPix && $('pix').open && $('pix-valor').textContent === dinheiro(p3.total) && $('pix-titulo').textContent === 'Pix · Mesa 2' && $('pix-quem').textContent === 'BOMFIM GARCIA LTDA · CNPJ 18.716.420/0001-34' && $('pix-qr').querySelector('svg path') !== null && codigoPixAtual === PQ.codigoPix(p3.total));
      $('pix-fechar').click();
      ok('Pix: fechar volta para a lista sem mexer no pedido', !$('pix').open && achar(p3.id).status === 'aberto' && guardado().length === pedidos.length);

      // pagamento por pessoa e cancelar pedido (painel)
      botaoItem('Ice Ninho', '').click(); botaoItem('Ice Ninho', '').click(); botaoItem('Ice Ninho', '').click(); botaoMesa('6').click();
      var p5 = enviar();
      var cartao5 = '#abertos [data-id="' + p5.id + '"]';
      ok('pagamento: 3 unidades iguais viram 3 linhas, só com a caixa (a forma de pagamento não fica em cada item)', unidades(p5).length === 3 && document.querySelectorAll(cartao5 + ' li.pg').length === 3 &&
        Array.prototype.every.call(document.querySelectorAll(cartao5 + ' li.pg'), function (li) { return li.querySelector('input[type="checkbox"]') && li.querySelectorAll('button').length === 0; }));
      ok('pagamento: Dinheiro / Cartão / Pix aparecem uma vez só, embaixo do cartão', document.querySelectorAll(cartao5 + ' .fechamento [data-forma]').length === 3 &&
        Array.prototype.map.call(document.querySelectorAll(cartao5 + ' .fechamento [data-forma]'), function (b) { return b.textContent; }).join() === 'Dinheiro,Cartão,Pix');
      marcarSelecao(p5, '0-1', true); marcarSelecao(p5, '0-2', true);
      ok('pagamento: marcar itens soma o valor da pessoa', /Marcados: 2 itens · R\$ 30,00/.test(document.querySelector(cartao5 + ' .sel-resumo').textContent) && /Fechar conta · R\$ 30,00/.test(document.querySelector(cartao5 + ' .confirmar-pagamento').textContent));
      ok('pagamento: fechar sem escolher a forma é barrado', fecharPessoa(p5) === false && /Escolha a forma/.test($('aviso').textContent) && valorPago(p5) === 0);
      escolherForma(p5, 'cartao');
      ok('pagamento: Cartão pede crédito ou débito', document.querySelectorAll(cartao5 + ' [data-tipo]').length === 2 && fecharPessoa(p5) === false && /crédito ou débito/.test($('aviso').textContent) && valorPago(p5) === 0);
      escolherTipo(p5, 'credito');
      ok('pagamento: fechar a pessoa 1 (cartão de crédito) paga só os itens marcados', fecharPessoa(p5) === true && pagoDe(p5, '0-1') && pagoDe(p5, '0-2') && !pagoDe(p5, '0-0') && valorPago(p5) === 3000 &&
        p5.fechamentos.length === 1 && p5.fechamentos[0].forma === 'credito' && p5.fechamentos[0].centavos === 3000);
      ok('pagamento: resumo "Pago / Falta", fechamento listado e item pago travado na tela', /Pago R\$ 30,00 · Falta R\$ 15,00/.test(document.querySelector(cartao5 + ' .pg-resumo').textContent) &&
        /Pessoa 1 · Cartão de crédito · R\$ 30,00/.test(document.querySelector(cartao5 + ' .fechados').textContent) && document.querySelectorAll(cartao5 + ' li.pg.pago input:disabled').length === 2 &&
        guardado().some(function (x) { return x.id === p5.id && x.fechamentos && x.fechamentos[0].forma === 'credito'; }));
      marcarSelecao(p5, '0-0', true); escolherForma(p5, 'pix');
      ok('pagamento: pessoa 2 em Pix fecha o que falta e o pedido fica "Tudo pago"', fecharPessoa(p5) === true && valorPago(p5) === 4500 && /Tudo pago/.test(document.querySelector(cartao5 + ' .pg-resumo').textContent) && !document.querySelector(cartao5 + ' .fechamento'));
      desfazerFechamento(p5, 2);
      ok('pagamento: "Desfazer" volta o item da pessoa 2 para em aberto', !pagoDe(p5, '0-0') && valorPago(p5) === 3000 && p5.fechamentos.length === 1 && !!document.querySelector(cartao5 + ' .fechamento'));
      document.querySelector(cartao5 + ' .cancelar-pedido').click();
      ok('cancelar: abre a janela de confirmação e avisa dos itens já pagos', $('cancelar').open && !$('cancelar-aviso').hidden && /2 itens/.test($('cancelar-aviso').textContent));
      $('cancelar-nao').click();
      ok('cancelar: "Voltar" não muda o pedido', !$('cancelar').open && achar(p5.id).status === 'aberto');
      document.querySelector(cartao5 + ' .cancelar-pedido').click(); $('cancelar-sim').click();
      ok('cancelar: confirmado, vai para Cancelados com a marca e continua guardado (não é apagado)', achar(p5.id).status === 'cancelado' && !!achar(p5.id).canceladoEm && !document.querySelector(cartao5) &&
        $('cancelados').querySelector('[data-id="' + p5.id + '"] .cancel-etq') !== null && guardado().some(function (x) { return x.id === p5.id && x.status === 'cancelado'; }) && $('sem-cancelados').hidden);
      limparEntregues();
      ok('cancelar: "Limpar entregues" não apaga o cancelado', !!achar(p5.id));

      // cancelar item (painel): só os itens marcados saem da conta; a comanda continua aberta
      botaoItem('Ice Ninho', '').click(); botaoItem('Ice Ninho', '').click(); botaoItem('Ice Ninho', '').click(); botaoMesa('7').click();
      var p7 = enviar();
      var cartao7 = '#abertos [data-id="' + p7.id + '"]';
      ok('cancelar item: cada cartão aberto tem dois botões, Cancelar comanda e Cancelar item', !!document.querySelector(cartao7 + ' .cancelar-duplo .cancelar-pedido') && !!document.querySelector(cartao7 + ' .cancelar-duplo .cancelar-item'));
      document.querySelector(cartao7 + ' .cancelar-item').click();
      ok('cancelar item: sem item marcado pede para marcar e não abre a janela', !$('cancelar').open && /Marque o item/.test($('aviso').textContent));
      marcarSelecao(p7, '0-0', true);
      document.querySelector(cartao7 + ' .cancelar-item').click();
      ok('cancelar item: com um item marcado pede confirmação', $('cancelar').open && $('cancelar-titulo').textContent === 'Cancelar este item?' && /Ice Ninho/.test($('cancelar-texto').textContent) && $('cancelar-sim').textContent === 'Cancelar item');
      $('cancelar-nao').click();
      ok('cancelar item: "Voltar" não cancela nada', !p7.canc && totalVivo(p7) === 4500);
      document.querySelector(cartao7 + ' .cancelar-item').click(); $('cancelar-sim').click();
      ok('cancelar item: confirmado, o item fica riscado e o total cai para R$ 30,00; a comanda continua aberta', canceladaItem(p7, '0-0') && p7.status === 'aberto' && totalVivo(p7) === 3000 &&
        document.querySelectorAll(cartao7 + ' li.pg.cancelada').length === 1 && /30,00/.test(document.querySelector(cartao7 + ' .soma').textContent) && guardado().some(function (x) { return x.id === p7.id && x.canc && x.canc['0-0']; }));
      marcarSelecao(p7, '0-0', true);
      ok('cancelar item: item cancelado não pode ser marcado de novo', selecionadas(p7).length === 0);
      marcarSelecao(p7, '0-1', true); escolherForma(p7, 'dinheiro'); fecharPessoa(p7);
      marcarSelecao(p7, '0-2', true); escolherForma(p7, 'pix'); fecharPessoa(p7);
      ok('cancelar item: o resumo usa o total sem o item cancelado ("Tudo pago · R$ 30,00")', /Tudo pago · R\$ 30,00/.test(document.querySelector(cartao7 + ' .pg-resumo').textContent) && !document.querySelector(cartao7 + ' .fechamento'));
      desfazerFechamento(p7, 2); marcarSelecao(p7, '0-2', true);
      document.querySelector(cartao7 + ' .cancelar-item').click(); $('cancelar-sim').click();
      desfazerFechamento(p7, 1); marcarSelecao(p7, '0-1', true);
      document.querySelector(cartao7 + ' .cancelar-item').click(); $('cancelar-sim').click();
      ok('cancelar item: cancelando todos os itens a comanda inteira vira Cancelada', p7.status === 'cancelado' && $('cancelados').querySelector('[data-id="' + p7.id + '"] .cancel-etq') !== null);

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
      { id: 'ex1', mesa: '3', nome: 'Marina', hora: new Date(agora - 7 * 60000).toISOString(), itens: [{ nome: 'Ice Ninho', tam: '', centavos: 1500, qtd: 2 }, { nome: 'Café coado', tam: 'G', centavos: 450, qtd: 1 }], obs: 'sem açúcar no café', total: 3450, status: 'aberto', entregueEm: '', pag: { '0-0': { pago: true, fech: 1 } }, fechamentos: [{ n: 1, forma: 'pix', centavos: 1500, chaves: ['0-0'], em: new Date(agora - 3 * 60000).toISOString() }] },
      { id: 'ex2', mesa: 'Balcão', hora: new Date(agora - 2 * 60000).toISOString(), itens: [{ nome: 'Cappuccino Bookafé', tam: 'G', centavos: 1650, qtd: 1 }], obs: '', total: 1650, status: 'aberto', entregueEm: '' },
      { id: 'ex3', mesa: '8', hora: new Date(agora - 30 * 60000).toISOString(), itens: [{ nome: 'Mocha', tam: 'G', centavos: 1050, qtd: 2 }], obs: '', total: 2100, status: 'entregue', entregueEm: new Date(agora - 20 * 60000).toISOString() },
      { id: 'ex4', mesa: '2', nome: 'Paulo', hora: new Date(agora - 50 * 60000).toISOString(), itens: [{ nome: 'Vitamina', tam: '', centavos: 1200, qtd: 1 }], obs: '', total: 1200, status: 'cancelado', entregueEm: '', canceladoEm: new Date(agora - 45 * 60000).toISOString() }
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
