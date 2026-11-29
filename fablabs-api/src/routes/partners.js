const express = require("express");
const { getDB } = require("../config/db");
const { parseId, asyncHandler } = require("../utils/helpers");

const router = express.Router();

// Listar todos os parceiros
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const db = getDB();
    const partners = await db.collection("partners").find().toArray();
    res.json(partners);
  })
);

// Criar um novo parceiro
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const db = getDB();
    const { nome, contato } = req.body;

    if (!nome) {
      return res.status(400).json({ erro: "Campo 'nome' é obrigatório" });
    }

    const resultado = await db.collection("partners").insertOne({
      nome,
      contato: contato || {},
      criadoEm: new Date()
    });

    res.status(201).json({ _id: resultado.insertedId, nome, contato });
  })
);

// Buscar um parceiro específico
router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const db = getDB();
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ erro: "ID inválido" });

    const partner = await db.collection("partners").findOne({ _id: id });
    if (!partner) {
      return res.status(404).json({ erro: "Parceiro não encontrado" });
    }

    res.json(partner);
  })
);

module.exports = router;
