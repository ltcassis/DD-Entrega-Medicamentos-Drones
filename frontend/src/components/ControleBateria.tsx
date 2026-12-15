import { useState } from 'react';
import { api } from '../services/api';

type Drone = {
  id: number; codigo: string; modelo?: string; status: string;
  bateria: number | null; bateria_origem?: string | null;
  bateria_atualizada_em?: string | null;
};
type Movimento = {
  id: number; tipo: string; bateria_anterior: number; bateria_posterior: number;
  entrega_id: number | null; criado_em: string;
  consumo_aplicado_percentual?: number | null;
};
type Props = { drones: Drone[]; onAtualizar: () => Promise<void> | void };

const campo: React.CSSProperties = {
  border: '1px solid #ccc', borderRadius: 7, padding: '10px',
  background: 'white', color: '#111', fontSize: 14,
};
const botao: React.CSSProperties = {
  border: 0, borderRadius: 7, background: '#c00', color: '#fff',
  fontWeight: 700, padding: '11px 15px', cursor: 'pointer',
};
const origens: Record<string, string> = {
  LEITURA_MANUAL: 'Conferida pelo operador',
  RECARGA: 'Recarga informada',
  CONSUMO_ESTIMADO: 'Estimativa após entrega',
};
export default function ControleBateria({ drones, onAtualizar }: Props) {
  const [selecionado, setSelecionado] = useState<number | null>(null);
  const [percentual, setPercentual] = useState('100');
  const [tipo, setTipo] = useState('LEITURA_MANUAL');
  const [observacao, setObservacao] = useState('');
  const [historico, setHistorico] = useState<Movimento[]>([]);
  const [aviso, setAviso] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  async function consultar(id: number) {
    setErro(''); setAviso(''); setSelecionado(id);
    const drone = drones.find(d => d.id === id);
    setPercentual(String(drone?.bateria ?? 100));
    setTipo('LEITURA_MANUAL'); setObservacao('');
    try {
      const dados = await api(`/drones/${id}/historico-bateria`);
      setHistorico(Array.isArray(dados) ? dados : []);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao consultar histórico');
    }
  }

  async function registrar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro(''); setAviso('');
    if (selecionado == null) return;
    const bateria = Number(percentual);
    if (!Number.isInteger(bateria) || bateria < 0 || bateria > 100) {
      setErro('Informe um percentual inteiro entre 0 e 100.'); return;
    }
    setSalvando(true);
    try {
      await api(`/drones/${selecionado}/bateria`, {
        method: 'PATCH',
        body: JSON.stringify({ bateria, tipo, observacao }),
      });
      await onAtualizar();
      const dados = await api(`/drones/${selecionado}/historico-bateria`);
      setHistorico(Array.isArray(dados) ? dados : []);
      setAviso(tipo === 'RECARGA' ? 'Recarga registrada com sucesso.' : 'Leitura registrada com sucesso.');
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível registrar a leitura');
    } finally { setSalvando(false); }
  }

  return <>
    <h1>Drones e controle de bateria</h1>
    <p style={{ color: '#555' }}>Estimativa automática após entregas e conferência manual pelo operador.</p>
    <section style={{ background: '#fff', padding: 24, borderRadius: 12, marginTop: 20 }}>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead><tr>{['Drone', 'Modelo', 'Bateria registrada', 'Origem do valor', 'Situação', 'Ações'].map(x =>
            <th key={x} style={{ padding: 12, background: '#161616', color: '#fff' }}>{x}</th>)}</tr></thead>
          <tbody>{drones.map(d => <tr key={d.id}>
            <td style={{ padding: 12, borderBottom: '1px solid #eee' }}>{d.codigo}</td>
            <td style={{ padding: 12, borderBottom: '1px solid #eee' }}>{d.modelo || '—'}</td>
            <td style={{ padding: 12, borderBottom: '1px solid #eee', fontWeight: 700 }}>{d.bateria ?? '—'}%</td>
            <td style={{ padding: 12, borderBottom: '1px solid #eee' }}>
              {origens[d.bateria_origem || ''] || 'Valor legado não conferido'}
              {d.bateria_atualizada_em && <div style={{ fontSize: 12, color: '#666' }}>
                {new Date(d.bateria_atualizada_em).toLocaleString('pt-BR')}
              </div>}
            </td>
            <td style={{ padding: 12, borderBottom: '1px solid #eee' }}>{d.status === 'DISPONIVEL' ? 'Disponível' : d.status === 'EM_ENTREGA' ? 'Em entrega' : 'Manutenção'}</td>
            <td style={{ padding: 12, borderBottom: '1px solid #eee' }}><button
              style={{ ...botao, background: '#222' }} onClick={() => void consultar(d.id)}>Conferir / histórico</button></td>
          </tr>)}</tbody>
        </table>
      </div>
      <p style={{ color: '#666', fontSize: 13 }}>Percentuais estimados não são telemetria real. Antes de operação física, a bateria deve ser conferida no equipamento.</p>
    </section>

    {selecionado != null && <section style={{ background: '#fff', padding: 24, borderRadius: 12, marginTop: 22 }}>
      <h2>Registro de bateria — {drones.find(d => d.id === selecionado)?.codigo}</h2>
      <form onSubmit={e => void registrar(e)} style={{ display: 'flex', alignItems: 'end', flexWrap: 'wrap', gap: 12 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>Tipo
          <select style={campo} value={tipo} onChange={e => setTipo(e.target.value)}>
            <option value="LEITURA_MANUAL">Leitura conferida</option>
            <option value="RECARGA">Recarga registrada</option>
          </select></label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>Bateria (%)
          <input style={{ ...campo, width: 110 }} type="number" min={0} max={100} step={1}
            value={percentual} onChange={e => setPercentual(e.target.value)} required /></label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minWidth: 180 }}>Observação (opcional)
          <input style={campo} value={observacao} maxLength={300} onChange={e => setObservacao(e.target.value)}
            placeholder="Ex.: conferido no visor do drone" /></label>
        <button style={botao} type="submit" disabled={salvando || drones.find(d => d.id === selecionado)?.status === 'EM_ENTREGA'}>
          {salvando ? 'Salvando...' : 'Registrar'}</button>
      </form>
      {erro && <p role="alert" style={{ color: '#b00020' }}>{erro}</p>}
      {aviso && <p style={{ color: '#166534' }}>{aviso}</p>}
      <h3 style={{ marginTop: 24 }}>Últimos movimentos</h3>
      {!historico.length ? <p style={{ color: '#666' }}>Sem histórico novo. O percentual anterior é um dado legado.</p> :
        <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead><tr>{['Data', 'Tipo', 'Anterior', 'Posterior', 'Entrega'].map(x => <th key={x} style={{ padding: 10, borderBottom: '1px solid #ccc' }}>{x}</th>)}</tr></thead>
          <tbody>{historico.map(m => <tr key={m.id}>
            <td style={{ padding: 10 }}>{new Date(m.criado_em).toLocaleString('pt-BR')}</td>
            <td style={{ padding: 10 }}>{origens[m.tipo] || m.tipo}</td>
            <td style={{ padding: 10 }}>{m.bateria_anterior}%</td>
            <td style={{ padding: 10 }}>{m.bateria_posterior}%</td>
            <td style={{ padding: 10 }}>{m.entrega_id ? `#${m.entrega_id}` : '—'}</td>
          </tr>)}</tbody>
        </table></div>}
    </section>}
  </>;
}
