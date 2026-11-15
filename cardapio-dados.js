// Cardápio de DENTRO do Bookafé (pedido na mesa). Separado do cardápio de fora (site público).
// Fonte dos itens e preços: PDF Cardapio_Bookafe_A4 (2026-11-11).
// Preço em centavos. tam "" = preço único.
window.CARDAPIO = [
  { grupo: 'Ices', itens: [
    { nome: 'Ice Coffee', desc: 'Café, leite e gelo batidos.', precos: [{ tam: '', centavos: 1500 }] },
    { nome: 'Ice Cappuccino', desc: 'Cappuccino batido com gelo, cremoso.', precos: [{ tam: '', centavos: 1500 }] },
    { nome: 'Ice Chocolate', desc: 'Chocolate cremoso batido com gelo.', precos: [{ tam: '', centavos: 1500 }] },
    { nome: 'Ice Morango', desc: 'Sabor morango, cremoso e refrescante.', precos: [{ tam: '', centavos: 1500 }] },
    { nome: 'Ice Ninho', desc: 'Leite Ninho batido, doce e cremoso.', precos: [{ tam: '', centavos: 1500 }] },
    { nome: 'Ice Bombom', desc: 'Cremoso, com sabor de bombom.', precos: [{ tam: '', centavos: 1500 }] },
    { nome: 'Ice Maracujá', desc: 'Sabor maracujá, refrescante.', precos: [{ tam: '', centavos: 1500 }] },
    { nome: 'Ice Ovomaltine', desc: 'Cremoso, com Ovomaltine.', precos: [{ tam: '', centavos: 1500 }] },
    { nome: 'Ice Nutella', desc: 'Cremoso, com creme de Nutella.', precos: [{ tam: '', centavos: 1600 }] },
    { nome: 'Ice Bookmaline', desc: 'Especialidade da casa.', precos: [{ tam: '', centavos: 1690 }] }
  ] },
  { grupo: 'Adicionais', itens: [
    { nome: 'Chantilly', desc: 'Para dar o toque final no Ice.', precos: [{ tam: '', centavos: 400 }] },
    { nome: 'Raspas de chocolate', desc: 'Para dar o toque final no Ice.', precos: [{ tam: '', centavos: 200 }] }
  ] },
  { grupo: 'Para completar', itens: [
    { nome: 'Vitamina', desc: 'Batida na hora.', precos: [{ tam: '', centavos: 1490 }] },
    { nome: 'Affogato', desc: 'Sorvete com café espresso quente por cima.', precos: [{ tam: '', centavos: 1490 }] },
    { nome: 'Salada de frutas com suco', desc: 'Frutas frescas com suco.', precos: [{ tam: '', centavos: 1550 }] },
    { nome: 'Salada de frutas com sorvete', desc: 'Frutas frescas com sorvete.', precos: [{ tam: '', centavos: 1850 }] }
  ] },
  { grupo: 'Cafés', itens: [
    { nome: 'Café coado', desc: 'Passado na hora, no jeito tradicional.', precos: [{ tam: 'P', centavos: 350 }, { tam: 'G', centavos: 450 }] },
    { nome: 'Espresso', desc: 'Extração curta, intensa e encorpada.', precos: [{ tam: 'P', centavos: 590 }, { tam: 'G', centavos: 850 }] },
    { nome: 'Espresso Nutella', desc: 'Espresso com creme de Nutella.', precos: [{ tam: 'G', centavos: 1150 }] },
    { nome: 'Café com leite', desc: 'Café com leite quente.', precos: [{ tam: 'G', centavos: 950 }] }
  ] },
  { grupo: 'Cappuccinos', itens: [
    { nome: 'Cappuccino', desc: 'Espresso, leite vaporizado e espuma cremosa.', precos: [{ tam: 'P', centavos: 650 }, { tam: 'G', centavos: 950 }] },
    { nome: 'Cappuccino Nutella', desc: 'Cappuccino cremoso com Nutella.', precos: [{ tam: 'G', centavos: 1490 }] },
    { nome: 'Cappuccino Bookafé', desc: 'Brigadeiro, chantilly e raspas de chocolate.', precos: [{ tam: 'G', centavos: 1650 }] }
  ] },
  { grupo: 'Chocolates', itens: [
    { nome: 'Chocolate quente', desc: 'Chocolate quente cremoso.', precos: [{ tam: 'P', centavos: 650 }, { tam: 'G', centavos: 950 }] },
    { nome: 'Chocolate Bookafé', desc: 'Nossa versão especial da casa.', precos: [{ tam: 'G', centavos: 1650 }] },
    { nome: 'Mocha', desc: 'Calda de chocolate, café espresso e leite vaporizado.', precos: [{ tam: 'G', centavos: 1050 }] }
  ] }
];
