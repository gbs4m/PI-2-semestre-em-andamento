# AACD 3D Connect

## Como abrir
1. Abra a pasta `aacd-3d-connect` no VS Code.
2. Recomenda-se usar a extensão **Live Server** e abrir `index.html`.
3. Clique em **Entrar** para ir para `login.html`.
   - Escolha **Funcionário** ou **Parceiro** no seletor de acesso. O funcionário mantém o acesso operacional; parceiros entram com os dados cadastrados na apresentação.
   - Os botões **Sou parceiro** e **Sou empresa parceira** na página inicial abrem diretamente o login de parceiro.
4. O `dashboard.html` é protegido e redireciona para o login quando não existe uma sessão válida.

## Acessos
- **E-mail:** `gabriel@aacd3d.com`
- **Senha:** `AACD@2026`

Para a opção **Parceiro**, clique em **Primeiro acesso? Cadastrar empresa** e informe nome, e-mail, senha e logo. O acesso abre o **Conecta Parceiros**, com modelos 3D e solicitações da empresa. Veja o fluxo completo em [PARCEIROS.md](PARCEIROS.md).

## Fluxo
`index.html` → `login.html` → autenticação → `dashboard.html`

O painel também mantém as páginas de Impressoras, Nova peça, Pedidos e Detalhes do Pedido.

A aba **Solicitações de parceiros**, destacada no menu do funcionário, permite conferir modelos e aprovar pedidos para uma impressora. Em **Impressoras e filas**, o botão **Conectar** ativa a produção local com progresso automático, pausa, retomada e início do próximo item da fila. O funcionamento completo está documentado em [PARCEIROS.md](PARCEIROS.md).

## Preparação da apresentação

O estado inicial não contém solicitações antigas de parceiros nem pedidos concluídos. As impressoras #01, #02 e #03 começam conectadas, com **6 horas**, **4 minutos** e **7 horas** restantes, respectivamente. A #02 tem dois próximos trabalhos de **6h30** e **7h**. Os relógios começam no primeiro acesso ao painel do funcionário e diminuem a cada segundo. Novos itens de uma unidade têm duração de 6 horas; cada unidade adicional acrescenta 15 minutos, até nove acréscimos.

1. Abra **Impressoras e filas → Reiniciar operação → Apagar dados e reiniciar** imediatamente antes da apresentação. Isso apaga pedidos, histórico, arquivos enviados e seleções locais, mantendo a biblioteca original, os acessos e a acessibilidade. Outras abas do site são recarregadas.
2. Deixe o painel do funcionário aberto e entre como parceiro em outra aba, no mesmo navegador e endereço do Live Server.
3. Envie uma solicitação. No funcionário, aprove-a para a **impressora #02**.
4. Abra o painel da #02 e clique em **Priorizar** no pedido recém-criado, antes de a impressão atual terminar.
5. Ao terminar os 4 minutos, o item atual aparece como concluído e o pedido priorizado começa automaticamente, antes dos trabalhos longos. Acompanhe pela aba **Acompanhamento** em ambos os perfis.

Ao carregar esta atualização pela primeira vez, os dados antigos deste projeto no navegador são substituídos pelo cenário acima. Recarregar ou navegar normalmente depois disso preserva a operação; para começar novamente, use **Reiniciar operação**. Não é necessário alterar arquivos nem limpar todos os dados do navegador.

## Conteúdo institucional

O menu **Acompanhamento** mostra análise, fila, progresso e conclusão das solicitações, com uma visão própria para cada perfil. No painel das impressoras, a ordem dos próximos trabalhos pode ser ajustada sem interromper o item em produção. As preferências de acessibilidade são salvas e compartilhadas entre as páginas.
A landing page utiliza informações públicas da AACD sobre sua história, unidades, Oficina Ortopédica, atendimento e tecnologia 3D. As fotografias são carregadas das páginas públicas da AACD na internet.


## Visualizador de Arquivos 3D

A nova página `files.html` adiciona um visualizador tridimensional integrado ao navegador.

- Menu: **Arquivos 3D**
- Formatos: `.stl`, `.obj` e `.3mf`
- Controles: rotação, zoom, pan, centralização, wireframe e grade
- Upload com drag-and-drop
- Arquivos enviados ficam armazenados no **IndexedDB** do navegador
- O botão **Enviar para produção** vincula o modelo à tela `new-request.html`
- Há um modelo STL de demonstração em `assets/models/protese-mao-demo.stl`

