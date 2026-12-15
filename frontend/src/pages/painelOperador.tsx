import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../services/api';
import Operacoes from '../components/Operacoes';
import ControleBateria from '../components/ControleBateria';
import Notificacoes from '../components/Notificacoes';

type Usuario = { id: number; nome: string; email: string; tipo_usuario: string };
type Props = { usuario: Usuario; onLogout: () => void };
type Registro = Record<string, any>;
type Aba = 'inicio' | 'agendamentos' | 'medicamentos' | 'drones' | 'entregas' | 'operacao' | 'notificacoes';

const rotulos: Record<string, string> = {
  AGUARDANDO_CONFIRMACAO: 'Aguardando confirmação', CONFIRMADA: 'Confirmada',
  REAGENDAMENTO_SOLICITADO: 'Reagendamento solicitado', EM_PREPARACAO: 'Em preparação',
  EM_ENTREGA: 'Em entrega', ENTREGUE: 'Entregue', CANCELADA: 'Cancelada',
  DISPONIVEL: 'Disponível', MANUTENCAO: 'Manutenção',
};
const opcoesStatus: Record<string, string[]> = {
  CONFIRMADA: ['EM_PREPARACAO', 'CANCELADA'],
  EM_PREPARACAO: ['EM_ENTREGA', 'CANCELADA'],
  EM_ENTREGA: ['ENTREGUE'],
  AGUARDANDO_CONFIRMACAO: ['CANCELADA'],
  REAGENDAMENTO_SOLICITADO: ['CANCELADA'],
};
const vazio = { paciente_id: '', medicamento_id: '', drone_id: '', quantidade: '1', data_entrega: '', horario_inicio: '10:00', horario_fim: '11:00', observacoes: '' };
const dataBR = (valor: any) => {
  if (!valor) return '—';
  const s = String(valor);
  const dia = s.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(dia)) return `${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}`;
  return s;
};
const hora = (v: any) => String(v || '').slice(0, 5) || '—';
const lista = (v: any): Registro[] => Array.isArray(v) ? v : Array.isArray(v?.dados) ? v.dados : Array.isArray(v?.registros) ? v.registros : Array.isArray(v?.agendamentos) ? v.agendamentos : Array.isArray(v?.pacientes) ? v.pacientes : Array.isArray(v?.entregas) ? v.entregas : [];
const nomePaciente = (p: Registro) => p.paciente_nome || p.nome_paciente || p.nome || `Paciente #${p.paciente_id || p.id}`;
const nomeMedicamento = (m: Registro) => m.medicamento_nome || m.nome_medicamento || m.nome || `Medicamento #${m.medicamento_id || m.id}`;
const codigoDrone = (d: Registro) => d.drone_codigo || d.codigo_drone || d.codigo || `Drone #${d.drone_id || d.id}`;

