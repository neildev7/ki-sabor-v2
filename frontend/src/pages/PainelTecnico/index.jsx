import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../../services/api';
import './PainelTecnico.css';

function marca(v) { return v ? <span className="tec-sim">Sim</span> : <span className="tec-nao">Não</span>; }

export default function PainelTecnico() {
  const [dados, setData] = useState(null);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(true);
  const latest = useRef(0);
  const carregar = useCallback(async () => {
    const solicitar = ++latest.current;
    setCarregando(true);
    try {
      const { data: resultado } = await api.get('/staff/technical/state');
      if (solicitar !== latest.current) return;
      setData(resultado);
      setErro('');
    } catch (e) {
      if (solicitar === latest.current) setErro(e.message || 'Não foi possível carregar o estado técnico.');
    } finally {
      if (solicitar === latest.current) setCarregando(false);
    }
  }, []);
  useEffect(() => { carregar(); const id = setInterval(carregar, 30000); return () => clearInterval(id); }, [carregar]);

  const cfg = dados?.configuracao || {};
  const int = dados?.integracao || {};
  const banco = dados?.banco || {};

  return (
    <main className="ks-tecnico-page">
      <h1>Painel técnico</h1>
      <p className="tec-aviso">Estado técnico da unidade, integrações e atividade recente. Acesso restrito à gerência.</p>
      {erro && <div className="tec-alerta" role="alert">Falha ao atualizar o painel técnico. {erro}</div>}
      <section className="tec-grid">
        <div className="tec-card">
          <h2>Banco de dados</h2>
          <dl>
            <dt>Status</dt><dd>{banco.online ? <span className="tec-sim">Online</span> : <span className="tec-nao">Indisponível</span>}</dd>
            {banco.versao && <><dt>Versão</dt><dd>{banco.versao}</dd></> }
            {banco.conexaoId != null && <><dt>Conexão</dt><dd>#{banco.conexaoId}</dd></> }
          </dl>
        </div>
        <div className="tec-card">
          <h2>Configuração</h2>
          <dl>
            <dt>Ambiente</dt><dd>{cfg.nodeEnv}</dd>
            <dt>Porta</dt><dd>{cfg.porta}</dd>
            <dt>Demonstração pública</dt><dd>{marca(cfg.publicDemo)}</dd>
            <dt>Sessão configurada</dt><dd>{marca(cfg.sessaoConfigurada)}</dd>
            <dt>Chave de dados configurada</dt><dd>{marca(cfg.chaveDeDadosConfigurada)}</dd>
            <dt>Origem do app configurada</dt><dd>{marca(cfg.appOriginConfigurado)}</dd>
          </dl>
        </div>
        <div className="tec-card">
          <h2>Integrações</h2>
          <dl>
            <dt>WhatsApp</dt><dd>{int.whatsapp}</dd>
            <dt>Rotas (Google)</dt><dd>{int.rotas}</dd>
            <dt>OpenAI</dt><dd>{int.openai}</dd>
          </dl>
        </div>
      </section>
      <section className="tec-card">
        <h2>Atividade recente</h2>
        {carregando && <p>Carregando…</p>}
        {!carregando && !erro && dados && dados.atividadeRecente.length === 0 && <p>Nenhuma atividade registrada.</p>}
        {!carregando && !erro && dados && dados.atividadeRecente.length > 0 && (
          <table>
            <thead><tr><th>Ação</th><th>Entidade</th><th>ID</th><th>Quando</th></tr></thead>
            <tbody>
              {dados.atividadeRecente.map((item, i) => (
                <tr key={i}>
                  <td>{item.acao}</td><td>{item.entidade}</td><td>{item.id}</td><td>{String(item.quando).slice(0, 16)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}
