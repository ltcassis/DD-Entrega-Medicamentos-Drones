import { useEffect, useState } from 'react';
import Login from './pages/login';
import PainelPaciente from './pages/painelPaciente';
import PainelOperador from './pages/painelOperador';

type Usuario = {
  id: number;
  nome: string;
  email: string;
  tipo_usuario: string;
};

function App() {
  const [usuario, setUsuario] =
    useState<Usuario | null>(null);

  useEffect(() => {
    const usuarioSalvo =
      localStorage.getItem('usuario');

    const token =
      localStorage.getItem('token');

    if (usuarioSalvo && token) {
      try {
        setUsuario(
          JSON.parse(usuarioSalvo)
        );
      } catch {
        localStorage.removeItem('usuario');
        localStorage.removeItem('token');
      }
    }
  }, []);

  function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('usuario');

    setUsuario(null);
  }

  if (!usuario) {
    return <Login onLogin={setUsuario} />;
  }

  if (usuario.tipo_usuario === 'OPERADOR') {
    return (
      <PainelOperador
        usuario={usuario}
        onLogout={logout}
      />
    );
  }

  if (usuario.tipo_usuario === 'PACIENTE') {
    return (
      <PainelPaciente
        usuario={usuario}
        onLogout={logout}
      />
    );
  }

  return (
    <div>
      <h1>Perfil não autorizado</h1>

      <button onClick={logout}>
        Sair
      </button>
    </div>
  );
}

export default App;