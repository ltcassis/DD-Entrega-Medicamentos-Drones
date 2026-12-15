const API_URL = 'http://localhost:3000';

export function getToken() {
  return localStorage.getItem('token');
}

export async function api(
  caminho: string,
  opcoes: RequestInit = {}
) {
  const token = getToken();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(opcoes.headers as Record<string, string> || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const resposta = await fetch(`${API_URL}${caminho}`, {
    ...opcoes,
    headers,
  });

  let dados;

  try {
    dados = await resposta.json();
  } catch {
    dados = {};
  }

  if (resposta.status === 401) {
    localStorage.removeItem('token');
    localStorage.removeItem('usuario');
  }

  if (!resposta.ok) {
    throw new Error(
      dados.erro || 'Erro ao comunicar com o servidor'
    );
  }

  return dados;
}