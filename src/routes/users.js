const express = require("express");
const { getDB } = require("../config/db");
const { parseId, asyncHandler } = require("../utils/helpers");

const router = express.Router();

const PAPEIS_VALIDOS = ["usuario", "operador", "admin"];

// Listar usuários (filtros opcionais: ?papel=operador&fablabId=...)
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const db = getDB();
    const filtro = {};

    if (req.query.papel) filtro.papel = req.query.papel;
    if (req.query.fablabId) {
      const fablabId = parseId(req.query.fablabId);
      if (!fablabId) return res.status(400).json({ erro: "fablabId inválido" });
      filtro.fablabId = fablabId;
    }

    const usuarios = await db.collection("users").find(filtro).toArray();
    res.json(usuarios);
  })
);

// Criar um usuário
// Body: { nome, email, papel (opcional), fablabId (opcional) }
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const db = getDB();
    const { nome, email, papel, fablabId } = req.body;

    if (!nome || !email) {
      return res
        .status(400)
        .json({ erro: "Campos 'nome' e 'email' são obrigatórios" });
    }

    const papelFinal = papel || "usuario";
    if (!PAPEIS_VALIDOS.includes(papelFinal)) {
      return res.status(400).json({
        erro: `Papel inválido. Use um destes: ${PAPEIS_VALIDOS.join(", ")}`
      });
    }

    const usuario = {
      nome,
      email: String(email).trim().toLowerCase(),
      papel: papelFinal,
      ativo: true,
      criadoEm: new Date()
    };

    // fablabId é opcional: serve pra operadores que trabalham em um fablab
    if (fablabId) {
      const id = parseId(fablabId);
      if (!id) return res.status(400).json({ erro: "fablabId inválido" });

      const fablab = await db.collection("fablabs").findOne({ _id: id });
      if (!fablab) {
        return res.status(404).json({ erro: "Fablab não encontrado" });
      }
      usuario.fablabId = id;
    }

    try {
      const resultado = await db.collection("users").insertOne(usuario);
      res.status(201).json({ _id: resultado.insertedId, ...usuario });
    } catch (erro) {
      // 11000 = violação do índice único (email repetido)
      if (erro.code === 11000) {
        return res.status(409).json({ erro: "Já existe um usuário com esse email" });
      }
      throw erro;
    }
  })
);

// Buscar um usuário específico
router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const db = getDB();
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ erro: "ID inválido" });

    const usuario = await db.collection("users").findOne({ _id: id });
    if (!usuario) {
      return res.status(404).json({ erro: "Usuário não encontrado" });
    }

    res.json(usuario);
  })
);

// Histórico de impressões de um usuário (mais recentes primeiro)
router.get(
  "/:id/jobs",
  asyncHandler(async (req, res) => {
    const db = getDB();
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ erro: "ID inválido" });

    const jobs = await db
      .collection("printJobs")
      .find({ usuarioId: id })
      .sort({ enviadoEm: -1 })
      .toArray();

    res.json(jobs);
  })
);

module.exports = router;
