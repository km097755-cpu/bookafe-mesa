// Pedidos pela internet: o celular do cliente grava o pedido no Firebase Firestore (plano gratuito) e o painel do
// atendente (esta mesma página, sem ?mesa=) lê de lá depois do login com e-mail e senha.
// Passo a passo para criar o projeto: specs\005-pedido-no-painel-firestore\passo-a-passo-firebase.md
//
// Aqui só vai a configuração PÚBLICA do app da web do Firebase (ela aparece em qualquer site que usa Firebase):
//   projeto: "ID do projeto" (Configurações do projeto > Geral), ex.: 'bookafe-mesa'
//   chave:   "Chave de API da Web" (Configurações do projeto > Geral > seu app da web), começa com AIza
// NUNCA coloque aqui a senha do administrador nem chave de conta de serviço. Quem protege os pedidos são as regras do
// Firestore (regras-do-firestore.rules) e o login.
// Vazio = desligado: o cliente vê "pedidos pela internet ainda não estão ligados" e o painel abre sem login (só local).
window.NUVEM = { projeto: 'bookafe-mesa', chave: 'AIzaSyBub8EgtUVbELCdyeubMCZdZql2b30Fn9o' };
