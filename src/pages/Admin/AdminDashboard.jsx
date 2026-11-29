import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { adminAPI } from '../../services/api';
import { EMOCOES, DIAS_SEMANA_COMPLETO, emocaoDaMedia } from '../../services/constantes';
import './Admin.css';

/**
 * AdminDashboard: painel administrativo completo do ORIS.
 *
 * Abas:
 *  - Dashboard:  estatísticas gerais, média emocional (com emoji) e tendência semanal
 *  - Usuários:   lista, busca, banir, readmitir, remover
 *  - Reações:    resumo do tablet (IoT simulado): média, positivas x negativas
 *  - Relatórios: cards de relatório e exportação
 *  - Config:     modo manutenção, registros habilitados, logout
 */

/**
 * CartaoMedia: mostra a média emocional como o emoji equivalente.
 * A emoção "média" vem calculada do backend (escala 1–5 arredondada).
 */
function CartaoMedia({ titulo, descricao, resumo }) {
  const emocao = emocaoDaMedia(resumo?.emocaoMedia);
  const total = resumo?.total ?? 0;

  return (
    <div
      className="admin-media-card"
      style={emocao ? { '--cor-emocao': emocao.cor } : undefined}
    >
      <span className="admin-media-titulo">{titulo}</span>
      <span className="admin-media-emoji">{emocao ? emocao.emoji : '—'}</span>
      <span className="admin-media-label">{emocao ? emocao.label : 'Sem dados'}</span>
      <span className="admin-media-desc">
        {total > 0 ? `${resumo.media.toFixed(1)} de 5 · ${total} ${total === 1 ? 'registro' : 'registros'}` : descricao}
      </span>
    </div>
  );
}

