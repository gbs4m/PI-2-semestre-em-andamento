const express = require("express");
const { getDB } = require("../config/db");
const { parseId, asyncHandler } = require("../utils/helpers");

const router = express.Router();

// Listar impressoras (com filtros opcionais por status e fablab)
// Ex: GET /impressoras?status=livre&fablabId=...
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

    const impressoras = await db.collection("printers").find(filtro).toArray();
    res.json(impressoras);
  })
);

// Cadastrar uma nova impressora
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const db = getDB();
    const { fablabId, nome, modelo } = req.body;

    if (!fablabId || !nome) {
      return res
        .status(400)
        .json({ erro: "Campos 'fablabId' e 'nome' são obrigatórios" });
    }

    const idFablab = parseId(fablabId);
    if (!idFablab) return res.status(400).json({ erro: "fablabId inválido" });

    const fablab = await db.collection("fablabs").findOne({ _id: idFablab });
    if (!fablab) {
      return res.status(404).json({ erro: "Fablab não encontrado" });
    }

    const resultado = await db.collection("printers").insertOne({
      fablabId: idFablab,
      nome,
      modelo: modelo || "",
      status: "livre",
      jobAtual: null,
      ultimaAtualizacao: new Date()
    });

    res.status(201).json({ _id: resultado.insertedId, nome, status: "livre" });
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
