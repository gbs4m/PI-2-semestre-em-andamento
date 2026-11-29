const express = require("express");
const { getDB } = require("../config/db");
const { parseId, asyncHandler } = require("../utils/helpers");

const router = express.Router();

// Listar impressoras (filtros opcionais: status, fablabId, parceiroId)
// Ex: GET /impressoras?status=livre&parceiroId=...
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const db = getDB();
    const filtro = {};

    if (req.query.status) filtro.status = req.query.status;

    if (req.query.fablabId) {
      const fablabId = parseId(req.query.fablabId);
      if (!fablabId) return res.status(400).json({ erro: "fablabId inválido" });
      filtro.fablabId = fablabId;
    }

    if (req.query.parceiroId) {
      const parceiroId = parseId(req.query.parceiroId);
      if (!parceiroId) return res.status(400).json({ erro: "parceiroId inválido" });
      filtro.parceiroId = parceiroId;
    }

    const impressoras = await db.collection("printers").find(filtro).toArray();
    res.json(impressoras);
  })
);

// Cadastrar uma nova impressora
// Body: { parceiroId e/ou fablabId, nome, modelo, material }
// A impressora pertence a um parceiro (direto) e, opcionalmente, a um fablab.
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const db = getDB();
    const { parceiroId, fablabId, nome, modelo, material } = req.body;

    if (!nome || (!parceiroId && !fablabId)) {
      return res.status(400).json({
        erro: "Campos 'nome' e ('parceiroId' ou 'fablabId') são obrigatórios"
      });
    }

    let idParceiro = null;
    let idFablab = null;

    if (fablabId) {
      idFablab = parseId(fablabId);
      if (!idFablab) return res.status(400).json({ erro: "fablabId inválido" });

      const fablab = await db.collection("fablabs").findOne({ _id: idFablab });
      if (!fablab) return res.status(404).json({ erro: "Fablab não encontrado" });

      // Se não veio parceiroId, herda o parceiro dono do fablab
      idParceiro = fablab.parceiroId;
    }

    if (parceiroId) {
      const idInformado = parseId(parceiroId);
      if (!idInformado) return res.status(400).json({ erro: "parceiroId inválido" });

      const parceiro = await db.collection("partners").findOne({ _id: idInformado });
      if (!parceiro) return res.status(404).json({ erro: "Parceiro não encontrado" });

      idParceiro = idInformado;
    }

    // Não permite duas impressoras com o mesmo nome no mesmo parceiro
    // (collation strength 2 = ignora maiúsculas/minúsculas)
    const repetida = await db
      .collection("printers")
      .findOne(
        { parceiroId: idParceiro, nome },
        { collation: { locale: "pt", strength: 2 } }
      );
    if (repetida) {
      return res.status(409).json({ erro: "Já existe uma impressora com esse nome." });
    }

    const impressora = {
      parceiroId: idParceiro,
      fablabId: idFablab,
      nome,
      modelo: modelo || "",
      material: material || "",
      status: "livre",
      jobAtual: null,
      criadoEm: new Date(),
      ultimaAtualizacao: new Date()
    };

    const resultado = await db.collection("printers").insertOne(impressora);
    res.status(201).json({ _id: resultado.insertedId, ...impressora });
  })
);

// Enviar um job de impressão para uma impressora livre
// Body esperado: { usuarioId, arquivoModelo, duracaoEstimadaMin }
router.post(
  "/:id/imprimir",
  asyncHandler(async (req, res) => {
    const db = getDB();
    const printerId = parseId(req.params.id);
    if (!printerId) return res.status(400).json({ erro: "ID da impressora inválido" });

    const { usuarioId, arquivoModelo, duracaoEstimadaMin } = req.body;

    if (!usuarioId || !arquivoModelo) {
      return res
        .status(400)
        .json({ erro: "Campos 'usuarioId' e 'arquivoModelo' são obrigatórios" });
    }

    // Confere se o usuário existe e está ativo
    const idUsuario = parseId(usuarioId);
    if (!idUsuario) return res.status(400).json({ erro: "usuarioId inválido" });

    const usuario = await db.collection("users").findOne({ _id: idUsuario });
    if (!usuario) {
      return res.status(404).json({ erro: "Usuário não encontrado" });
    }
    if (!usuario.ativo) {
      return res.status(403).json({ erro: "Usuário inativo" });
    }

    // Confere se a impressora existe
    const impressora = await db.collection("printers").findOne({ _id: printerId });
    if (!impressora) {
      return res.status(404).json({ erro: "Impressora não encontrada" });
    }

    // 1. Cria o job na coleção de jobs
    const agora = new Date();
    const previsaoTermino = new Date(
      agora.getTime() + (duracaoEstimadaMin || 120) * 60 * 1000
    );

    const job = await db.collection("printJobs").insertOne({
      printerId,
      usuarioId: idUsuario,
      arquivoModelo,
      status: "imprimindo",
      enviadoEm: agora,
      iniciadoEm: agora,
      terminoEstimadoEm: previsaoTermino,
      terminoRealEm: null
    });

    // 2. Atualiza a impressora, mas SÓ se ela estiver livre
    //    (evita condição de corrida: dois usuários mandando ao mesmo tempo)
    const resultado = await db.collection("printers").updateOne(
      { _id: printerId, status: "livre" },
      {
        $set: {
          status: "ocupada",
          jobAtual: {
            jobId: job.insertedId,
            inicioEm: agora,
            previsaoTerminoEm: previsaoTermino
          },
          ultimaAtualizacao: agora
        }
      }
    );

    if (resultado.matchedCount === 0) {
      // Impressora não estava livre — desfaz o job criado
      await db.collection("printJobs").deleteOne({ _id: job.insertedId });
      return res.status(409).json({ erro: "Impressora não está livre no momento" });
    }

    res.status(201).json({
      jobId: job.insertedId,
      printerId,
      usuarioId: idUsuario,
      status: "imprimindo",
      previsaoTerminoEm: previsaoTermino
    });
  })
);

// Marcar impressora como livre novamente (chamado pelo OctoPrint/Moonraker
// ou por quem estiver monitorando a impressora quando o job terminar)
router.post(
  "/:id/finalizar",
  asyncHandler(async (req, res) => {
    const db = getDB();
    const printerId = parseId(req.params.id);
    if (!printerId) return res.status(400).json({ erro: "ID da impressora inválido" });

    const agora = new Date();

    const impressora = await db.collection("printers").findOne({ _id: printerId });
    if (!impressora) {
      return res.status(404).json({ erro: "Impressora não encontrada" });
    }

    if (impressora.jobAtual?.jobId) {
      await db.collection("printJobs").updateOne(
        { _id: impressora.jobAtual.jobId },
        { $set: { status: "concluido", terminoRealEm: agora } }
      );
    }

    await db.collection("printers").updateOne(
      { _id: printerId },
      { $set: { status: "livre", jobAtual: null, ultimaAtualizacao: agora } }
    );

    res.json({ status: "livre" });
  })
);

module.exports = router;
