window.API = (function () {
  const BASE = 'http://localhost:3000';

  async function request(path, options = {}) {
    let res;
    try {
      res = await fetch(BASE + path, {
        headers: { 'Content-Type': 'application/json' },
        ...options
      });
    } catch {
      throw new Error('Não foi possível conectar ao servidor. Confira se a API está rodando.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.erro || 'Erro ao falar com o servidor.');
    return data;
  }

  return {
    get: (path) => request(path),
    post: (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) })
  };
})();