export default function PainelOperador({ usuario, onLogout }: Props) {
  const [aba, setAba] = useState<Aba>('inicio');
  const [agendamentos, setAgendamentos] = useState<Registro[]>([]);
  const [pacientes, setPacientes] = useState<Registro[]>([]);
  const [medicamentos, setMedicamentos] = useState<Registro[]>([]);
  const [drones, setDrones] = useState<Registro[]>([]);
  const [entregas, setEntregas] = useState<Registro[]>([]);
  const [form, setForm] = useState({ ...vazio });
  const [editando, setEditando] = useState<number | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro('');
    const requisicoes = await Promise.allSettled([
      api('/agendamentos'), api('/pacientes'), api('/medicamentos'), api('/drones'), api('/entregas'),
    ]);
    const setters = [setAgendamentos, setPacientes, setMedicamentos, setDrones, setEntregas];
    requisicoes.forEach((r, i) => { if (r.status === 'fulfilled') setters[i](lista(r.value)); });
    const falhas = requisicoes.map((r, i) => r.status === 'rejected' ? ['agendamentos', 'pacientes', 'medicamentos', 'drones', 'entregas'][i] : null).filter(Boolean);
    if (falhas.length) setErro(`Não foi possível carregar: ${falhas.join(', ')}. Confira a API e a autenticação.`);
    setCarregando(false);
  }, []);

  useEffect(() => { void carregar(); }, [carregar]);

  const resumo = useMemo(() => ({
    aguardando: agendamentos.filter(a => a.status === 'AGUARDANDO_CONFIRMACAO').length,
    confirmados: agendamentos.filter(a => a.status === 'CONFIRMADA').length,
    reagendar: agendamentos.filter(a => a.status === 'REAGENDAMENTO_SOLICITADO').length,
    andamento: agendamentos.filter(a => ['EM_PREPARACAO', 'EM_ENTREGA'].includes(a.status)).length,
    entregues: agendamentos.filter(a => a.status === 'ENTREGUE').length,
  }), [agendamentos]);

  function atualizarForm(campo: keyof typeof vazio, valor: string) { setForm(f => ({ ...f, [campo]: valor })); }
  function novo() { setEditando(null); setForm({ ...vazio }); setAba('agendamentos'); setErro(''); setAviso(''); }
  function iniciarReagendamento(a: Registro) {
    setEditando(Number(a.id));
    setForm({ paciente_id: String(a.paciente_id), medicamento_id: String(a.medicamento_id), drone_id: String(a.drone_id), quantidade: String(a.quantidade || 1), data_entrega: String(a.data_entrega || '').slice(0, 10), horario_inicio: hora(a.horario_inicio), horario_fim: hora(a.horario_fim) === '—' ? '' : hora(a.horario_fim), observacoes: String(a.observacoes || '') });
    setAba('agendamentos'); setErro(''); setAviso('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  async function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErro(''); setAviso('');
    if (!form.paciente_id || !form.medicamento_id || !form.drone_id || !form.data_entrega || !form.horario_inicio) { setErro('Preencha todos os campos obrigatórios.'); return; }
    if (form.horario_fim && form.horario_fim <= form.horario_inicio) { setErro('O horário final deve ser posterior ao inicial.'); return; }
    const payload = editando ? {
      drone_id: Number(form.drone_id), data_entrega: form.data_entrega, horario_inicio: form.horario_inicio,
      horario_fim: form.horario_fim || null,
    } : {
      paciente_id: Number(form.paciente_id), medicamento_id: Number(form.medicamento_id), drone_id: Number(form.drone_id),
      quantidade: Number(form.quantidade), data_entrega: form.data_entrega, horario_inicio: form.horario_inicio,
      horario_fim: form.horario_fim || null, observacoes: form.observacoes.trim() || null,
    };
    try {
      setSalvando(true);
      const resposta = editando
        ? await api(`/agendamentos/${editando}/reagendar`, { method: 'PATCH', body: JSON.stringify(payload) })
        : await api('/agendamentos', { method: 'POST', body: JSON.stringify(payload) });
      setAviso(editando ? 'Nova proposta registrada. Aguardando confirmação do paciente.' : 'Agendamento registrado. Aguardando confirmação do paciente.');
      if (resposta?.notificacao?.status === 'FALHA') setAviso('Agendamento salvo, mas o e-mail não foi enviado. Verifique a configuração SMTP.');
      setForm({ ...vazio }); setEditando(null); await carregar();
    } catch (e: any) { setErro(e?.message || 'Não foi possível salvar.'); }
    finally { setSalvando(false); }
  }
  async function mudarStatus(a: Registro, status: string) {
    if (!window.confirm(`Alterar o agendamento #${a.id} para “${rotulos[status] || status}”?`)) return;
    setErro(''); setAviso('');
    try {
      setSalvando(true);
      await api(`/agendamentos/${a.id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      setAviso(`Agendamento #${a.id}: ${rotulos[status] || status}.`);
      await carregar();
    } catch (e: any) { setErro(e?.message || 'Falha ao atualizar o agendamento.'); }
    finally { setSalvando(false); }
  }

  const menu: { id: Aba; texto: string }[] = [
    { id: 'inicio', texto: 'Visão geral' }, { id: 'agendamentos', texto: 'Agendamentos' },
    { id: 'medicamentos', texto: 'Medicamentos' }, { id: 'drones', texto: 'Drones' }, { id: 'entregas', texto: 'Entregas' }, { id: 'operacao', texto: 'Planejamento e aprovações' }, { id: 'notificacoes', texto: 'Notificações' },
  ];
  const cartao = (numero: number, texto: string) => <div style={s.card}><strong style={s.numero}>{numero}</strong><span style={s.muted}>{texto}</span></div>;
  const titulo = (t: string, descricao: string) => <><h1 style={s.h1}>{t}</h1><p style={s.descricao}>{descricao}</p></>;

  return <div style={s.app}>
    <header style={s.topo}><div style={s.marca}>DD <span style={{ fontSize: 13, fontWeight: 400, marginLeft: 15 }}>Painel do Operador</span></div><div style={s.topoDireita}><span>{usuario.nome}</span><button style={s.botaoEscuro} onClick={onLogout}>Sair</button></div></header>
    <div style={s.corpo}>
      <aside style={s.sidebar}>{menu.map(item => <button key={item.id} onClick={() => { setAba(item.id); setErro(''); setAviso(''); }} style={{ ...s.nav, ...(aba === item.id ? s.navAtivo : {}) }}>{item.texto}</button>)}</aside>
      <main style={s.main}>
        <div style={s.barraAcoes}><span style={s.muted}>Gestão de entregas de medicamentos por drones</span><button style={s.botaoSecundario} onClick={() => void carregar()} disabled={carregando}>{carregando ? 'Atualizando...' : 'Atualizar dados'}</button></div>
        {erro && <div role="alert" style={s.erro}>{erro}</div>}
        {aviso && <div role="status" style={s.sucesso}>{aviso}</div>}
        {aba === 'inicio' && <>{titulo('Visão geral', 'Acompanhe os agendamentos e as etapas de entrega.')}
          <div style={s.cards}>{cartao(resumo.aguardando, 'Aguardando confirmação')}{cartao(resumo.confirmados, 'Confirmados')}{cartao(resumo.reagendar, 'Reagendamentos solicitados')}{cartao(resumo.andamento, 'Em preparação ou entrega')}{cartao(resumo.entregues, 'Entregues')}{cartao(drones.filter(d => d.status === 'DISPONIVEL').length, 'Drones disponíveis')}</div>
          <div style={s.painel}><h2 style={s.h2}>Próximas ações</h2><p>O operador propõe uma entrega, o paciente confirma a disponibilidade e o operador acompanha a preparação e a conclusão.</p><button style={s.botaoPrimario} onClick={novo}>Criar agendamento</button></div>
        </>}
        {aba === 'agendamentos' && <>{titulo('Agendamentos', 'Cadastre propostas, acompanhe respostas e gerencie o fluxo de entrega.')}
          <form onSubmit={salvar} style={s.painel}>
            <div style={s.tituloLinha}><h2 style={s.h2}>{editando ? `Repropor agendamento #${editando}` : 'Novo agendamento'}</h2>{editando && <button type="button" style={s.botaoSecundario} onClick={novo}>Cancelar edição</button>}</div>
            <div style={s.formGrid}>
              <label style={s.label}>Paciente *<select style={s.campo} value={form.paciente_id} disabled={!!editando} onChange={e => atualizarForm('paciente_id', e.target.value)}><option value="">Selecione o paciente</option>{pacientes.filter(p => p.ativo !== false).map(p => <option key={p.id} value={p.id}>{nomePaciente(p)} (#{p.id})</option>)}</select></label>
              <label style={s.label}>Medicamento *<select style={s.campo} value={form.medicamento_id} disabled={!!editando} onChange={e => atualizarForm('medicamento_id', e.target.value)}><option value="">Selecione o medicamento</option>{medicamentos.filter(m => m.ativo !== false).map(m => <option key={m.id} value={m.id}>{nomeMedicamento(m)}</option>)}</select></label>
              <label style={s.label}>Drone *<select style={s.campo} value={form.drone_id} onChange={e => atualizarForm('drone_id', e.target.value)}><option value="">Selecione o drone</option>{drones.filter(d => d.status === 'DISPONIVEL' || String(d.id) === form.drone_id).map(d => <option key={d.id} value={d.id}>{codigoDrone(d)} — {rotulos[d.status] || d.status} — bateria {d.bateria ?? '?'}%</option>)}</select></label>
              <label style={s.label}>Quantidade *<input style={s.campo} type="number" min="1" step="1" value={form.quantidade} disabled={!!editando} onChange={e => atualizarForm('quantidade', e.target.value)} /></label>
              <label style={s.label}>Data *<input style={s.campo} type="date" value={form.data_entrega} onChange={e => atualizarForm('data_entrega', e.target.value)} /></label>
              <label style={s.label}>Início da janela *<input style={s.campo} type="time" value={form.horario_inicio} onChange={e => atualizarForm('horario_inicio', e.target.value)} /></label>
              <label style={s.label}>Fim da janela<input style={s.campo} type="time" value={form.horario_fim} onChange={e => atualizarForm('horario_fim', e.target.value)} /></label>
              {!editando && <label style={s.label}>Observações<input style={s.campo} value={form.observacoes} onChange={e => atualizarForm('observacoes', e.target.value)} placeholder="Informações operacionais (opcional)" /></label>}
            </div>
            <p style={{ ...s.muted, margin: '14px 0' }}>O agendamento será enviado para confirmação do paciente. O drone não deve iniciar a entrega antes da etapa operacional.</p>
            <button style={s.botaoPrimario} type="submit" disabled={salvando}>{salvando ? 'Salvando...' : editando ? 'Enviar nova proposta' : 'Registrar proposta'}</button>
          </form>
          <div style={s.painel}><h2 style={s.h2}>Agendamentos registrados ({agendamentos.length})</h2>
            {agendamentos.length === 0 ? <p style={s.muted}>Nenhum agendamento cadastrado.</p> : <div style={s.tabelaScroll}><table style={s.tabela}><thead><tr>{['ID', 'Paciente', 'Medicamento', 'Data / horário', 'Drone', 'Situação', 'Ações'].map(c => <th key={c} style={s.th}>{c}</th>)}</tr></thead><tbody>{agendamentos.map(a => <tr key={a.id}><td style={s.td}>#{a.id}</td><td style={s.td}>{nomePaciente(a)}</td><td style={s.td}>{nomeMedicamento(a)}</td><td style={s.td}>{dataBR(a.data_entrega)}<div style={s.muted}>{hora(a.horario_inicio)}–{hora(a.horario_fim)}</div></td><td style={s.td}>{codigoDrone(a)}</td><td style={s.td}><span style={s.status}>{rotulos[a.status] || a.status}</span></td><td style={s.td}><div style={s.acoes}>{a.status === 'REAGENDAMENTO_SOLICITADO' && <button style={s.botaoSecundario} onClick={() => iniciarReagendamento(a)}>Propor nova data</button>}{(opcoesStatus[a.status] || []).map(st => <button key={st} disabled={salvando} style={st === 'CANCELADA' ? s.botaoSecundario : s.botaoPrimarioPequeno} onClick={() => void mudarStatus(a, st)}>{rotulos[st]}</button>)}</div></td></tr>)}</tbody></table></div>}
          </div>
        </>}
        {aba === 'medicamentos' && <>{titulo('Medicamentos', 'Catálogo de medicamentos cadastrados no sistema.')}<div style={s.painel}><div style={s.tabelaScroll}><table style={s.tabela}><thead><tr><th style={s.th}>ID</th><th style={s.th}>Medicamento</th><th style={s.th}>Princípio ativo</th><th style={s.th}>Situação</th></tr></thead><tbody>{medicamentos.map(m => <tr key={m.id}><td style={s.td}>#{m.id}</td><td style={s.td}>{m.nome}</td><td style={s.td}>{m.principio_ativo || '—'}</td><td style={s.td}>{m.ativo === false ? 'Inativo' : 'Ativo'}</td></tr>)}</tbody></table></div></div></>}
        {aba === 'drones' && <ControleBateria drones={drones as any[]} onAtualizar={carregar} />}
        {aba === 'operacao' && <Operacoes agendamentos={agendamentos} pacientes={pacientes} drones={drones} onAtualizar={carregar} />}
        {aba === 'notificacoes' && <Notificacoes />}
        {aba === 'entregas' && <>{titulo('Entregas', 'Acompanhe os registros de entrega e seus estados operacionais.')}<div style={s.painel}>{entregas.length === 0 ? <p style={s.muted}>Nenhuma entrega cadastrada.</p> : <div style={s.tabelaScroll}><table style={s.tabela}><thead><tr>{['ID', 'Agendamento', 'Drone', 'Situação', 'Saída', 'Conclusão'].map(t => <th style={s.th} key={t}>{t}</th>)}</tr></thead><tbody>{entregas.map(e => <tr key={e.id}><td style={s.td}>#{e.id}</td><td style={s.td}>{e.agendamento_id ? `#${e.agendamento_id}` : 'Legado'}</td><td style={s.td}>{e.drone_codigo || e.codigo_drone || e.drone_id || '—'}</td><td style={s.td}>{rotulos[e.status] || e.status}</td><td style={s.td}>{e.data_saida ? new Date(e.data_saida).toLocaleString('pt-BR') : '—'}</td><td style={s.td}>{e.data_entrega ? new Date(e.data_entrega).toLocaleString('pt-BR') : '—'}</td></tr>)}</tbody></table></div>}</div></>}
      </main>
    </div>
  </div>;
}

const s: Record<string, React.CSSProperties> = {
  app: { minHeight: '100vh', background: '#f3f3f3', color: '#111', fontFamily: 'Arial, Helvetica, sans-serif' },
  topo: { background: '#111', color: 'white', borderBottom: '4px solid #c00', minHeight: 76, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '14px 30px', flexWrap: 'wrap' },
  marca: { fontSize: 26, fontWeight: 800 }, topoDireita: { display: 'flex', alignItems: 'center', gap: 18 },
  corpo: { display: 'flex', minHeight: 'calc(100vh - 80px)' }, sidebar: { width: 250, flexShrink: 0, background: '#1b1b1b', padding: '22px 14px', display: 'flex', flexDirection: 'column', gap: 6 },
  nav: { background: 'transparent', border: 0, borderLeft: '3px solid transparent', color: 'white', textAlign: 'left', padding: '16px 14px', cursor: 'pointer', fontSize: 16, borderRadius: 5 },
  navAtivo: { background: '#303030', borderLeftColor: '#c00' }, main: { flex: 1, minWidth: 0, padding: '28px 34px' },
  barraAcoes: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 20 },
  h1: { fontSize: 32, margin: '0 0 10px', lineHeight: 1.2 }, h2: { fontSize: 21, margin: '0 0 20px' }, descricao: { margin: '0 0 26px', color: '#4b5563' },
  cards: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 18, marginBottom: 25 },
  card: { background: 'white', borderTop: '4px solid #c00', borderRadius: 11, padding: 24, display: 'flex', flexDirection: 'column', gap: 10, boxShadow: '0 5px 20px #0000000a' },
  numero: { color: '#c00', fontSize: 34 }, muted: { color: '#666', fontSize: 14 }, painel: { background: 'white', border: '1px solid #e2e2e2', borderRadius: 12, padding: 24, marginBottom: 24, boxShadow: '0 5px 20px #00000008' },
  tituloLinha: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  formGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 16 }, label: { display: 'flex', flexDirection: 'column', gap: 7, fontWeight: 600, fontSize: 14 },
  campo: { padding: '12px 11px', border: '1px solid #ccc', borderRadius: 7, background: 'white', color: '#111', width: '100%', boxSizing: 'border-box', fontSize: 15 },
  botaoPrimario: { background: '#c00', color: 'white', border: 0, borderRadius: 7, padding: '12px 18px', fontWeight: 700, cursor: 'pointer' },
  botaoPrimarioPequeno: { background: '#c00', color: 'white', border: 0, borderRadius: 6, padding: '9px 11px', fontWeight: 700, cursor: 'pointer', fontSize: 12 },
  botaoSecundario: { background: 'white', color: '#111', border: '1px solid #ccc', borderRadius: 7, padding: '10px 14px', cursor: 'pointer' },
  botaoEscuro: { background: 'transparent', color: 'white', border: '1px solid #555', borderRadius: 7, padding: '11px 17px', cursor: 'pointer' },
  erro: { background: '#fee2e2', color: '#991b1b', padding: 15, borderRadius: 7, marginBottom: 20 },
  sucesso: { background: '#edf7ee', color: '#166534', padding: 15, borderRadius: 7, marginBottom: 20 },
  tabelaScroll: { overflowX: 'auto' }, tabela: { width: '100%', borderCollapse: 'collapse', minWidth: 720, fontSize: 14 },
  th: { background: '#1c1c1c', color: 'white', padding: '14px 12px', textAlign: 'left', whiteSpace: 'nowrap' },
  td: { padding: '14px 12px', borderBottom: '1px solid #e5e5e5', verticalAlign: 'middle' },
  status: { fontWeight: 700, fontSize: 12 }, acoes: { display: 'flex', gap: 7, flexWrap: 'wrap', minWidth: 160 },
};
