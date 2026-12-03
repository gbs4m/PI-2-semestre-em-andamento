# AACD 3D Connect

Projeto web para organizar solicitações de peças, visualizar modelos 3D e acompanhar filas de impressão entre funcionários e organizações parceiras.

## Tecnologias

| Parte | Implementação |
| --- | --- |
| Estrutura e apresentação | HTML e CSS |
| Interface e interações | JavaScript com as APIs nativas do navegador |
| Servidor e rotas HTTP | JavaScript e módulo `node:http` do Node.js |
| Banco de dados da API | MongoDB, com o driver oficial `mongodb` |
| Variáveis de ambiente | `dotenv` |
| Visualização de modelos 3D | Biblioteca Three.js |
| Ícones | Biblioteca Lucide |
| Testes | Módulo `node:test` do Node.js |

O projeto usa JavaScript, sem TypeScript e sem frameworks de desenvolvimento. Three.js e Lucide são bibliotecas auxiliares para modelos tridimensionais e ícones. A interface utiliza HTML, CSS e manipulação direta do DOM. O tratamento de rotas, parâmetros, JSON e cabeçalhos CORS é implementado em `src/http.js` com recursos nativos do Node.js.

## Executar

1. Instale o Node.js e abra um terminal nesta pasta.
2. Instale as dependências:

   ```sh
   npm install
   ```

3. Use o arquivo `.env` com a conexão MongoDB fornecida pelo responsável pelo banco. O modelo de nomes das variáveis está em `.env.example`. O `.env` fica na pasta em que o servidor é iniciado e deve permanecer fora do Git.
4. Inicie a API:

   ```sh
   npm start
   ```

5. Abra `index.html` com Live Server ou outro servidor HTTP local. A API utiliza `http://localhost:3000`, conforme `js/api.js`.

Para conferir se a API iniciou, abra `http://localhost:3000/`. Ela começa a receber requisições depois da conexão com o MongoDB.

A pasta `fablabs-api/` mantém a entrada de execução anterior: também é possível instalar as dependências e executar `npm start` nela, usando o `.env` correspondente. Inicie apenas uma das entradas para evitar conflito na porta 3000.

## Armazenamento e integração

Os cadastros, consultas e trabalhos enviados à API utilizam o MongoDB. O cadastro e a lista de impressoras do parceiro comunicam-se com essa API. A configuração, os índices e as consultas do banco foram preservados na troca da camada HTTP.

As sessões dos perfis, as filas da apresentação e outras preferências da interface também utilizam `localStorage`; arquivos enviados ao visualizador utilizam IndexedDB. Para demonstrar a comunicação entre os perfis nessa operação local, mantenha funcionário e parceiro em abas do mesmo navegador e no mesmo endereço, incluindo a porta. A simulação da fila de produção não envia comandos a equipamentos físicos.

## Rotas da API

| Método | Caminho | Operação |
| --- | --- | --- |
| GET | `/` | Estado do servidor |
| GET, POST | `/parceiros` | Listar e cadastrar parceiros |
| GET | `/parceiros/:id` | Consultar um parceiro |
| GET, POST | `/fablabs` | Listar e cadastrar laboratórios |
| GET, POST | `/usuarios` | Listar e cadastrar usuários |
| GET | `/usuarios/:id` | Consultar um usuário |
| GET | `/usuarios/:id/jobs` | Consultar o histórico de impressão |
| GET, POST | `/impressoras` | Listar e cadastrar equipamentos |
| POST | `/impressoras/:id/imprimir` | Iniciar um trabalho |
| POST | `/impressoras/:id/finalizar` | Concluir um trabalho |

Os filtros e exemplos de requisição estão em [fablabs-api/README.md](fablabs-api/README.md).

## Acesso e apresentação

O acesso do funcionário usa `gabriel@aacd3d.com` e `AACD@2026`. O parceiro se cadastra pela opção **Cadastrar minha parceria**. Os acessos do frontend são próprios do protótipo acadêmico; a API atual ainda não oferece autenticação de produção.

Antes da apresentação, confira a conexão MongoDB, abra os dois perfis no mesmo navegador e utilize **Reiniciar operação** na tela de impressoras para preparar a fila local. O fluxo de solicitações, aprovação e acompanhamento está em [PARCEIROS.md](PARCEIROS.md).

O painel de acessibilidade oferece tamanho do texto, alto contraste, redução de movimentos, destaque de links e restauração de preferências. As preferências são compartilhadas entre as páginas.

## Testes

```sh
npm test
```

Os testes verificam sessões, solicitações, modelos, equipamentos, produção, acessibilidade e o ciclo HTTP de cadastro, impressão e conclusão. Usam dados isolados e não acessam o MongoDB do grupo. A conexão com o banco real deve ser verificada no ambiente que possui o `.env`.

## Fontes e licenças

Os créditos das imagens, das marcas e dos modelos estão em `assets/printers/CREDITS.md`, `assets/network/CREDITS.md` e `assets/models/CREDITS.md`. A licença dos componentes HANDi está em `assets/models/HANDi-LICENSE.md`.
