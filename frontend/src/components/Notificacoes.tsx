import { useEffect, useState } from 'react';
import { api } from '../services/api';

type Notificacao = {
  id: number;
  agendamento_id: number;
  destinatario: string;
  status: string;
  criado_em: string;
  enviado_em: string | null;
  erro: string | null;
};
const btn: React.CSSProperties = {
  background: '#bd0000', color: 'white', padding: '10px 15px',
  border: 0, borderRadius: 7, fontWeight: 700, cursor: 'pointer'
};

export default function Notificacoes() {
  const [items, setItems] = useState<Notificacao[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [testando, setTestando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [erro, setErro] = useState('');

  async function atualizar() {
    setCarregando(true);
    setErro('');
    try {
      const r = await api('/notificacoes');
      setItems(Array.isArray(r) ? r : []);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível consultar as notificações');
    } finally {
      setCarregando(false);
    }
  }
  useEffect(() => { void atualizar(); }, []);

  async function testar() {
    setErro(''); setAviso(''); setTestando(true);
    try {
      const r = await api('/notificacoes/testar-smtp', { method: 'POST' });
      setAviso(r.mensagem || 'Teste solicitado.');
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao testar SMTP');
    } finally { setTestando(false); }
  }

  const situacao: Record<string, string> = {
    ENVIADA: 'Aceita pelo servidor de e-mail',
    FALHA: 'Falha no envio',
    PENDENTE: 'Aguardando processamento'
  };

  return <>
    <h1>Notificações de e-mail</h1>
    <p style={{ color: '#555' }}>Acompanhe o processamento das notificações enviadas nas propostas de agendamento.</p>
    <section style={{ background: '#fff', padding: 24, borderRadius: 12, marginTop: 18 }}>
      <h2>Verificação de envio</h2>
      <p>O teste envia uma mensagem para a própria conta remetente configurada no backend. É necessário configurar o SMTP no arquivo .env local.</p>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button style={btn} onClick={() => void testar()} disabled={testando}>{testando ? 'Testando...' : 'Enviar e-mail de teste'}</button>
        <button style={{ ...btn, background: '#333' }} onClick={() => void atualizar()} disabled={carregando}>{carregando ? 'Atualizando...' : 'Atualizar histórico'}</button>
      </div>
      {aviso && <p role="status" style={{ color: '#166534' }}>{aviso}</p>}
      {erro && <p role="alert" style={{ color: '#b00020' }}>{erro}</p>}
      <p style={{ fontSize: 12, color: '#666' }}>“Enviada” confirma aceitação pelo servidor SMTP, não leitura ou entrega final na caixa do destinatário.</p>
    </section>
    <section style={{ background: '#fff', padding: 24, borderRadius: 12, marginTop: 18 }}>
      <h2>Histórico de notificações</h2>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead><tr>{['Data', 'Agendamento', 'Destinatário', 'Situação'].map(c => <th key={c} style={{ padding: 10, borderBottom: '1px solid #ccc' }}>{c}</th>)}</tr></thead>
          <tbody>{items.map(n => <tr key={n.id}>
            <td style={{ padding: 10, borderBottom: '1px solid #eee' }}>{new Date(n.criado_em).toLocaleString('pt-BR')}</td>
            <td style={{ padding: 10, borderBottom: '1px solid #eee' }}>#{n.agendamento_id}</td>
            <td style={{ padding: 10, borderBottom: '1px solid #eee' }}>{n.destinatario}</td>
            <td style={{ padding: 10, borderBottom: '1px solid #eee' }}>{situacao[n.status] || n.status}{n.erro && <div style={{ color: '#a00', fontSize: 12 }}>{n.erro}</div>}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {!items.length && !carregando && <p style={{ color: '#666' }}>Nenhuma notificação registrada.</p>}
    </section>
  </>;
}