export default function AdminDashboard() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const [abaAtiva, setAbaAtiva] = useState('dashboard');

  // Dashboard
  const [stats, setStats] = useState(null);
  const [tendenciaSemanal, setTendenciaSemanal] = useState([]);

  // Usuários
  const [usuarios, setUsuarios] = useState([]);
  const [busca, setBusca] = useState('');

  // Reações (IoT simulado)
  const [reacoes, setReacoes] = useState(null);
  const [periodoReacoes, setPeriodoReacoes] = useState('hoje');

  // Config
  const [configSistema, setConfigSistema] = useState({ registrosHabilitados: true, modoManutencao: false });

  // Modal de confirmação administrativa
  const [modal, setModal] = useState({ aberto: false, acao: null, payload: null, erro: '' });
  const [senhaAdmin, setSenhaAdmin] = useState('');
  const [motivoBan, setMotivoBan] = useState('');
  const [carregando, setCarregando] = useState(true);

  useEffect(() => { carregarTudo(); }, []);

  const carregarTudo = async () => {
    setCarregando(true);
    try {
      const [s, u, ts, cfg] = await Promise.all([
        adminAPI.getDashboard(),
        adminAPI.getUsuarios(),
        adminAPI.getTendenciaSemanal(),
        adminAPI.getConfiguracoes(),
      ]);
      setStats(s);
      setUsuarios(u);
      setTendenciaSemanal(ts);
      setConfigSistema(cfg);
    } catch (e) {
      console.error('Erro ao carregar admin', e);
    } finally {
      setCarregando(false);
    }
  };

  // Dashboard: atualiza sozinho a cada 10s (útil na apresentação, com o tablet enviando reações)
  useEffect(() => {
    if (abaAtiva !== 'dashboard') return;
    let cancelado = false;

    const atualizar = async () => {
      try {
        const [s, ts] = await Promise.all([adminAPI.getDashboard(), adminAPI.getTendenciaSemanal()]);
        if (!cancelado) { setStats(s); setTendenciaSemanal(ts); }
      } catch { /* mantém os dados atuais */ }
    };

    const id = setInterval(atualizar, 10000);
    return () => { cancelado = true; clearInterval(id); };
  }, [abaAtiva]);

  // Aba Reações: carrega ao abrir/trocar período e atualiza a cada 5s
  useEffect(() => {
    if (abaAtiva !== 'reacoes') return;
    let cancelado = false;

    const buscar = async () => {
      try {
        const r = await adminAPI.getReacoes(periodoReacoes);
        if (!cancelado) setReacoes(r);
      } catch { /* mantém os dados atuais */ }
    };

    buscar();
    const id = setInterval(buscar, 5000);
    return () => { cancelado = true; clearInterval(id); };
  }, [abaAtiva, periodoReacoes]);

  // Abre o modal com a ação e payload definidos
  const abrirModal = (acao, payload = null) => {
    setModal({ aberto: true, acao, payload, erro: '' });
    setSenhaAdmin('');
    setMotivoBan('');
  };

  const fecharModal = () => {
    setModal({ aberto: false, acao: null, payload: null, erro: '' });
    setSenhaAdmin('');
  };

  // Executa a ação confirmada pelo admin
  const executarAcao = async () => {
    if (!senhaAdmin) {
      setModal(m => ({ ...m, erro: 'Digite a senha administrativa.' }));
      return;
    }
    try {
      const { acao, payload } = modal;

      if (acao === 'banir') {
        await adminAPI.banirUsuario(payload.id, senhaAdmin, motivoBan);
      } else if (acao === 'readmitir') {
        await adminAPI.readmitirUsuario(payload.id, senhaAdmin);
      } else if (acao === 'remover') {
        await adminAPI.removerUsuario(payload.id, senhaAdmin);
      } else if (acao === 'salvarConfig') {
        await adminAPI.salvarConfiguracoes(
          payload.registrosHabilitados,
          payload.modoManutencao,
          senhaAdmin
        );
        setConfigSistema(payload);
      } else if (acao === 'logout') {
        const res = await adminAPI.validarSenhaAdmin(senhaAdmin);
        if (!res.valida) throw new Error('Senha incorreta');
        logout();
        return;
      }

      fecharModal();
      carregarTudo();
    } catch (err) {
      setModal(m => ({ ...m, erro: err.message || 'Senha incorreta ou erro ao executar ação.' }));
    }
  };

  const usuariosFiltrados = usuarios.filter(u =>
    u.username.toLowerCase().includes(busca.toLowerCase())
  );

  // Monta dados do gráfico semanal agrupados por dia da semana (0 = domingo)
  const dadosSemana = (() => {
    const mapa = {};
    tendenciaSemanal.forEach(({ dia, emocao, qtd }) => {
      if (!mapa[dia]) mapa[dia] = {};
      mapa[dia][emocao] = Number(qtd);
    });
    return mapa;
  })();

  // Os 7 dias corridos, do mais antigo até hoje (o backend usa exatamente essa janela)
  const diasDaSemana = (() => {
    const hoje = new Date().getDay();
    return [6, 5, 4, 3, 2, 1, 0].map(atras => ({
      dia: (hoje - atras + 7) % 7,
      ehHoje: atras === 0,
    }));
  })();

  const abas = [
    { id: 'dashboard',  label: 'Dashboard' },
    { id: 'usuarios',   label: 'Usuários' },
    { id: 'reacoes',    label: 'Reações' },
    { id: 'relatorios', label: 'Relatórios' },
    { id: 'config',     label: 'Config' },
  ];

  return (
    <div className="admin">
      {/* Cabeçalho */}
      <header className="admin-header">
        <div>
          <h1 className="admin-header-titulo">Painel de Administração</h1>
          <p className="admin-header-sub">Monitoramento e Relatórios do ORIS</p>
        </div>
      </header>

      {/* Navegação */}
      <nav className="admin-nav">
        {abas.map(aba => (
          <button
            key={aba.id}
            className={`admin-nav-btn ${abaAtiva === aba.id ? 'admin-nav-btn--ativa' : ''}`}
            onClick={() => setAbaAtiva(aba.id)}
          >
            {aba.label}
          </button>
        ))}
      </nav>

      <main className="admin-conteudo">
        {carregando ? (
          <div className="admin-loading">Carregando...</div>
        ) : (
          <>
            {/* ── DASHBOARD ── */}
            {abaAtiva === 'dashboard' && stats && (
              <div className="admin-dashboard">
                <div className="admin-stats-grid">
                  <div className="admin-stat-card admin-stat-card--roxo">
                    <span className="admin-stat-valor">{stats.totalUsuarios}</span>
                    <span className="admin-stat-label">Total de Usuários</span>
                    <span className="admin-stat-desc">{stats.usuariosAtivos} ativos</span>
                  </div>
                  <div className="admin-stat-card admin-stat-card--ciano">
                    <span className="admin-stat-valor">{stats.emocoesHoje}</span>
                    <span className="admin-stat-label">Emoções Hoje</span>
                    <span className="admin-stat-desc">Média: {stats.totalUsuarios > 0 ? Math.round(stats.emocoesHoje / stats.totalUsuarios) : 0}</span>
                  </div>
                  <div className="admin-stat-card admin-stat-card--laranja">
                    <span className="admin-stat-valor">{stats.usuariosInativos}</span>
                    <span className="admin-stat-label">Inativos</span>
                    <span className="admin-stat-desc">sem uso há {stats.diasParaInativar ?? 3}+ dias</span>
                  </div>
                  <div className="admin-stat-card admin-stat-card--azul">
                    <span className="admin-stat-valor">{stats.taxaAtividade}%</span>
                    <span className="admin-stat-label">Taxa de Atividade</span>
                    <span className="admin-stat-desc">Ativos nos últimos {stats.diasParaInativar ?? 3} dias</span>
                    <div className="admin-stat-barra">
                      <div className="admin-stat-barra-fill" style={{ width: `${stats.taxaAtividade}%` }} />
                    </div>
                  </div>
                </div>

                {/* Média emocional (emoji equivalente à média) */}
                <div className="admin-tendencia">
                  <h3 className="admin-secao-titulo">Média emocional (últimos 7 dias)</h3>
                  <div className="admin-media-grid">
                    <CartaoMedia
                      titulo="Registros no app"
                      descricao="Nenhum registro ainda"
                      resumo={stats.mediaApp}
                    />
                    <CartaoMedia
                      titulo="Tablet (IoT)"
                      descricao="Nenhuma reação ainda"
                      resumo={stats.mediaDispositivo}
                    />
                    <CartaoMedia
                      titulo="Geral"
                      descricao="Sem dados"
                      resumo={stats.mediaGeral}
                    />
                  </div>
                </div>

                {/* Tendência semanal */}
                <div className="admin-tendencia">
                  <h3 className="admin-secao-titulo">Tendência de Emoções (Últimos 7 dias)</h3>

                  {/* Legenda com as emoções no topo */}
                  <div className="admin-legenda">
                    {EMOCOES.map(em => (
                      <span key={em.valor} className="admin-legenda-item">
                        <span className="admin-legenda-cor" style={{ background: em.cor }} />
                        {em.emoji} {em.label}
                      </span>
                    ))}
                  </div>

                  <div className="admin-semana">
                    {diasDaSemana.map(({ dia, ehHoje }) => {
                      const dados = dadosSemana[dia] || {};
                      const total = EMOCOES.reduce((soma, e) => soma + (dados[e.valor] || 0), 0);
                      return (
                        <div key={dia} className="admin-semana-linha">
                          <span className="admin-semana-dia">
                            {DIAS_SEMANA_COMPLETO[dia]}{ehHoje ? ' (hoje)' : ''}
                          </span>
                          <div className="admin-semana-barra-wrapper">
                            {EMOCOES.map(em => {
                              const v = dados[em.valor] || 0;
                              if (v === 0) return null;
                              return (
                                <div
                                  key={em.valor}
                                  className="admin-semana-segmento"
                                  style={{ flex: v, background: em.cor }}
                                  title={`${em.label}: ${v}`}
                                />
                              );
                            })}
                          </div>
                          <span className="admin-semana-total">
                            {total} {total === 1 ? 'registro' : 'registros'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* ── USUÁRIOS ── */}
            {abaAtiva === 'usuarios' && (
              <div className="admin-usuarios">
                <div className="admin-busca-wrapper">
                  <input
                    className="admin-busca"
                    type="text"
                    placeholder="Buscar usuário..."
                    value={busca}
                    onChange={e => setBusca(e.target.value)}
                  />
                </div>
                <div className="admin-lista-usuarios">
                  {usuariosFiltrados.map(u => (
                    <div key={u.id} className={`admin-usuario-card ${!u.ativo ? 'admin-usuario-card--banido' : ''}`}>
                      <div className="avatar admin-usuario-avatar">
                        {u.username[0].toUpperCase()}
                      </div>
                      <div className="admin-usuario-info">
                        <span className="admin-usuario-nome">@{u.username}</span>
                        <span className="admin-usuario-meta">
                          Último acesso: {u.ultimoAcesso ? new Date(u.ultimoAcesso).toLocaleDateString('pt-BR') : 'Nunca'}
                        </span>
                      </div>
                      <div className="admin-usuario-stats">
                        <span className="admin-usuario-emocoes">{u.totalEmocoes}</span>
                        <span className="admin-usuario-emocoes-label">emoções</span>
                      </div>
                      <span className={`admin-usuario-status ${
                        !u.ativo ? 'admin-usuario-status--banido'
                          : u.statusAtividade === 'Ativo' ? 'admin-usuario-status--ativo'
                          : 'admin-usuario-status--inativo'
                      }`}>
                        {!u.ativo ? 'Banido' : u.statusAtividade}
                      </span>
                      {u.ativo ? (
                        <button className="admin-usuario-btn admin-usuario-btn--banir" onClick={() => abrirModal('banir', u)}>
                          Banir
                        </button>
                      ) : (
                        <button className="admin-usuario-btn admin-usuario-btn--readmitir" onClick={() => abrirModal('readmitir', u)}>
                          Readmitir
                        </button>
                      )}
                      <button className="admin-usuario-btn admin-usuario-btn--remover" onClick={() => abrirModal('remover', u)}>
                        Remover
                      </button>
                    </div>
                  ))}
                  {usuariosFiltrados.length === 0 && (
                    <p className="admin-loading">Nenhum usuário encontrado.</p>
                  )}
                </div>
              </div>
            )}

            {/* ── REAÇÕES (IoT simulado) ── */}
            {abaAtiva === 'reacoes' && (
              <div className="admin-reacoes">
                <div className="admin-reacoes-topo">
                  <div>
                    <h3 className="admin-secao-titulo" style={{ marginBottom: 2 }}>Reações do tablet</h3>
                    <p className="admin-reacoes-sub">Atualiza automaticamente a cada 5 segundos</p>
                  </div>
                  <div className="admin-periodos">
                    {[
                      { id: 'hoje', label: 'Hoje' },
                      { id: 'semana', label: '7 dias' },
                      { id: 'tudo', label: 'Tudo' },
                    ].map(p => (
                      <button
                        key={p.id}
                        className={`admin-periodo ${periodoReacoes === p.id ? 'admin-periodo--ativo' : ''}`}
                        onClick={() => setPeriodoReacoes(p.id)}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {!reacoes ? (
                  <div className="admin-loading">Carregando...</div>
                ) : reacoes.total === 0 ? (
                  <div className="admin-loading">Nenhuma reação neste período.</div>
                ) : (
                  <>
                    {/* Média: emoji equivalente + total */}
                    <div className="admin-tendencia admin-reacoes-media">
                      <CartaoMedia titulo="Média das reações" descricao="Sem dados" resumo={reacoes} />
                      <div className="admin-reacoes-total">
                        <span className="admin-reacoes-total-valor">{reacoes.total}</span>
                        <span className="admin-reacoes-total-label">
                          {reacoes.total === 1 ? 'reação recebida' : 'reações recebidas'}
                        </span>
                      </div>
                    </div>

                    {/* Positivas x neutras x negativas */}
                    <div className="admin-tendencia">
                      <h3 className="admin-secao-titulo">Positivas × Negativas</h3>
                      <div className="admin-pn-barra">
                        {reacoes.positivas > 0 && (
                          <div className="admin-pn-seg admin-pn-seg--pos" style={{ flex: reacoes.positivas }} />
                        )}
                        {reacoes.neutras > 0 && (
                          <div className="admin-pn-seg admin-pn-seg--neu" style={{ flex: reacoes.neutras }} />
                        )}
                        {reacoes.negativas > 0 && (
                          <div className="admin-pn-seg admin-pn-seg--neg" style={{ flex: reacoes.negativas }} />
                        )}
                      </div>
                      <div className="admin-pn-legenda">
                        <span className="admin-pn-item admin-pn-item--pos">
                          😊 Positivas <strong>{reacoes.pctPositivas}%</strong> ({reacoes.positivas})
                        </span>
                        <span className="admin-pn-item admin-pn-item--neu">
                          😐 Neutras <strong>{reacoes.pctNeutras}%</strong> ({reacoes.neutras})
                        </span>
                        <span className="admin-pn-item admin-pn-item--neg">
                          😞 Negativas <strong>{reacoes.pctNegativas}%</strong> ({reacoes.negativas})
                        </span>
                      </div>
                    </div>

                    {/* Por emoção */}
                    <div className="admin-tendencia">
                      <h3 className="admin-secao-titulo">Por emoção</h3>
                      <div className="admin-semana">
                        {EMOCOES.map(em => {
                          const qtd = reacoes.contagens?.[em.valor] ?? 0;
                          const maximo = Math.max(1, ...Object.values(reacoes.contagens || {}));
                          return (
                            <div key={em.valor} className="admin-semana-linha">
                              <span className="admin-semana-dia">{em.emoji} {em.label}</span>
                              <div className="admin-barra-simples">
                                <div
                                  className="admin-barra-simples-fill"
                                  style={{ width: `${(qtd / maximo) * 100}%`, background: em.cor }}
                                />
                              </div>
                              <span className="admin-semana-total">{qtd}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* ── RELATÓRIOS ── */}
            {abaAtiva === 'relatorios' && (
              <div className="admin-relatorios">
                {[
                  { titulo: 'Relatório de Emoções', desc: 'Análise detalhada de emoções por período', periodo: 'Últimas 7 dias' },
                  { titulo: 'Relatório de Usuários', desc: 'Atividade e engajamento dos usuários', periodo: 'Últimos 30 dias' },
                  { titulo: 'Tendências', desc: 'Análise de tendências emocionais', periodo: 'Últimos 90 dias' },
                  { titulo: 'Exportar Dados', desc: 'Baixe dados em formato CSV ou PDF', periodo: 'Todos os períodos' },
                ].map(rel => (
                  <div key={rel.titulo} className="admin-relatorio-card">
                    <div>
                      <h3 className="admin-relatorio-titulo">{rel.titulo}</h3>
                      <p className="admin-relatorio-desc">{rel.desc}</p>
                      <p className="admin-relatorio-periodo">{rel.periodo}</p>
                    </div>
                    <button className="admin-relatorio-btn">Ver</button>
                  </div>
                ))}
              </div>
            )}

            {/* ── CONFIG ── */}
            {abaAtiva === 'config' && (
              <div className="admin-config">
                <div className="admin-config-card">
                  <h3 className="admin-config-titulo">Configurações do Sistema</h3>

                  <label className="admin-config-item">
                    <span className="admin-config-item-label">Permitir novos registros</span>
                    <input
                      type="checkbox"
                      checked={configSistema.registrosHabilitados}
                      onChange={e => abrirModal('salvarConfig', { ...configSistema, registrosHabilitados: e.target.checked })}
                    />
                  </label>

                  <label className="admin-config-item">
                    <span className="admin-config-item-label">Modo manutenção</span>
                    <input
                      type="checkbox"
                      checked={configSistema.modoManutencao}
                      onChange={e => abrirModal('salvarConfig', { ...configSistema, modoManutencao: e.target.checked })}
                    />
                  </label>
                </div>

                <button className="admin-logout-btn" onClick={() => abrirModal('logout')}>
                  Fazer Logout
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* ── MODAL DE CONFIRMAÇÃO ADMIN ── */}
      {modal.aberto && (
        <div className="admin-modal-overlay" onClick={fecharModal}>
          <div className="admin-modal" onClick={e => e.stopPropagation()}>
            <h3 className="admin-modal-titulo">Confirmar ação administrativa</h3>

            {modal.acao === 'banir' && (
              <>
                <p className="admin-modal-texto">Deseja realmente desativar a conta de <strong>@{modal.payload?.username}</strong>?</p>
                <input
                  className="admin-modal-input"
                  type="text"
                  placeholder="Motivo do banimento (opcional)"
                  value={motivoBan}
                  onChange={e => setMotivoBan(e.target.value)}
                />
              </>
            )}
            {modal.acao === 'remover' && (
              <p className="admin-modal-texto">
                Remover definitivamente a conta de <strong>@{modal.payload?.username}</strong>?
                Todos os registros desta conta serão apagados e a ação não pode ser desfeita.
              </p>
            )}
            {modal.acao === 'readmitir' && (
              <p className="admin-modal-texto">Reativar a conta de <strong>@{modal.payload?.username}</strong>?</p>
            )}
            {(modal.acao === 'salvarConfig' || modal.acao === 'logout') && (
              <p className="admin-modal-texto">Digite sua senha para confirmar esta ação administrativa.</p>
            )}

            <input
              className="admin-modal-input"
              type="password"
              placeholder="Senha administrativa"
              value={senhaAdmin}
              onChange={e => setSenhaAdmin(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && executarAcao()}
            />

            {modal.erro && <p className="admin-modal-erro">{modal.erro}</p>}

            <div className="admin-modal-botoes">
              <button className="admin-modal-cancelar" onClick={fecharModal}>Cancelar</button>
              <button className="admin-modal-confirmar" onClick={executarAcao}>Confirmar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