O renderizador utiliza Three.js/WebGL e carrega a biblioteca pelo CDN jsDelivr. Para o visualizador funcionar pela primeira vez, mantenha conexão com a internet e rode o projeto com Live Server.

## Atualização da operação

A prótese de mão tem tempo de apresentação de 4 minutos por unidade. A impressora #04 aparece como quebrada e não aceita pedidos. Priorizar coloca o pedido como próximo após a peça em impressão.

A biblioteca dos dois perfis inclui seis componentes STL HANDi Hand (palmas, falanges e conector de punho), com fonte e licença em `assets/models/CREDITS.md`. São componentes para pesquisa em próteses robóticas.

Use **Imprimir agora** em um item da fila para pausar a peça atual e iniciar o pedido escolhido. A peça anterior volta à primeira posição da fila, com seu progresso salvo, e retoma automaticamente depois. Os componentes HANDi têm tempos aleatórios de 1 a 3 minutos por unidade, definidos uma única vez por pedido. A prótese de mão original mantém 4 minutos por unidade.

## Cadastro de parceiros e impressoras

O parceiro não tem conta pré-cadastrada. Em `login.html?perfil=parceiro`, escolha **Cadastrar minha parceria**. O cadastro pede nome completo, empresa ou instituição, e-mail, senha (mínimo 6 caracteres) e uma logo. É possível selecionar uma das 8 logos prontas ou enviar PNG/JPEG/WebP de até 1 MB. Ao concluir, o parceiro entra no portal. A senha é armazenada como hash PBKDF2 com salt.

O seletor oferece USP, Unicamp, UFABC, Mackenzie, SENAI, Bosch, TOTVS e WEG, com prévia e indicação da escolha. O nome da organização é preenchido se estiver vazio; um nome personalizado é preservado. Enviar um arquivo substitui a opção pronta e escolher uma opção pronta substitui o arquivo. As logos são locais e mantêm o fundo adequado nos perfis, na rede e na análise de pedidos.

Em **Minhas impressoras**, cadastre nome, modelo e material dos equipamentos. Em **Solicitações de parceiros**, o funcionário vê as empresas, suas logos e seus equipamentos, inclusive antes do primeiro pedido. As impressoras parceiras aparecem em Impressoras e filas e usam a mesma operação local das impressoras AACD: conexão, aprovação, fila, pausa, troca imediata, retomada e conclusão.

Este projeto funciona localmente com Live Server: contas, logos e equipamentos ficam neste navegador e endereço. Para a apresentação, use abas do mesmo navegador e a mesma URL (não misture localhost e 127.0.0.1). Não há servidor de autenticação nem sincronização entre computadores.

O menu **Pessoas online** mostra a rede de parceiros, com pesquisa por nome e empresa. Cada solicitação identifica a pessoa responsável e sua empresa no painel, na fila, no acompanhamento e nos detalhes do pedido.

## Sugestões de peças e pessoas online

No portal do parceiro, **Sugerir prótese ou peça** permite enviar nome, tipo, quantidade e descrição sem arquivo 3D. **Já tenho um modelo 3D** mantém o fluxo pela biblioteca e pelo visualizador. O rascunho guarda o modo escolhido e os campos preenchidos.

Em **Solicitações de parceiros → Sugestões de peças**, o funcionário lê a necessidade e pode **Anexar modelo ao pedido**, enviando STL/OBJ/3MF de até 50 MB ou escolhendo um componente da biblioteca. A aprovação só é liberada depois do anexo. O arquivo fica acessível à empresa solicitante e o mesmo pedido segue para fila, produção e conclusão.

O cadastro inicia a sessão e coloca a pessoa no início de **Pessoas online**, com seu nome, organização e logo. O contador considera somente sessões ativas, com atualização entre abas. Quem saiu da sessão continua no diretório como cadastrado, sem o indicador online. Os filtros separam pessoas online, cadastradas e perfis de referência. As atualizações de presença não recarregam os formulários de análise.

Os perfis de referência utilizam nomes fictícios e logos públicas de universidades e empresas. Eles não contam como pessoas online nem como organizações cadastradas. As fontes estão em [assets/network/CREDITS.md](assets/network/CREDITS.md). Para mostrar um novo cadastro durante a apresentação, mantenha funcionário e parceiro em abas do mesmo navegador e no mesmo endereço do Live Server.
