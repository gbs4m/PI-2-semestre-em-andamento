const { MongoClient } = require("mongodb");

let db = null;
let client = null;

async function connectDB() {
  if (db) return db;

  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error("MONGO_URI não definida no .env");
  }

  client = new MongoClient(uri);
  await client.connect();

  // O nome do banco já vai embutido na URI (depois da última "/"),
  // mas se preferir forçar um nome fixo, troque por client.db("fablabsdb")
  db = client.db();

  console.log("Conectado ao MongoDB Atlas!");

  // Garante os índices essenciais toda vez que o servidor sobe
  await db.collection("printers").createIndex({ status: 1 });
  await db.collection("printers").createIndex({ fablabId: 1 });
  await db.collection("printers").createIndex({ parceiroId: 1 });
  await db.collection("printJobs").createIndex({ printerId: 1 });
  await db.collection("printJobs").createIndex({ status: 1 });
  await db.collection("printJobs").createIndex({ usuarioId: 1, enviadoEm: -1 });

  // Email único: impede dois usuários com o mesmo email
  await db.collection("users").createIndex({ email: 1 }, { unique: true });

  return db;
}

function getDB() {
  if (!db) {
    throw new Error("Banco ainda não conectado. Chame connectDB() primeiro.");
  }
  return db;
}

module.exports = { connectDB, getDB };
