# API - Sistema de FabLabs e Impressoras 3D

API inicial em Node.js + Express + MongoDB Atlas para gerenciar parceiros,
fablabs, impressoras 3D e o envio remoto de jobs de impressão.

## Como rodar

1. Instale as dependências:
   ```
   npm install
   ```

2. Copie o arquivo de variáveis de ambiente e preencha com sua connection
   string do MongoDB Atlas:
   ```
   cp .env.example .env
   ```
   Edite o `.env` e coloque sua `MONGO_URI` (pegue no painel do Atlas em
   Connect > Drivers).

3. Rode o servidor:
   ```
   npm start
   ```
   ou, para reiniciar sozinho a cada alteração:
   ```
   npm run dev
   ```

4. A API sobe em `http://localhost:3000`.

## Rotas disponíveis

### Parceiros
- `GET /parceiros` — lista todos os parceiros
- `POST /parceiros` — cria um parceiro. Body: `{ "nome": "...", "contato": { "email": "..." } }`
- `GET /parceiros/:id` — busca um parceiro específico

### Fablabs
- `GET /fablabs` — lista fablabs (filtro opcional: `?parceiroId=...`)
- `POST /fablabs` — cria um fablab. Body: `{ "parceiroId": "...", "nome": "...", "endereco": "..." }`

### Usuários
- `GET /usuarios` — lista usuários (filtros opcionais: `?papel=operador` e/ou `?fablabId=...`)
- `POST /usuarios` — cria um usuário. Body: `{ "nome": "...", "email": "...", "papel": "usuario", "fablabId": "..." }`
  - `papel` é opcional (`usuario`, `operador` ou `admin`; padrão `usuario`)
  - `fablabId` é opcional (usado para operadores de um fablab)
  - Retorna 409 se o email já existir
- `GET /usuarios/:id` — busca um usuário específico
- `GET /usuarios/:id/jobs` — histórico de impressões do usuário (mais recentes primeiro)

### Impressoras
- `GET /impressoras` — lista impressoras (filtros opcionais: `?status=livre`, `?fablabId=...`, `?parceiroId=...`)
- `POST /impressoras` — cadastra uma impressora. Body:
  `{ "parceiroId": "...", "fablabId": "...", "nome": "...", "modelo": "...", "material": "PLA" }`
  Precisa de `nome` e de `parceiroId` ou `fablabId` (se vier só o fablab, o parceiro é herdado dele).
  Retorna 409 se o parceiro já tiver uma impressora com o mesmo nome.
- `POST /impressoras/:id/imprimir` — envia um job de impressão. Body:
  `{ "usuarioId": "...", "arquivoModelo": "url_do_gcode", "duracaoEstimadaMin": 120 }`
  O `usuarioId` agora é obrigatório e precisa ser de um usuário existente e ativo.
  Retorna erro 409 se a impressora não estiver livre.
- `POST /impressoras/:id/finalizar` — marca a impressora como livre de novo
  (chamar quando a impressão física terminar de verdade).

## Testando o fluxo completo

```bash
# 1. Criar um parceiro
curl -X POST localhost:3000/parceiros -H "Content-Type: application/json" \
  -d '{"nome":"Fablab Parceiro X"}'

# 2. Criar um fablab (troque PARCEIRO_ID pelo _id retornado acima)
curl -X POST localhost:3000/fablabs -H "Content-Type: application/json" \
  -d '{"parceiroId":"PARCEIRO_ID","nome":"Fablab Centro"}'

# 3. Cadastrar uma impressora (troque FABLAB_ID)
curl -X POST localhost:3000/impressoras -H "Content-Type: application/json" \
  -d '{"fablabId":"FABLAB_ID","nome":"Ender 3 - Bancada 2"}'

# 4. Ver impressoras livres
curl localhost:3000/impressoras?status=livre

# 5. Mandar um job de impressão (troque IMPRESSORA_ID)
curl -X POST localhost:3000/impressoras/IMPRESSORA_ID/imprimir \
  -H "Content-Type: application/json" \
  -d '{"arquivoModelo":"https://exemplo.com/modelo.gcode","duracaoEstimadaMin":90}'

# 6. Finalizar (liberar a impressora)
curl -X POST localhost:3000/impressoras/IMPRESSORA_ID/finalizar
```

## Próximos passos sugeridos

- Adicionar login com senha (guardada com hash) e JWT, para provar quem é o usuário.
- Integrar de verdade com OctoPrint/Moonraker na rota `/imprimir` para enviar
  o G-code para a impressora física.
- Adicionar validação de dados mais robusta (ex: com Zod ou Joi).
- Criar um job periódico que verifica impressoras com `previsaoTerminoEm`
  vencida e sinaliza atraso.
