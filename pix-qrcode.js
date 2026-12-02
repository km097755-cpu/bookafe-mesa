// Código Pix (BR Code estático do Banco Central) e o desenho do QR Code.
// Tudo feito aqui dentro: não usa internet nem biblioteca de fora.
// Os dados do recebedor vêm de pix-dados.js (window.PIX).
(function () {
  'use strict';

  // ---------- código Pix ("copia e cola") ----------
  function campo(id, valor) { return id + (valor.length < 10 ? '0' : '') + valor.length + valor; }

  // CRC16-CCITT (polinômio 0x1021, começa em 0xFFFF): o verificador do fim do código Pix
  function crc16(texto) {
    var crc = 0xFFFF;
    for (var i = 0; i < texto.length; i++) {
      crc ^= texto.charCodeAt(i) << 8;
      for (var b = 0; b < 8; b++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
    }
    return crc;
  }

  function cnpjValido(c) {
    if (!/^\d{14}$/.test(c) || /^(\d)\1{13}$/.test(c)) return false;
    function digito(n) {
      var soma = 0, peso = n - 7;
      for (var i = 0; i < n; i++) { soma += Number(c[i]) * peso; peso = peso === 2 ? 9 : peso - 1; }
      var r = soma % 11;
      return r < 2 ? 0 : 11 - r;
    }
    return digito(12) === Number(c[12]) && digito(13) === Number(c[13]);
  }
  function cnpjFormatado(c) { return c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5'); }

  // Os dados do recebedor só valem se estiverem completos e dentro do padrão
  function dadosValidos(d) {
    return !!d && cnpjValido(String(d.chave || '')) &&
      /^[A-Z0-9 ]{1,25}$/.test(String(d.nome || '')) && /^[A-Z ]{1,15}$/.test(String(d.cidade || ''));
  }

  // centavos inteiros maiores que zero, ou null para o cliente digitar o valor no app do banco
  // (usado no cardápio de fora, que não soma o pedido); devolve '' se não der para cobrar
  function codigoPix(centavos, dados) {
    var d = dados || window.PIX;
    var aberto = centavos === null;
    if (!dadosValidos(d) || (!aberto && (!Number.isInteger(centavos) || centavos <= 0 || centavos > 99999999))) return '';
    var semCrc =
      campo('00', '01') +                                               // versão do padrão
      campo('26', campo('00', 'br.gov.bcb.pix') + campo('01', d.chave)) + // a chave Pix
      campo('52', '0000') +                                             // categoria (não informada)
      campo('53', '986') +                                              // moeda: real
      (aberto ? '' : campo('54', (centavos / 100).toFixed(2))) +        // valor
      campo('58', 'BR') +
      campo('59', d.nome) +
      campo('60', d.cidade) +
      campo('62', campo('05', '***')) +                                 // sem identificador
      '6304';
    return semCrc + ('000' + crc16(semCrc).toString(16).toUpperCase()).slice(-4);
  }

  // ---------- QR Code (modo byte, correção de erros M, versões 1 a 12) ----------
  // por versão: [bytes de correção por bloco, blocos do grupo 1, dados por bloco do grupo 1, blocos do grupo 2]
  // (o bloco do grupo 2 tem sempre 1 byte de dados a mais)
  var BLOCOS = [null, [10, 1, 16, 0], [16, 1, 28, 0], [26, 1, 44, 0], [18, 2, 32, 0], [24, 2, 43, 0], [16, 4, 27, 0],
    [18, 4, 31, 0], [22, 2, 38, 2], [22, 3, 36, 2], [26, 4, 43, 1], [30, 1, 50, 4], [22, 6, 36, 2]];
  var ALINHA = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54], [6, 32, 58]];

  function vezes(x, y) { // multiplicação no corpo GF(256), polinômio 0x11D
    var z = 0;
    for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; }
    return z;
  }
  function divisorRS(grau) {
    var r = [], i, j, raiz = 1;
    for (i = 0; i < grau - 1; i++) r.push(0);
    r.push(1);
    for (i = 0; i < grau; i++) {
      for (j = 0; j < r.length; j++) { r[j] = vezes(r[j], raiz); if (j + 1 < r.length) r[j] ^= r[j + 1]; }
      raiz = vezes(raiz, 2);
    }
    return r;
  }
  function restoRS(dados, divisor) {
    var r = divisor.map(function () { return 0; });
    dados.forEach(function (b) {
      var fator = b ^ r.shift();
      r.push(0);
      divisor.forEach(function (c, i) { r[i] ^= vezes(c, fator); });
    });
    return r;
  }

  function bytesDe(texto) {
    if (typeof TextEncoder !== 'undefined') return Array.prototype.slice.call(new TextEncoder().encode(texto));
    return unescape(encodeURIComponent(texto)).split('').map(function (ch) { return ch.charCodeAt(0); });
  }

  // texto -> matriz de true (escuro) e false (claro); null se o texto não couber
  function matrizQR(texto) {
    var bytes = bytesDe(texto), ver, info, nDados = 0;
    for (ver = 1; ver <= 12; ver++) {
      info = BLOCOS[ver];
      nDados = info[1] * info[2] + info[3] * (info[2] + 1);
      if (bytes.length * 8 + 4 + (ver < 10 ? 8 : 16) <= nDados * 8) break;
    }
    if (ver > 12) return null;

    // fila de bits: modo byte, quantidade, os bytes, fim e enchimento
    var bits = [];
    function poe(valor, n) { for (var i = n - 1; i >= 0; i--) bits.push((valor >>> i) & 1); }
    poe(4, 4); poe(bytes.length, ver < 10 ? 8 : 16);
    bytes.forEach(function (b) { poe(b, 8); });
    poe(0, Math.min(4, nDados * 8 - bits.length));
    poe(0, (8 - bits.length % 8) % 8);
    for (var enche = 0xEC; bits.length < nDados * 8; enche ^= 0xEC ^ 0x11) poe(enche, 8);
    var dados = [];
    for (var i = 0; i < bits.length; i += 8) { var v = 0; for (var k = 0; k < 8; k++) v = (v << 1) | bits[i + k]; dados.push(v); }

    // separa em blocos, calcula a correção de cada um e entrelaça
    var divisor = divisorRS(info[0]), blocos = [], pos = 0;
    for (var b = 0; b < info[1] + info[3]; b++) {
      var tam = info[2] + (b < info[1] ? 0 : 1), pedaco = dados.slice(pos, pos + tam);
      pos += tam;
      blocos.push({ dados: pedaco, corr: restoRS(pedaco, divisor) });
    }
    var tudo = [];
    for (i = 0; i <= info[2]; i++) blocos.forEach(function (bl) { if (i < bl.dados.length) tudo.push(bl.dados[i]); });
    for (i = 0; i < info[0]; i++) blocos.forEach(function (bl) { tudo.push(bl.corr[i]); });

    // matriz e as partes fixas
    var n = ver * 4 + 17, m = [], fixo = [], x, y;
    for (y = 0; y < n; y++) { m.push([]); fixo.push([]); for (x = 0; x < n; x++) { m[y].push(false); fixo[y].push(false); } }
    function fixa(x, y, escuro) { m[y][x] = !!escuro; fixo[y][x] = true; }
    for (i = 0; i < n; i++) { fixa(6, i, i % 2 === 0); fixa(i, 6, i % 2 === 0); }      // linhas de tempo
    [[3, 3], [n - 4, 3], [3, n - 4]].forEach(function (c) {                             // três cantos
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var d = Math.max(Math.abs(dx), Math.abs(dy)), xx = c[0] + dx, yy = c[1] + dy;
        if (xx >= 0 && xx < n && yy >= 0 && yy < n) fixa(xx, yy, d !== 2 && d !== 4);
      }
    });
    var al = ALINHA[ver];                                                              // quadradinhos de alinhamento
    al.forEach(function (ay, ia) {
      al.forEach(function (ax, ja) {
        var ult = al.length - 1;
        if ((ia === 0 && ja === 0) || (ia === 0 && ja === ult) || (ia === ult && ja === 0)) return;
        for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) fixa(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      });
    });
    function formato(mascara) {                                                        // nível M = 0, mais a máscara
      var dado = mascara, resto = dado, j;
      for (j = 0; j < 10; j++) resto = (resto << 1) ^ ((resto >>> 9) * 0x537);
      var f = ((dado << 10) | resto) ^ 0x5412;
      function bit(j) { return ((f >>> j) & 1) === 1; }
      for (j = 0; j <= 5; j++) fixa(8, j, bit(j));
      fixa(8, 7, bit(6)); fixa(8, 8, bit(7)); fixa(7, 8, bit(8));
      for (j = 9; j < 15; j++) fixa(14 - j, 8, bit(j));
      for (j = 0; j < 8; j++) fixa(n - 1 - j, 8, bit(j));
      for (j = 8; j < 15; j++) fixa(8, n - 15 + j, bit(j));
      fixa(8, n - 8, true);
    }
    formato(0); // reserva o lugar; o valor certo entra depois de escolher a máscara
    if (ver >= 7) {                                                                    // número da versão
      var resto = ver;
      for (i = 0; i < 12; i++) resto = (resto << 1) ^ ((resto >>> 11) * 0x1F25);
      var vb = (ver << 12) | resto;
      for (i = 0; i < 18; i++) {
        var escuro = ((vb >>> i) & 1) === 1, a = n - 11 + i % 3, c2 = Math.floor(i / 3);
        fixa(a, c2, escuro); fixa(c2, a, escuro);
      }
    }

    // os dados, em zigue-zague de baixo para cima a partir do canto direito
    var q = 0;
    for (var dir = n - 1; dir >= 1; dir -= 2) {
      if (dir === 6) dir = 5;
      for (var vert = 0; vert < n; vert++) {
        for (var j = 0; j < 2; j++) {
          x = dir - j;
          y = ((dir + 1) & 2) === 0 ? n - 1 - vert : vert;
          if (!fixo[y][x] && q < tudo.length * 8) { m[y][x] = ((tudo[q >>> 3] >>> (7 - (q & 7))) & 1) === 1; q++; }
        }
      }
    }

    // máscara: testa as 8 e fica com a que deixa o desenho mais fácil de ler
    function inverte(x, y, k) {
      switch (k) {
        case 0: return (x + y) % 2 === 0;
        case 1: return y % 2 === 0;
        case 2: return x % 3 === 0;
        case 3: return (x + y) % 3 === 0;
        case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
        case 5: return x * y % 2 + x * y % 3 === 0;
        case 6: return (x * y % 2 + x * y % 3) % 2 === 0;
        default: return ((x + y) % 2 + x * y % 3) % 2 === 0;
      }
    }
    function mascarar(k) { for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (!fixo[y][x] && inverte(x, y, k)) m[y][x] = !m[y][x]; }
    function multa() {
      var total = 0, x, y, escuros = 0;
      function fila(pega) {
        var t = 0, cor = null, seguidos = 0, hist = '';
        for (var i = 0; i < n; i++) {
          var c = pega(i);
          hist += c ? '1' : '0';
          if (c === cor) { seguidos++; if (seguidos === 5) t += 3; else if (seguidos > 5) t += 1; }
          else { cor = c; seguidos = 1; }
        }
        for (i = 0; i + 11 <= n; i++) { var p = hist.substr(i, 11); if (p === '10111010000' || p === '00001011101') t += 40; }
        return t;
      }
      for (y = 0; y < n; y++) total += fila(function (i) { return m[y][i]; });
      for (x = 0; x < n; x++) total += fila(function (i) { return m[i][x]; });
      for (y = 0; y < n - 1; y++) for (x = 0; x < n - 1; x++) {
        var c = m[y][x];
        if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) total += 3;
      }
      for (y = 0; y < n; y++) for (x = 0; x < n; x++) if (m[y][x]) escuros++;
      return total + Math.floor(Math.abs(escuros * 20 - n * n * 10) / (n * n)) * 10;
    }
    var melhor = 0, menor = Infinity;
    for (var k2 = 0; k2 < 8; k2++) {
      mascarar(k2); formato(k2);
      var p = multa();
      if (p < menor) { menor = p; melhor = k2; }
      mascarar(k2); // desfaz
    }
    mascarar(melhor); formato(melhor);
    return m;
  }

  window.PixQR = {
    codigoPix: codigoPix, matrizQR: matrizQR, crc16: crc16,
    cnpjValido: cnpjValido, cnpjFormatado: cnpjFormatado, dadosValidos: dadosValidos
  };
})();
