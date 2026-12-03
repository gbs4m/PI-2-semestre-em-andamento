require("dotenv").config();
const { createApiServer } = require("../../src/http");
const { connectDB } = require("./config/db");

const partnersRoutes = require("./routes/partners");
const fablabsRoutes = require("./routes/fablabs");
const printersRoutes = require("./routes/printers");
const usersRoutes = require("./routes/users");

const app = createApiServer([
  ["/parceiros", partnersRoutes],
  ["/fablabs", fablabsRoutes],
  ["/impressoras", printersRoutes],
  ["/usuarios", usersRoutes]
]);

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
