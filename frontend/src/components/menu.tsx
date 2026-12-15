type Props = {
  titulo: string;
  nomeUsuario: string;
  onLogout: () => void;
};

function Menu({
  titulo,
  nomeUsuario,
  onLogout,
}: Props) {
  return (
    <header className="topo">
      <div>
        <strong>DD - Dronlivery</strong>
        <span className="titulo-painel">{titulo}</span>
      </div>

      <div className="usuario-topo">
        <span>{nomeUsuario}</span>

        <button
          className="botao-secundario"
          onClick={onLogout}
        >
          Sair
        </button>
      </div>
    </header>
  );
}

export default Menu;