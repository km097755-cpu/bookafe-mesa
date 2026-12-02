# Bookafé Mesa

Pedido na mesa do Bookafé (cardápio de dentro).

- Endereço: https://km097755-cpu.github.io/bookafe-mesa/
- Tela do atendente (sem `?mesa=`): escolhe a mesa, marca os itens, lista de pedidos com "Entregue" e "Cobrar no Pix".
- Tela do cliente (`?mesa=N` ou `?mesa=balcao`, pelo QR Code da mesa): monta o pedido e envia. Não mostra o botão "Entregue".
- Envio do cliente: para o Firebase Firestore (configuração em `nuvem-dados.js`). O painel só abre depois do login do administrador. Sem WhatsApp.
- Os pedidos ficam guardados só no aparelho que abriu a página (o atendente importa os do banco a cada 3 s).
- Fonte: `Projetos I\bookafe-cardapio-pc\mesa` (este repositório é uma cópia para publicar).
- Separado do cardápio de fora (https://km097755-cpu.github.io/bookafenhandeara/).
