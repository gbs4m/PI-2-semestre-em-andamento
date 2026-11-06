# Conecta Parceiros

O portal utiliza páginas próprias e o mesmo armazenamento local do protótipo. O acesso é feito pela tela de login principal, com as opções **Funcionário** e **Parceiro**. Os botões **Sou parceiro** e **Sou empresa parceira**, na página inicial, já abrem o perfil de parceiro.

## Acessos

- Login do parceiro: `login.html?perfil=parceiro` (o endereço antigo `partner-login.html` também funciona)
- E-mail: o e-mail informado no cadastro
- Senha: a senha informada no cadastro
- Área do parceiro: `partner.html`
- Visualizador: `partner-files.html`
- Nova solicitação: `partner-request.html`
- Análise pelo funcionário: `partner-review.html`

O funcionário usa a opção **Funcionário** em `login.html`, com `gabriel@aacd3d.com` e `AACD@2026`. Os dois perfis já aparecem com as credenciais de acesso preenchidas e têm um botão **Preencher acesso**. No painel do funcionário, a aba **Solicitações de parceiros** fica destacada no menu, com contador de itens aguardando análise. Também existe um atalho no dashboard. Se for preciso entrar antes de abrir a análise, o login retorna a ela automaticamente.

## Testar o fluxo

1. Rode a pasta com Live Server ou outro servidor HTTP local.
2. Abra `partner-login.html` e entre com o acesso de parceiro.
3. Visualize o modelo de demonstração ou envie um arquivo STL, OBJ ou 3MF, de até 50 MB.
4. Clique em **Solicitar este modelo**, preencha o item e envie para análise.
5. Em outra aba, entre como funcionário e clique em **Solicitações de parceiros**.
6. Confira o modelo, selecione uma impressora e clique em **Aprovar e enviar para fila**.
7. Clique em **Ver fila da impressora** e em **Conectar**. O trabalho começa quando a impressora está conectada, sem pausa e sem outro item em produção.
8. O progresso avança automaticamente. Quando um item termina, o próximo da fila começa. Os status são atualizados nos pedidos do funcionário e no portal do parceiro.

## Impressoras e filas

### Sugerir uma peça sem arquivo

1. Na página inicial do parceiro, escolha **Sugerir prótese ou peça**.
2. Informe nome, tipo, quantidade e descreva a necessidade; não é preciso escolher modelo 3D.
3. No funcionário, abra **Solicitações de parceiros → Sugestões de peças** e leia a descrição.
4. Use **Anexar modelo ao pedido** para enviar STL/OBJ/3MF de até 50 MB ou selecionar um modelo da biblioteca.
5. Confira o modelo, escolha a impressora e aprove. Sem o arquivo, o pedido permanece em análise e não entra na fila.
6. O parceiro acompanha a mesma solicitação e pode visualizar o arquivo anexado pela equipe.

- A página **Impressoras e filas** mostra as máquinas, a peça em produção, o progresso e os itens aguardando.
- O cenário inicial contém três impressões em andamento: #01 com 6 horas restantes, #02 com 4 minutos e #03 com 7 horas. A fila da #02 contém dois trabalhos de 6h30 e 7h, sem histórico de conclusões nem solicitações antigas de parceiros.
- **Conectar e abrir painel** ativa a conexão simulada e o processamento da fila. Não há comunicação com equipamentos físicos.
- Use **Pausar impressão**, **Retomar produção** e **Desconectar** para controlar a simulação sem perder o progresso.
- **Produzir modelo da biblioteca** adiciona outro trabalho à fila.
- É possível mover pedidos que ainda estão na fila para outra impressora. Um pedido em impressão não pode ser movido.
- Cada novo item de uma unidade leva 6 horas na produção local. Cada unidade adicional acrescenta 15 minutos, até nove acréscimos. Os contadores usam os pedidos salvos e mostram horas, minutos e segundos. Cada impressora processa um trabalho por vez, respeitando as prioridades da fila.
- Abas diferentes usam um bloqueio compartilhado do navegador para evitar aprovação duplicada e avanço duplo do progresso.
- **Reiniciar operação**, na página de impressoras, restaura os tempos iniciais e limpa pedidos, histórico, arquivos enviados e seleções. A biblioteca original, as sessões de acesso e as preferências de acessibilidade são mantidas. Use imediatamente antes de apresentar; o fluxo completo está em [README.md](README.md#preparação-da-apresentação).

As sessões de parceiro e funcionário são independentes. O parceiro vê somente suas solicitações e seus modelos, sem controles de impressoras ou acesso ao painel operacional.

## Acompanhamento

- O funcionário acessa `tracking.html` pelo menu **Acompanhamento**. O parceiro usa `partner-tracking.html`, no menu do portal.
- Os filtros separam solicitações em análise, na fila, em produção e concluídas.
- Cada item mostra progresso, etapas, posição na fila e, após a conclusão, data e horário de finalização.
- A visão do parceiro permanece limitada aos pedidos da sua empresa.

## Prioridades da fila

No painel da impressora, os controles **Priorizar**, **Subir** e **Descer** reorganizam os próximos itens. A impressão atual mantém o progresso. A ordem é persistida e refletida no acompanhamento; novos pedidos e itens transferidos entram no fim da fila.

## Acessibilidade e imagens

O painel de acessibilidade oferece texto entre 90% e 130%, alto contraste, redução de movimentos e destaque de links. As preferências são mantidas entre acessos. A navegação inclui atalho para o conteúdo, controles com rótulos e fechamento pelo teclado.

As fotos das impressoras ficam em `assets/printers`, com fontes e créditos em [CREDITS.md](assets/printers/CREDITS.md). As legendas e os cards da página inicial ficam fora das fotografias.

## Escopo do protótipo

Os pedidos usam localStorage e os arquivos usam IndexedDB. Para demonstrar a troca entre os perfis, use o mesmo navegador, perfil e endereço do servidor (incluindo porta). Não há sincronização entre computadores ou navegadores diferentes. A autenticação e as restrições são demonstrações no frontend; acesso real de empresas exige backend, autenticação no servidor e banco de dados.

O parceiro deve se cadastrar em **Primeiro acesso? Cadastrar empresa**, enviando nome, e-mail, senha e logo. O login começa vazio. Seus equipamentos podem ser cadastrados em **Minhas impressoras** e ficam visíveis ao funcionário em **Solicitações de parceiros**.
