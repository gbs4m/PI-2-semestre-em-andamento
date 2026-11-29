const { ObjectId } = require("mongodb");

// Converte um texto em ObjectId. Se o texto não for um ID válido
// (ex: faltou um caractere ao copiar), devolve null em vez de dar erro.
function parseId(valor) {
  if (typeof valor === "string" && ObjectId.isValid(valor) && valor.length === 24) {
    return new ObjectId(valor);
  }
  return null;
}

// Envolve uma rota assíncrona pra que qualquer erro vá pro tratador
// de erros do servidor, em vez de derrubar o programa inteiro.
const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

module.exports = { parseId, asyncHandler };
