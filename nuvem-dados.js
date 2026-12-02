// Pedidos pela internet: o celular do cliente manda o pedido para um banco online gratuito (Firebase Realtime Database)
// e o app do notebook busca de lá. Passo a passo para criar o banco: specs\004-pedido-do-cliente-no-notebook\passo-a-passo-firebase.md
// url vazia = desligado: o cliente envia pelo WhatsApp, como na versão 1.3.0.
//   url:     endereço do banco, ex.: 'https://bookafe-mesa-default-rtdb.firebaseio.com'
//   segredo: palavra longa e aleatória (letras, números, - e _), a mesma que está nas regras do banco
window.NUVEM = { url: '', segredo: 'QRERoozvpCAxHwf7bRaF5Z1e' };
