import { useEffect, useState } from 'react';
import Menu from '../components/menu';
import { api } from '../services/api';

type Usuario = {
  id: number;
  nome: string;
  email: string;
  tipo_usuario: string;
};

type Agendamento = {
  id: number;
  medicamento_nome?: string;
  drone_codigo?: string;
  quantidade: number;
  data_entrega: string;
  horario_inicio: string;
  horario_fim?: string | null;
  status: string;
  observacoes?: string | null;
  entrega_id?: number | null;
  rota_id?: number | null;
};

type Props = {
  usuario: Usuario;
  onLogout: () => void;
};

const nomesStatus: Record<string, string> = {
  AGUARDANDO_CONFIRMACAO: 'Aguardando confirmação',
  CONFIRMADA: 'Confirmada',
  REAGENDAMENTO_SOLICITADO: 'Reagendamento solicitado',
  EM_PREPARACAO: 'Em preparação',
  EM_ENTREGA: 'Em entrega',
  ENTREGUE: 'Entregue',
  CANCELADA: 'Cancelada',
};

function PainelPaciente({ usuario, onLogout }: Props) {
  const [aba, setAba] = useState('inicio');
  const [agendamentos, setAgendamentos] = useState<Agendamento[]>([]);
  const [mensagem, setMensagem] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [processando, setProcessando] = useState<number | null>(null);
  const [rota, setRota] = useState<any>(null);

  async function carregarDados() {
    try {
      setCarregando(true);
      const dados = await api('/agendamentos');
      setAgendamentos(Array.isArray(dados) ? dados : []);
    } catch (erro) {
      setMensagem(
        erro instanceof Error ? erro.message : 'Erro ao carregar agendamentos.'
      );
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    void carregarDados();
  }, []);

  async function responder(id: number, acao: 'confirmar' | 'reagendamento') {
    const pergunta = acao === 'confirmar'
      ? 'Confirma que haverá alguém disponível para receber o medicamento?'
      : 'Deseja solicitar o reagendamento desta entrega?';

    if (!window.confirm(pergunta)) return;

    try {
      setProcessando(id);
      setMensagem('');

      await api(`/agendamentos/${id}/${acao}`, {
        method: 'PATCH',
      });

      setMensagem(
        acao === 'confirmar'
          ? 'Agendamento confirmado com sucesso.'
          : 'Reagendamento solicitado. Aguarde uma nova proposta.'
      );

      await carregarDados();
    } catch (erro) {
      setMensagem(
        erro instanceof Error ? erro.message : 'Não foi possível registrar a resposta.'
      );
    } finally {
      setProcessando(null);
    }
  }

  async function verRota(entregaId: number) {
    try {
      setMensagem('');
      setRota(await api(`/rotas/entrega/${entregaId}`));
    } catch (erro) {
      setRota(null);
      setMensagem(
        erro instanceof Error ? erro.message : 'Rota ainda não disponível.'
      );
    }
  }

  function dataBR(data: string) {
    if (!data) return '-';
    const dia = data.slice(0, 10);
    const partes = dia.split('-');
    return partes.length === 3
      ? `${partes[2]}/${partes[1]}/${partes[0]}`
      : data;
  }

  const aguardando = agendamentos.filter(
    a => a.status === 'AGUARDANDO_CONFIRMACAO'
  ).length;

  const emAndamento = agendamentos.filter(
    a => ['EM_PREPARACAO', 'EM_ENTREGA'].includes(a.status)
  ).length;

  const concluidas = agendamentos.filter(
    a => a.status === 'ENTREGUE'
  ).length;

  const lista = aba === 'entregas'
    ? agendamentos.filter(a =>
        ['EM_PREPARACAO', 'EM_ENTREGA', 'ENTREGUE'].includes(a.status)
      )
    : agendamentos;

  return (
    <div>
      <Menu
        titulo="Área do Paciente"
        nomeUsuario={usuario.nome}
        onLogout={onLogout}
      />

      <div className="layout">
        <aside className="menu-lateral">
          <button onClick={() => setAba('inicio')}>Início</button>
          <button onClick={() => setAba('agendamentos')}>
            Meus agendamentos
          </button>
          <button onClick={() => setAba('entregas')}>
            Minhas entregas
          </button>
        </aside>

        <main className="conteudo">
          {mensagem && <div className="mensagem">{mensagem}</div>}

          {aba === 'inicio' && (
            <>
              <h1>Olá, {usuario.nome}</h1>
              <p>
                Acompanhe seus agendamentos e entregas de medicamentos pelo DD.
              </p>

              <div className="cards-resumo">
                {[
                  ['Agendamentos', agendamentos.length],
                  ['Aguardando confirmação', aguardando],
                  ['Entregas em andamento', emAndamento],
                  ['Entregas concluídas', concluidas],
                ].map(([titulo, valor]) => (
                  <div className="card-resumo" key={titulo}>
                    <strong>{valor}</strong>
                    <span>{titulo}</span>
                  </div>
                ))}
              </div>

              <div style={{ marginTop: 24 }}>
                <button
                  className="botao-principal"
                  onClick={() => setAba('agendamentos')}
                >
                  Ver meus agendamentos
                </button>
              </div>
            </>
          )}

          {aba !== 'inicio' && (
            <section>
              <h1>
                {aba === 'agendamentos'
                  ? 'Meus agendamentos'
                  : 'Minhas entregas'}
              </h1>

              <p>
                {aba === 'agendamentos'
                  ? 'Consulte as propostas e confirme sua disponibilidade.'
                  : 'Acompanhe a preparação e o andamento das entregas.'}
              </p>

              <button
                className="botao-secundario"
                onClick={carregarDados}
                disabled={carregando}
              >
                {carregando ? 'Atualizando...' : 'Atualizar'}
              </button>

              {lista.length === 0 && (
                <p style={{ marginTop: 20 }}>
                  Nenhum registro disponível.
                </p>
              )}

              <div className="cards-lista" style={{ marginTop: 20 }}>
                {lista.map(a => (
                  <div className="card-item" key={a.id}>
                    <h3>Agendamento #{a.id}</h3>

                    <p>
                      <strong>Medicamento:</strong>{' '}
                      {a.medicamento_nome || `ID ${a.id}`}
                    </p>

                    <p>
                      <strong>Quantidade:</strong> {a.quantidade}
                    </p>

                    <p>
                      <strong>Data:</strong> {dataBR(a.data_entrega)}
                    </p>

                    <p>
                      <strong>Horário:</strong>{' '}
                      {a.horario_inicio?.slice(0, 5)}
                      {a.horario_fim
                        ? ` às ${a.horario_fim.slice(0, 5)}`
                        : ''}
                    </p>

                    <p>
                      <strong>Drone:</strong>{' '}
                      {a.drone_codigo || 'Não informado'}
                    </p>

                    <p>
                      <strong>Situação:</strong>{' '}
                      <span className={`status ${a.status}`}>
                        {nomesStatus[a.status] || a.status}
                      </span>
                    </p>

                    {a.status === 'AGUARDANDO_CONFIRMACAO' && (
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        <button
                          className="botao-principal"
                          disabled={processando === a.id}
                          onClick={() => responder(a.id, 'confirmar')}
                        >
                          Confirmar entrega
                        </button>

                        <button
                          className="botao-secundario"
                          disabled={processando === a.id}
                          onClick={() => responder(a.id, 'reagendamento')}
                        >
                          Solicitar reagendamento
                        </button>
                      </div>
                    )}

                    {a.entrega_id && a.rota_id && (
                      <button
                        className="botao-secundario"
                        onClick={() => verRota(a.entrega_id!)}
                      >
                        Ver rota
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {rota && (
                <div className="card-item" style={{ marginTop: 20 }}>
                  <h2>Informações da rota</h2>
                  <p><strong>Simulação acadêmica:</strong> distância em linha reta; não é localização em tempo real nem autorização de voo.</p>
                  <p>
                    <strong>Distância estimada:</strong>{' '}
                    {rota.distancia_estimada_km ?? 'Não calculada'} km
                  </p>
                  <p>
                    <strong>Tempo estimado:</strong>{' '}
                    {rota.tempo_estimado_min ?? 'Não calculado'} minutos
                  </p>
                  <p>
                    <strong>Origem:</strong>{' '}
                    {rota.origem_latitude}, {rota.origem_longitude}
                  </p>
                  <p>
                    <strong>Destino:</strong>{' '}
                    {rota.destino_latitude}, {rota.destino_longitude}
                  </p>
                  <button
                    className="botao-secundario"
                    onClick={() => setRota(null)}
                  >
                    Fechar
                  </button>
                </div>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}

export default PainelPaciente;