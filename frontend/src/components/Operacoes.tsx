import { useMemo, useState } from 'react';
import { api } from '../services/api';

type Registro = Record<string, any>;
type Props = { agendamentos: Registro[]; pacientes: Registro[]; drones: Registro[]; onAtualizar: () => Promise<void> };
const input: React.CSSProperties = { padding: 10, border: '1px solid #bbb', borderRadius: 6, width: '100%', boxSizing: 'border-box' };
const card: React.CSSProperties = { background: 'white', border: '1px solid #ddd', borderRadius: 10, padding: 22, marginBottom: 18 };
const button: React.CSSProperties = { background: '#c00', border: 0, borderRadius: 6, color: '#fff', padding: '11px 15px', cursor: 'pointer', fontWeight: 700, marginTop: 10 };
const label: React.CSSProperties = { display: 'block', marginBottom: 8, fontWeight: 600 };

export default function Operacoes({ agendamentos, pacientes, drones, onAtualizar }: Props) {
  const [agId, setAgId] = useState('');
  const [pacId, setPacId] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [justificativa, setJustificativa] = useState('Conferido visualmente no mapa para demonstração');
  const [resultado, setResultado] = useState<Registro | null>(null);
  const [viabilidade, setViabilidade] = useState<Registro | null>(null);
  const [aprovacoes, setAprovacoes] = useState<Registro | null>(null);
  const [geocode, setGeocode] = useState<Registro | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  const ag = useMemo(() => agendamentos.find(a => String(a.id) === agId), [agendamentos, agId]);
  const p = useMemo(() => pacientes.find(x => String(x.id) === pacId), [pacientes, pacId]);
  const drone = drones.find(d => Number(d.id) === Number(ag?.drone_id));
  async function executar(fn: () => Promise<void>) {
    setOcupado(true); setMensagem(''); setErro('');
    try { await fn(); } catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível completar a operação'); }
    finally { setOcupado(false); }
  }
  function selecionarPaciente(id: string) {
    setPacId(id); const achado = pacientes.find(x => String(x.id) === id);
    setLatitude(achado?.latitude != null ? String(achado.latitude) : '');
    setLongitude(achado?.longitude != null ? String(achado.longitude) : '');
    setGeocode(null);
  }
  const endereco = p ? `${p.logradouro || ''}, ${p.numero || ''} — ${p.bairro || ''}, ${p.cidade || ''} / ${p.estado || ''}, CEP ${p.cep || ''}` : '';
  return <div>
    <h1>Planejamento e aprovações</h1>
    <p>Gerencie a localização, o planejamento e os registros internos de aprovação das entregas.</p>
    {erro && <p role="alert" style={{ color: '#9b111e', background: '#ffe8e8', padding: 12 }}>{erro}</p>}
    {mensagem && <p role="status" style={{ background: '#e7f8e9', padding: 12 }}>{mensagem}</p>}
    <section style={card}>
      <h2>1. Endereço e localização do paciente</h2>
      <label style={label}>Paciente</label>
      <select style={input} value={pacId} onChange={e => selecionarPaciente(e.target.value)}><option value="">Escolher paciente</option>{pacientes.map(x => <option key={x.id} value={x.id}>{x.nome || 'Paciente'} (#{x.id})</option>)}</select>
      {p && <><p><b>CEP + número cadastrado:</b> {endereco}</p>
        <p><b>Coordenadas salvas:</b> {p.latitude ?? 'Não informada'}, {p.longitude ?? 'Não informada'} | Fonte: {p.localizacao_metodo || 'Legado / não verificada'}</p>
        <p>O CEP preenche os dados da rua; o número do imóvel é informado manualmente. Para endereço fictício, é possível consultar a geocodificação ou confirmar um ponto no mapa.</p>
        <button style={button} disabled={ocupado} onClick={() => void executar(async () => {
          if (!window.confirm('Confirma que este endereço é exclusivamente fictício ou público? A consulta enviará CEP e número para serviços externos.')) return;
          const r = await api('/planejamento-rotas/consultar-endereco', { method: 'POST', body: JSON.stringify({ cep: String(p.cep), numero: String(p.numero) }) });
          setGeocode(r); setLatitude(String(r.latitude)); setLongitude(String(r.longitude)); setMensagem('Localização encontrada automaticamente. Confira antes de registrar.');
        })}>Consultar CEP + número (somente dados fictícios)</button>
        {geocode && <p>Resultado do geocodificador: {geocode.metodo} — {geocode.latitude}, {geocode.longitude}</p>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12, marginTop: 15 }}>
          <label style={label}>Latitude<input style={input} value={latitude} onChange={e => setLatitude(e.target.value)} placeholder="-23.300000" /></label>
          <label style={label}>Longitude<input style={input} value={longitude} onChange={e => setLongitude(e.target.value)} placeholder="-45.970000" /></label>
        </div>
        <label style={label}>Justificativa de validação<input style={input} value={justificativa} onChange={e => setJustificativa(e.target.value)} /></label>
        <p style={{ color: '#555', fontSize: 13 }}>Confirme o ponto em um mapa antes de salvar. Coordenadas incorretas não podem ser usadas para entrega real.</p>
        <button style={button} disabled={ocupado} onClick={() => void executar(async () => {
          await api(`/pacientes/${p.id}/localizacao`, { method: 'PATCH', body: JSON.stringify({ latitude, longitude, justificativa }) });
          setMensagem('Localização validada pelo operador para simulação.'); await onAtualizar();
        })}>Registrar localização conferida</button></>}
    </section>
    <section style={card}>
      <h2>2. Planejamento da entrega</h2>
      <label style={label}>Agendamento</label>
      <select style={input} value={agId} onChange={e => { setAgId(e.target.value); setResultado(null); setViabilidade(null); setAprovacoes(null); }}>
        <option value="">Selecionar agendamento</option>
        {agendamentos.map(a => <option key={a.id} value={a.id}>#{a.id} — {a.paciente_nome} — {a.status}</option>)}
      </select>
      {ag && <>
        <p><b>Status:</b> {ag.status} | <b>Drone:</b> {ag.drone_codigo} ({drone?.bateria ?? '?'}%) | <b>Entrega:</b> #{ag.entrega_id ?? '—'} | <b>Rota:</b> {ag.rota_id ? `#${ag.rota_id}` : 'Aguardando planejamento'}</p>
        <button style={button} disabled={ocupado || !!ag.rota_id || !['CONFIRMADA','EM_PREPARACAO','EM_ENTREGA'].includes(ag.status)} onClick={() => void executar(async () => {
          const r = await api(`/planejamento-rotas/agendamento/${ag.id}`, { method: 'POST' });
          setResultado(r); setMensagem('Rota estimada registrada no banco.'); await onAtualizar();
        })}>Gerar rota estimada</button>
        {resultado && <p>Rota #{resultado.rota?.id}: {resultado.estimativa?.distancia_km} km | {resultado.estimativa?.tempo_min} min (deslocamento simulado)</p>}
        {ag.entrega_id && <button style={{ ...button, background: '#222', marginLeft: 9 }} disabled={ocupado || !ag.rota_id} onClick={() => void executar(async () => {
          const r = await api(`/drones/${ag.drone_id}/viabilidade?entrega_id=${ag.entrega_id}`);
          setViabilidade(r); setMensagem('Viabilidade energética calculada.');
        })}>Verificar bateria e autonomia</button>}
        {viabilidade && <div style={{ background: '#f5f5f5', padding: 12, marginTop: 12 }}>
          <b>{viabilidade.avaliacao?.viavel ? 'Bateria estimada suficiente' : 'Viabilidade não confirmada'}</b>
          <p>Ida e volta: {viabilidade.calculo?.distancia_total_km} km | Consumo: {viabilidade.calculo?.consumo_estimado_percentual}% | Reserva: {viabilidade.calculo?.reserva_minima_percentual}% | Bateria restante estimada: {viabilidade.calculo?.bateria_prevista_apos_voo_percentual}%.</p>
          <small>5%/km e reserva de 20%: hipóteses acadêmicas, não telemetria real.</small>
        </div>}
        <button style={{ ...button, background: '#444', marginLeft: 9 }} disabled={ocupado} onClick={() => void executar(async () => {
          const r = await api(`/agendamentos/${ag.id}/aprovacoes`);
          setAprovacoes(r);
        })}>Ver responsáveis e aprovações</button>
        {aprovacoes && <div style={{ background: '#f5f5f5', padding: 12, marginTop: 12 }}>
          <p><b>Responsáveis:</b> operador propõe/prepara/libera; paciente confirma ou solicita reagendamento; sistema valida rota, bateria, janela e drone.</p>
          {aprovacoes.eventos?.length ? <ul>{aprovacoes.eventos.map((ev: Registro) => <li key={ev.id}>{ev.acao} — {ev.responsavel} ({ev.papel}) — {new Date(ev.criado_em).toLocaleString('pt-BR')}</li>)}</ul> : <p>Ainda não há eventos auditados para este agendamento (histórico anterior à migração).</p>}
        </div>}
      </>}
    </section>
  </div>;
}
