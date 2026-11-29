const express = require("express");
const { getDB } = require("../config/db");
const { parseId, asyncHandler } = require("../utils/helpers");

const router = express.Router();

// Listar todos os fablabs (opcionalmente filtrando por parceiro)
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const db = getDB();
    const filtro = {};

    if (req.query.parceiroId) {
      const parceiroId = parseId(req.query.parceiroId);
      if (!parceiroId) return res.status(400).json({ erro: "parceiroId inválido" });
      filtro.parceiroId = parceiroId;
    }

    const fablabs = await db.collection("fablabs").find(filtro).toArray();
    res.json(fablabs);
  })
);

// Criar um novo fablab vinculado a um parceiro
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const db = getDB();
    const { parceiroId, nome, endereco } = req.body;

    if (!parceiroId || !nome) {
      return res
        .status(400)
        .json({ erro: "Campos 'parceiroId' e 'nome' são obrigatórios" });
    }

    const idParceiro = parseId(parceiroId);
    if (!idParceiro) return res.status(400).json({ erro: "parceiroId inválido" });

    const parceiro = await db.collection("partners").findOne({ _id: idParceiro });
    if (!parceiro) {
      return res.status(404).json({ erro: "Parceiro não encontrado" });
    }

    const resultado = await db.collection("fablabs").insertOne({
      parceiroId: idParceiro,
      nome,
      endereco: endereco || "",
      ativo: true
    });

    res.status(201).json({ _id: resultado.insertedId, nome, parceiroId });
  })
);

module.exports = router;
