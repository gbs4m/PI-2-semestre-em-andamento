# AACD 3D Connect

## Como abrir
1. Abra a pasta `aacd-3d-connect` no VS Code.
2. Recomenda-se usar a extensão **Live Server** e abrir `index.html`.
3. Clique em **Entrar** para ir para `login.html`.
4. O `dashboard.html` é protegido e redireciona para o login quando não existe uma sessão válida.

## Acesso de demonstração
- **E-mail:** `gabriel@aacd3d.com`
- **Senha:** `AACD@2026`

## Fluxo
`index.html` → `login.html` → autenticação → `dashboard.html`

O painel também mantém as páginas de Impressoras, Nova Solicitação, Pedidos e Detalhes do Pedido.

## Conteúdo institucional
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
