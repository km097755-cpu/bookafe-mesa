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
  ] },
  { grupo: 'Lanches', itens: [
    { nome: 'Pão com manteiga na chapa', desc: 'Pão quentinho com manteiga, na chapa.', precos: [{ tam: '', centavos: 650 }] },
    { nome: 'Pão com requeijão', desc: 'Pão na chapa com requeijão.', precos: [{ tam: '', centavos: 1050 }] },
    { nome: 'Pão com queijo fresco', desc: 'Pão na chapa com queijo fresco.', precos: [{ tam: '', centavos: 1250 }] },
    { nome: 'Pão com ovo e muçarela', desc: 'Pão na chapa com ovo e muçarela.', precos: [{ tam: '', centavos: 1250 }] },
    { nome: 'Misto quente', desc: 'Presunto e queijo, na chapa.', precos: [{ tam: '', centavos: 1190 }] },
    { nome: 'Lanche natural', desc: 'Frango, ou presunto e queijo.', precos: [{ tam: '', centavos: 1190 }] },
    { nome: 'Lanche tudo', desc: 'Ovo, frango, presunto, queijo, alface e tomate.', precos: [{ tam: '', centavos: 1990 }] },
    { nome: 'Wrap salgado', desc: 'Presunto, muçarela, alface, cenoura, frango ou atum.', precos: [{ tam: '', centavos: 1850 }] }
  ] },
  { grupo: 'Salgados', itens: [
    { nome: 'Pão de queijo', desc: 'Assado na hora.', precos: [{ tam: 'P', centavos: 125 }, { tam: 'G', centavos: 300 }] },
    { nome: 'Pão de queijo recheado', desc: 'Nutella, presunto e queijo, requeijão, brigadeiro ou romeu e julieta.', precos: [{ tam: 'P', centavos: 350 }, { tam: 'G', centavos: 790 }] },
    { nome: 'Salgado assado', desc: 'Salgado assado.', precos: [{ tam: '', centavos: 950 }] },
    { nome: 'Croissant', desc: 'Recheado na hora: frango com catupiry, pizza ou presunto e queijo.', precos: [{ tam: '', centavos: 1390 }] },
    { nome: 'Tortinha', desc: 'Frango ou palmito.', precos: [{ tam: '', centavos: 950 }] },
    { nome: 'Mini pizza', desc: 'Frango com catupiry ou calabresa.', precos: [{ tam: '', centavos: 1090 }] }
  ] },
  { grupo: 'Tapiocas salgadas', itens: [
    { nome: 'Frango com catupiry', desc: 'Tapioca ou crepioca.', precos: [{ tam: '', centavos: 1650 }] },
    { nome: 'Frango com muçarela', desc: 'Tapioca ou crepioca.', precos: [{ tam: '', centavos: 1750 }] },
    { nome: 'Presunto e queijo', desc: 'Tapioca ou crepioca.', precos: [{ tam: '', centavos: 1500 }] },
    { nome: 'Pizza', desc: 'Muçarela, presunto, tomate e orégano.', precos: [{ tam: '', centavos: 1650 }] },
    { nome: 'Natural', desc: 'Queijo fresco, cenoura, tomate e alface.', precos: [{ tam: '', centavos: 1650 }] },
    { nome: '3 queijos', desc: 'Muçarela, queijo fresco e catupiry.', precos: [{ tam: '', centavos: 1750 }] },
    { nome: 'Crocante', desc: 'Queijo fresco assado.', precos: [{ tam: '', centavos: 1500 }] }
  ] },
  { grupo: 'Tapiocas doces', itens: [
    { nome: 'Nutella', desc: 'Tapioca com Nutella.', precos: [{ tam: '', centavos: 1750 }] },
    { nome: 'Coco com leite condensado', desc: 'Tapioca com coco e leite condensado.', precos: [{ tam: '', centavos: 1650 }] },
    { nome: 'Banana com canela', desc: 'Banana, canela e leite condensado.', precos: [{ tam: '', centavos: 1650 }] },
    { nome: 'Romeu e Julieta', desc: 'Goiabada com queijo.', precos: [{ tam: '', centavos: 1650 }] },
    { nome: 'Brigadeiro', desc: 'Tapioca com brigadeiro.', precos: [{ tam: '', centavos: 1650 }] },
    { nome: 'Prestígio', desc: 'Chocolate com coco.', precos: [{ tam: '', centavos: 1650 }] },
    { nome: 'Sonho de Valsa', desc: 'Tapioca com Sonho de Valsa.', precos: [{ tam: '', centavos: 1650 }] },
    { nome: 'Opcional morango', desc: 'Acrescente morango na sua tapioca.', precos: [{ tam: '', centavos: 490 }] }
  ] },
  // Crepes: PDF "cardápio de salgados para lanchonete" (2026-11-27).
  { grupo: 'Crepes salgados', itens: [
    { nome: 'Calabresa, mussarela e cebola', desc: 'Crepe francês salgado.', precos: [{ tam: '', centavos: 2190 }] },
    { nome: 'Pizza', desc: 'Presunto, queijo, tomate e orégano.', precos: [{ tam: '', centavos: 2190 }] },
    { nome: 'Frango e catupiry', desc: 'Crepe francês salgado.', precos: [{ tam: '', centavos: 2190 }] },
    { nome: 'Presunto e mussarela', desc: 'Crepe francês salgado.', precos: [{ tam: '', centavos: 2100 }] },
    { nome: 'Adicional rúcula', desc: 'Acrescente rúcula no seu crepe.', precos: [{ tam: '', centavos: 200 }] }
  ] },
  { grupo: 'Crepes doces', itens: [
    { nome: 'Nutella com morango', desc: 'Crepe francês doce.', precos: [{ tam: '', centavos: 2490 }] },
    { nome: 'Nutella', desc: 'Crepe francês doce.', precos: [{ tam: '', centavos: 2190 }] },
    { nome: 'Romeu e Julieta', desc: 'Crepe francês doce.', precos: [{ tam: '', centavos: 2190 }] },
    { nome: 'Brigadeiro', desc: 'Crepe francês doce.', precos: [{ tam: '', centavos: 2190 }] },
    { nome: 'Prestígio', desc: 'Crepe francês doce.', precos: [{ tam: '', centavos: 2190 }] },
    { nome: 'Sonho de Valsa', desc: 'Crepe francês doce.', precos: [{ tam: '', centavos: 2190 }] }
  ] },
  { grupo: 'Almoço', itens: [
    { nome: 'Escondidinho simples', desc: 'Escondidinho de mandioca, frango ou calabresa.', precos: [{ tam: '', centavos: 1590 }] },
    { nome: 'Escondidinho completo', desc: 'Escondidinho de mandioca, frango ou calabresa, com arroz e batata palha.', precos: [{ tam: '', centavos: 2490 }] },
    { nome: 'Talharim à bolonhesa', desc: 'Carne moída com molho vermelho.', precos: [{ tam: '', centavos: 2490 }] },
    { nome: 'Omelete com salada', desc: 'Omelete acompanhada de salada.', precos: [{ tam: '', centavos: 1750 }] },
    { nome: 'Omelete sem salada', desc: 'Só a omelete.', precos: [{ tam: '', centavos: 1490 }] },
    { nome: 'Panqueca simples', desc: 'Frango, carne, ou presunto e queijo.', precos: [{ tam: '', centavos: 1550 }] },
    { nome: 'Panqueca completa', desc: 'Frango, carne, ou presunto e queijo; escolha 2: arroz, batata palha ou salada.', precos: [{ tam: '', centavos: 2300 }] },
    { nome: 'Strogonoff de frango', desc: 'Escolha 2: arroz, batata palha ou salada.', precos: [{ tam: '', centavos: 2300 }] },
    { nome: 'Adicional salada', desc: 'Para acompanhar o prato.', precos: [{ tam: '', centavos: 450 }] },
    { nome: 'Adicional ovo', desc: 'Para acompanhar o prato.', precos: [{ tam: '', centavos: 300 }] },
    { nome: 'Adicional arroz', desc: 'Para acompanhar o prato.', precos: [{ tam: '', centavos: 390 }] },
    { nome: 'Adicional batata palha', desc: 'Para acompanhar o prato.', precos: [{ tam: '', centavos: 390 }] }
  ] },
  { grupo: 'Sucos', itens: [
    { nome: 'Suco natural de laranja', desc: 'Laranja espremida na hora.', precos: [{ tam: '', centavos: 850 }] },
    { nome: 'Suco de polpa', desc: 'Morango, abacaxi ou acerola.', precos: [{ tam: '', centavos: 950 }] },
    { nome: 'Suco de maracujá', desc: 'Feito com polpa de maracujá.', precos: [{ tam: '', centavos: 1290 }] },
    { nome: 'Suco com 2 frutas', desc: 'Laranja + 1 polpa.', precos: [{ tam: '', centavos: 950 }] },
    { nome: 'Laranja com açaí', desc: 'Suco de laranja com açaí.', precos: [{ tam: '', centavos: 1250 }] },
    { nome: 'Limonada suíça', desc: 'Limão, leite condensado e gelo.', precos: [{ tam: '', centavos: 1050 }] },
    { nome: 'Frescal', desc: 'Chá mate gelado, abacaxi e hortelã.', precos: [{ tam: '', centavos: 950 }] },
    { nome: 'Jarra 800 ml, 1 fruta', desc: 'Um sabor.', precos: [{ tam: '', centavos: 1390 }] },
    { nome: 'Jarra 800 ml, 2 frutas', desc: 'Laranja + 1 polpa.', precos: [{ tam: '', centavos: 1690 }] },
    { nome: 'Jarra 800 ml, maracujá', desc: 'Suco de maracujá na jarra.', precos: [{ tam: '', centavos: 1890 }] }
  ] },
  { grupo: 'Sucos especiais', itens: [
    { nome: 'Detox de abacaxi', desc: 'Abacaxi, melão, gengibre, hortelã e laranja.', precos: [{ tam: '', centavos: 900 }] },
    { nome: 'Detox de couve', desc: 'Couve, maçã, gengibre e laranja.', precos: [{ tam: '', centavos: 900 }] },
    { nome: 'Antioxidante', desc: 'Água de coco, morango e gengibre.', precos: [{ tam: '', centavos: 950 }] },
    { nome: 'Antisinusite', desc: 'Água de coco, hortelã, gengibre e mel.', precos: [{ tam: '', centavos: 950 }] },
    { nome: 'Antiestresse', desc: 'Açaí, água de coco e maracujá.', precos: [{ tam: '', centavos: 1050 }] },
    { nome: 'Sono tranquilo', desc: 'Maracujá, hortelã e cidreira.', precos: [{ tam: '', centavos: 1050 }] }
  ] },
  { grupo: 'Açaí', itens: [
    { nome: 'Açaí mix', desc: 'Açaí com laranja e banana ou morango.', precos: [{ tam: '', centavos: 1500 }] },
    { nome: 'Açaí na tigela', desc: 'Açaí com banana e granola.', precos: [{ tam: 'P', centavos: 1400 }, { tam: 'G', centavos: 1500 }] },
    { nome: 'Opcionais', desc: 'Chantilly, leite Ninho ou leite condensado.', precos: [{ tam: '', centavos: 400 }] },
    { nome: 'Opcional Nutella', desc: 'Acrescente Nutella no seu açaí.', precos: [{ tam: '', centavos: 550 }] }
  ] },
  { grupo: 'Taças Bookafé', itens: [
    { nome: 'Max Açaí Ninho', desc: 'Brigadeiro, açaí, banana, granola, chantilly e Ninho.', precos: [{ tam: '', centavos: 2800 }] },
    { nome: 'Max Morango', desc: 'Brigadeiro, calda de morango, bolo, sorvete, morango picado, brigadeiro de Ninho, chantilly e canudinho.', precos: [{ tam: '', centavos: 2800 }] },
    { nome: 'Max Prestígio', desc: 'Brigadeiro, beijinho, bolo, sorvete, bolacha, chantilly, coco ralado e doce de leite.', precos: [{ tam: '', centavos: 2800 }] },
    { nome: 'Max Trufatini', desc: 'Brigadeiro preto e branco, sorvete de Ninho trufado, sorvete Trufatini, chantilly, Ovomaltine e canudinho.', precos: [{ tam: '', centavos: 2800 }] },
    { nome: 'Max Nutella com Ninho', desc: 'Ninho, Nutella, morango, bolo, sorvete, calda de chocolate, Bis e chantilly.', precos: [{ tam: '', centavos: 3000 }] },
    { nome: 'Gellato Supremo Nutella', desc: 'Nutella, bolacha Negresco, sorvete, bolo, morango, chantilly, Bis e canudinho.', precos: [{ tam: '', centavos: 3200 }] }
  ] },
  { grupo: 'Bolos e doces', itens: [
    { nome: 'Bolo caseiro', desc: 'Fatia de bolo caseiro.', precos: [{ tam: '', centavos: 750 }] },
    { nome: 'Pão de mel', desc: 'Pão de mel.', precos: [{ tam: '', centavos: 850 }] },
    { nome: 'Cookie', desc: 'Cookie da casa.', precos: [{ tam: '', centavos: 1150 }] },
    { nome: 'Petit gâteau com sorvete', desc: 'Bolinho de chocolate quente com sorvete.', precos: [{ tam: '', centavos: 2990 }] }
  ] },
  { grupo: 'Bebidas', itens: [
    { nome: 'Refrigerante lata', desc: 'Lata.', precos: [{ tam: '', centavos: 650 }] },
    { nome: 'Refrigerante KS', desc: 'Garrafinha de 290 ml.', precos: [{ tam: '', centavos: 500 }] },
    { nome: 'Refrigerante 600 ml', desc: 'Garrafa de 600 ml.', precos: [{ tam: '', centavos: 800 }] },
    { nome: 'Refrigerante 1 litro', desc: 'Garrafa de 1 litro.', precos: [{ tam: '', centavos: 1000 }] },
    { nome: 'Água mineral sem gás', desc: 'Garrafa.', precos: [{ tam: '', centavos: 400 }] },
    { nome: 'Água mineral com gás', desc: 'Garrafa.', precos: [{ tam: '', centavos: 400 }] },
    { nome: 'Opcional com limão', desc: 'Acrescente limão.', precos: [{ tam: '', centavos: 200 }] },
    { nome: 'Suco Del Valle', desc: 'Suco pronto Del Valle.', precos: [{ tam: '', centavos: 650 }] }
  ] }
];
