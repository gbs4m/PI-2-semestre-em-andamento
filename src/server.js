require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { connectDB } = require("./config/db");

const partnersRoutes = require("./routes/partners");
const fablabsRoutes = require("./routes/fablabs");
const printersRoutes = require("./routes/printers");
const usersRoutes = require("./routes/users");

const app = express();
app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.json({ status: "API do sistema de fablabs no ar" });
});

app.use("/parceiros", partnersRoutes);
app.use("/fablabs", fablabsRoutes);
app.use("/impressoras", printersRoutes);
app.use("/usuarios", usersRoutes);

// Tratador de erros: qualquer erro inesperado nas rotas cai aqui,
// devolve uma resposta e o servidor continua de pé.
app.use((erro, req, res, next) => {
  console.error("Erro na requisição:", erro);
  res.status(500).json({ erro: "Erro interno do servidor" });
});

const PORT = process.env.PORT || 3000;

connectDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Servidor rodando em http://localhost:${PORT}`);
    });
  })
  .catch((erro) => {
    console.error("Erro ao conectar ao MongoDB:", erro);
    process.exit(1);
  });
