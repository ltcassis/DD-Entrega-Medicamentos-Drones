
import { useEffect, useState } from 'react';
import { api } from '../services/api';

type Usuario = {
  id: number;
  nome: string;
  email: string;
  tipo_usuario: string;
};

type Props = {
  onLogin: (usuario: Usuario) => void;
};

type Cadastro = {
  nome: string;
  email: string;
  senha: string;
  cpf: string;
  telefone: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  estado: string;
  mobilidade_reduzida: boolean;
};

const cadastroInicial: Cadastro = {
  nome: '',
  email: '',
  senha: '',
  cpf: '',
  telefone: '',
  cep: '',
  logradouro: '',
  numero: '',
  complemento: '',
  bairro: '',
  cidade: '',
  estado: '',
  mobilidade_reduzida: false,
};

function Login({ onLogin }: Props) {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [cadastroAberto, setCadastroAberto] = useState(false);
  const [cadastro, setCadastro] = useState<Cadastro>(cadastroInicial);
  const [buscandoCep, setBuscandoCep] = useState(false);

  function alterar(
    campo: keyof Cadastro,
    valor: string | boolean
  ) {
    setCadastro(anterior => ({
      ...anterior,
      [campo]: valor,
    }));
  }

  // Preenche o endereço quando o CEP tiver 8 dígitos.
  useEffect(() => {
    if (!cadastroAberto) return;

    const cep = cadastro.cep.replace(/\D/g, '');

    if (cep.length !== 8) return;

    let ativo = true;
    const controller = new AbortController();

    async function consultarCep() {
      setBuscandoCep(true);
      setMensagem('');
      setErro(false);

      try {
        const resposta = await fetch(
          `https://viacep.com.br/ws/${cep}/json/`,
          { signal: controller.signal }
        );

        if (!resposta.ok) {
          throw new Error('Não foi possível consultar o CEP');
        }

        const dados = await resposta.json();

        if (!ativo) return;

        if (dados.erro) {
          throw new Error('CEP não encontrado');
        }

        setCadastro(anterior => ({
          ...anterior,
          logradouro: dados.logradouro || '',
          bairro: dados.bairro || '',
          cidade: dados.localidade || '',
          estado: dados.uf || '',
        }));

        setMensagem(
          'Endereço preenchido pelo CEP. Confira os dados e informe o número.'
        );
      } catch (falha) {
        if (!ativo) return;

        setErro(true);
        setMensagem(
          falha instanceof Error
            ? falha.message
            : 'Erro ao consultar CEP'
        );
      } finally {
        if (ativo) setBuscandoCep(false);
      }
    }

    consultarCep();

    return () => {
      ativo = false;
      controller.abort();
    };
  }, [cadastro.cep, cadastroAberto]);

  async function fazerLogin(e: React.FormEvent) {
    e.preventDefault();

    setMensagem('');
    setErro(false);
    setCarregando(true);

    try {
      const dados = await api('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email,
          senha,
        }),
      });

      localStorage.setItem('token', dados.token);
      localStorage.setItem(
        'usuario',
        JSON.stringify(dados.usuario)
      );

      onLogin(dados.usuario);
    } catch (falha) {
      setErro(true);
      setMensagem(
        falha instanceof Error
          ? falha.message
          : 'Erro ao realizar login'
      );
    } finally {
      setCarregando(false);
    }
  }

  async function cadastrarPaciente(e: React.FormEvent) {
    e.preventDefault();
    setMensagem('');
    setErro(false);

    const cep = cadastro.cep.replace(/\D/g, '');
    const cpf = cadastro.cpf.replace(/\D/g, '');

    if (cep.length !== 8) {
      setErro(true);
      setMensagem('Informe um CEP válido.');
      return;
    }

    if (cpf.length !== 11) {
      setErro(true);
      setMensagem('Informe um CPF com 11 dígitos.');
      return;
    }

    if (!cadastro.mobilidade_reduzida) {
      setErro(true);
      setMensagem(
        'Este cadastro é destinado a pacientes com mobilidade reduzida.'
      );
      return;
    }

    setCarregando(true);

    try {
      await api('/pacientes', {
        method: 'POST',
        body: JSON.stringify({
          nome: cadastro.nome.trim(),
          email: cadastro.email.trim().toLowerCase(),
          senha: cadastro.senha,
          cpf,
          telefone: cadastro.telefone,
          cep,
          logradouro: cadastro.logradouro.trim(),
          numero: cadastro.numero.trim(),
          complemento: cadastro.complemento.trim(),
          bairro: cadastro.bairro.trim(),
          cidade: cadastro.cidade.trim(),
          estado: cadastro.estado.trim().toUpperCase(),
          mobilidade_reduzida: true,
          observacoes: null,
          latitude: null,
          longitude: null,
        }),
      });

      setEmail(cadastro.email.trim().toLowerCase());
      setSenha('');
      setCadastro(cadastroInicial);
      setCadastroAberto(false);
      setMensagem(
        'Cadastro realizado com sucesso! Entre com seu e-mail e senha.'
      );
      setErro(false);
    } catch (falha) {
      setErro(true);
      setMensagem(
        falha instanceof Error
          ? falha.message
          : 'Erro ao cadastrar paciente'
      );
    } finally {
      setCarregando(false);
    }
  }

  function alternarTela() {
    setCadastroAberto(anterior => !anterior);
    setMensagem('');
    setErro(false);
  }

  const campo = (
    titulo: string,
    nome: keyof Cadastro,
    obrigatorio = true,
    tipo = 'text'
  ) => (
    <div>
      <label>{titulo}</label>
      <input
        type={tipo}
        value={String(cadastro[nome])}
        onChange={e => alterar(nome, e.target.value)}
        required={obrigatorio}
        style={{ width: '100%' }}
      />
    </div>
  );

  return (
    <div className="pagina-login">
      <div
        className="card-login"
        style={{
          width: cadastroAberto
            ? 'min(94vw, 680px)'
            : undefined,
          maxHeight: '90vh',
          overflowY: 'auto',
        }}
      >
        <div className="marca-login">
          <div className="icone-drone">✦</div>

          <h1>DD</h1>

          <p>
            Agendamento de entregas de medicamentos
            por drones
          </p>
        </div>

        {!cadastroAberto ? (
          <form onSubmit={fazerLogin}>
            <label>E-mail</label>
            <input
              type="email"
              placeholder="Digite seu e-mail"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
            />

            <label>Senha</label>
            <input
              type="password"
              placeholder="Digite sua senha"
              value={senha}
              onChange={e => setSenha(e.target.value)}
              required
            />

            {mensagem && (
              <p
                className="mensagem-erro"
                style={{
                  color: erro ? '#bb0000' : '#16743b',
                }}
              >
                {mensagem}
              </p>
            )}

            <button
              className="botao-principal"
              type="submit"
              disabled={carregando}
            >
              {carregando ? 'Entrando...' : 'Entrar'}
            </button>

            <button
              type="button"
              onClick={alternarTela}
              style={{
                marginTop: 14,
                width: '100%',
                padding: 12,
              }}
            >
              Cadastrar paciente
            </button>
          </form>
        ) : (
          <form onSubmit={cadastrarPaciente}>
            <h2>Cadastro de paciente</h2>

            <p>
              Preencha seus dados para acompanhar
              propostas de entrega.
            </p>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns:
                  'repeat(auto-fit, minmax(210px, 1fr))',
                gap: 12,
                marginTop: 15,
              }}
            >
              {campo('Nome completo', 'nome')}
              {campo('E-mail', 'email', true, 'email')}
              {campo('Senha', 'senha', true, 'password')}
              {campo('CPF', 'cpf')}
              {campo('Telefone', 'telefone', false)}

              <div>
                <label>CEP</label>
                <input
                  value={cadastro.cep}
                  placeholder="00000-000"
                  maxLength={9}
                  onChange={e => {
                    const valor = e.target.value
                      .replace(/\D/g, '')
                      .slice(0, 8);

                    setCadastro(anterior => ({
                      ...anterior,
                      cep: valor,
                      logradouro: '',
                      bairro: '',
                      cidade: '',
                      estado: '',
                    }));
                  }}
                  required
                  style={{ width: '100%' }}
                />
                {buscandoCep && (
                  <small>Buscando endereço...</small>
                )}
              </div>

              {campo('Rua / logradouro', 'logradouro')}
              {campo('Número', 'numero')}
              {campo('Complemento', 'complemento', false)}
              {campo('Bairro', 'bairro')}
              {campo('Cidade', 'cidade')}
              {campo('Estado (UF)', 'estado')}
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                marginTop: 18,
              }}
            >
              <input
                type="checkbox"
                checked={cadastro.mobilidade_reduzida}
                onChange={e =>
                  alterar(
                    'mobilidade_reduzida',
                    e.target.checked
                  )
                }
                style={{ width: 'auto' }}
              />
              Declaro possuir mobilidade reduzida
            </label>

            <p style={{ fontSize: 13, marginTop: 10 }}>
              O CEP preenche os dados do endereço.
              O número deve ser informado manualmente.
              A localização geográfica será validada
              para o planejamento da entrega.
            </p>

            {mensagem && (
              <p
                className="mensagem-erro"
                style={{
                  color: erro ? '#bb0000' : '#16743b',
                }}
              >
                {mensagem}
              </p>
            )}

            <button
              className="botao-principal"
              type="submit"
              disabled={carregando || buscandoCep}
            >
              {carregando
                ? 'Cadastrando...'
                : 'Finalizar cadastro'}
            </button>

            <button
              type="button"
              onClick={alternarTela}
              style={{
                marginTop: 12,
                width: '100%',
                padding: 12,
              }}
            >
              Voltar para login
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default Login;
