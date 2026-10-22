# AACD 3D Connect

## Como abrir
1. Abra a pasta `aacd-3d-connect` no VS Code.
2. Recomenda-se usar a extensão **Live Server** e abrir `index.html`.
3. Clique em **Entrar** para ir para `login.html`.
   - Escolha **Funcionário** ou **Parceiro** no seletor de acesso. O formulário já vem preenchido com a conta do perfil escolhido.
   - Os botões **Sou parceiro** e **Sou empresa parceira** na página inicial abrem diretamente o login de parceiro.
4. O `dashboard.html` é protegido e redireciona para o login quando não existe uma sessão válida.

## Acessos
- **E-mail:** `gabriel@aacd3d.com`
- **Senha:** `AACD@2026`

Para a opção **Parceiro**, use `parceiro@aacd3d.com` com a senha `Parceiro@2026`. O acesso abre o **Conecta Parceiros**, com modelos 3D e solicitações da empresa. Veja o fluxo completo em [PARCEIROS.md](PARCEIROS.md).

## Fluxo
`index.html` → `login.html` → autenticação → `dashboard.html`

O painel também mantém as páginas de Impressoras, Nova Solicitação, Pedidos e Detalhes do Pedido.

A aba **Solicitações de parceiros**, destacada no menu do funcionário, permite conferir modelos e aprovar pedidos para uma impressora. Em **Impressoras e filas**, o botão **Conectar** ativa a produção local com progresso automático, pausa, retomada e início do próximo item da fila. O funcionamento completo está documentado em [PARCEIROS.md](PARCEIROS.md).

## Preparação da apresentação

O estado inicial não contém solicitações antigas de parceiros nem pedidos concluídos. As impressoras #01, #02 e #03 começam conectadas, com **6 horas**, **5 minutos** e **7 horas** restantes, respectivamente. A #02 tem dois próximos trabalhos de **6h30** e **7h**. Os relógios começam no primeiro acesso ao painel do funcionário e diminuem a cada segundo. Novos itens de uma unidade têm duração de 6 horas; cada unidade adicional acrescenta 15 minutos, até nove acréscimos.

1. Abra **Impressoras e filas → Reiniciar operação → Apagar dados e reiniciar** imediatamente antes da apresentação. Isso apaga pedidos, histórico, arquivos enviados e seleções locais, mantendo a biblioteca original, os acessos e a acessibilidade. Outras abas do site são recarregadas.
2. Deixe o painel do funcionário aberto e entre como parceiro em outra aba, no mesmo navegador e endereço do Live Server.
3. Envie uma solicitação. No funcionário, aprove-a para a **impressora #02**.
4. Abra o painel da #02 e clique em **Priorizar** no pedido recém-criado, antes de a impressão atual terminar.
5. Ao terminar os 5 minutos, o item atual aparece como concluído e o pedido priorizado começa automaticamente, antes dos trabalhos longos. Acompanhe pela aba **Acompanhamento** em ambos os perfis.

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
