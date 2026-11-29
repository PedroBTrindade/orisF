import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { usuarioAPI } from '../../services/api';
import Layout from '../../components/Layout/Layout';
import './Configuracoes.css';

/**
 * Configurações: página de configurações do usuário.
 *
 * Seções:
 *  - Perfil:      avatar automático, nome, tipo de conta
 *  - Aparência:   alternância tema claro/escuro
 *  - Privacidade: tornar conta pública ou privada (com modal de confirmação)
 *  - Sessão:      logout com confirmação simples (sem senha)
 *  - Conta:       exclusão da própria conta (exige senha)
 */
export default function Configuracoes() {
  const { usuario, tema, alternarTema, atualizarUsuario, logout } = useAuth();

  // Estado do modal de privacidade
  const [modalPrivacidade, setModalPrivacidade] = useState(false);
  const [novaPrivacidade, setNovaPrivacidade] = useState(null);

  // Estado do modal de logout (apenas confirmação)
  const [modalLogout, setModalLogout] = useState(false);

  // Estado do modal de exclusão de conta (exige senha)
  const [modalExcluir, setModalExcluir] = useState(false);
  const [senhaExcluir, setSenhaExcluir] = useState('');
  const [erroExcluir, setErroExcluir] = useState('');
  const [excluindo, setExcluindo] = useState(false);

  // --- Privacidade ---

  const abrirModalPrivacidade = (publica) => {
    setNovaPrivacidade(publica);
    setModalPrivacidade(true);
  };

  const confirmarPrivacidade = async () => {
    try {
      await usuarioAPI.alterarPrivacidade(usuario.id, novaPrivacidade);
      atualizarUsuario('contaPublica', novaPrivacidade);
      setModalPrivacidade(false);
    } catch (err) {
      alert(err.message || 'Erro ao alterar privacidade');
    }
  };

  // --- Logout ---

  // Logout não exige senha: basta confirmar. O RotaProtegida redireciona para o login.
  const confirmarLogout = () => {
    setModalLogout(false);
    logout();
  };

  // --- Excluir conta ---

  const fecharModalExcluir = () => {
    setModalExcluir(false);
    setSenhaExcluir('');
    setErroExcluir('');
  };

  const confirmarExclusao = async () => {
    setErroExcluir('');
    setExcluindo(true);
    try {
      await usuarioAPI.excluirConta(usuario.id, senhaExcluir);
      logout(); // conta apagada: encerra a sessão local
    } catch (err) {
      setErroExcluir(err.message || 'Erro ao excluir conta.');
      setSenhaExcluir('');
    } finally {
      setExcluindo(false);
    }
  };

  return (
    <Layout>
      <div className="config">
        <div className="config-header">
          <h1 className="config-titulo">Configurações</h1>
        </div>

        {/* ── PERFIL ── */}
        <section className="config-card">
          <h2 className="config-secao-titulo">Perfil</h2>
          <div className="config-perfil">
            <div className="avatar avatar-lg config-avatar">
              {usuario.username[0].toUpperCase()}
            </div>
            <div className="config-perfil-info">
              <p className="config-perfil-nome">@{usuario.username}</p>
              <p className="config-perfil-tipo">Conta padrão</p>
              <p className="config-perfil-status">
                {usuario.contaPublica ? '🌐 Conta pública' : '🔒 Conta privada'}
              </p>
            </div>
          </div>
        </section>

        {/* ── APARÊNCIA ── */}
        <section className="config-card">
          <h2 className="config-secao-titulo">Aparência</h2>
          <div className="config-tema">
            <div className="config-tema-info">
              <p className="config-item-label">Tema atual</p>
              <p className="config-item-desc">
                {tema === 'claro' ? 'Modo claro' : 'Modo escuro'}
              </p>
            </div>
            <button className="config-tema-toggle" onClick={alternarTema}>
              {tema === 'claro' ? '🌙 Escuro' : '☀️ Claro'}
            </button>
          </div>
        </section>

        {/* ── PRIVACIDADE ── */}
        <section className="config-card">
          <h2 className="config-secao-titulo">Privacidade</h2>
          <p className="config-item-desc" style={{ marginBottom: 16 }}>
            {usuario.contaPublica
              ? 'Seus registros estão sendo exibidos no feed público.'
              : 'Seus registros são privados e não aparecem no feed.'}
          </p>
          {usuario.contaPublica ? (
            <button
              className="config-btn-privacidade config-btn-privacidade--privado"
              onClick={() => abrirModalPrivacidade(false)}
            >
              Tornar conta privada
            </button>
          ) : (
            <button
              className="config-btn-privacidade config-btn-privacidade--publico"
              onClick={() => abrirModalPrivacidade(true)}
            >
              Tornar conta pública
            </button>
          )}
        </section>

        {/* ── SESSÃO ── */}
        <section className="config-card">
          <h2 className="config-secao-titulo">Sessão</h2>
          <p className="config-item-desc" style={{ marginBottom: 16 }}>
            Encerrar a sessão atual do sistema.
          </p>
          <button className="config-btn-logout" onClick={() => setModalLogout(true)}>
            Fazer logout
          </button>
        </section>

        {/* ── CONTA ── */}
        <section className="config-card">
          <h2 className="config-secao-titulo">Conta</h2>
          <p className="config-item-desc" style={{ marginBottom: 16 }}>
            Excluir sua conta apaga também todos os seus registros, de forma permanente.
          </p>
          <button className="config-btn-excluir" onClick={() => setModalExcluir(true)}>
            Excluir minha conta
          </button>
        </section>
      </div>

      {/* ── MODAL PRIVACIDADE ── */}
      {modalPrivacidade && (
        <div className="config-modal-overlay" onClick={() => setModalPrivacidade(false)}>
          <div className="config-modal" onClick={e => e.stopPropagation()}>
            <h3 className="config-modal-titulo">Alterar privacidade</h3>
            <p className="config-modal-texto">
              {novaPrivacidade
                ? 'Ao deixar sua conta pública, qualquer usuário poderá visualizar seus próximos relatos.'
                : 'Ao deixar sua conta privada, seus próximos relatos deixarão de ser exibidos publicamente.'}
            </p>
            <div className="config-modal-botoes">
              <button className="config-modal-cancelar" onClick={() => setModalPrivacidade(false)}>
                Cancelar
              </button>
              <button className="config-modal-confirmar" onClick={confirmarPrivacidade}>
                Continuar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL LOGOUT (somente confirmação) ── */}
      {modalLogout && (
        <div className="config-modal-overlay" onClick={() => setModalLogout(false)}>
          <div className="config-modal" onClick={e => e.stopPropagation()}>
            <h3 className="config-modal-titulo">Sair da conta</h3>
            <p className="config-modal-texto">
              Deseja realmente sair da sua conta?
            </p>
            <div className="config-modal-botoes">
              <button className="config-modal-cancelar" onClick={() => setModalLogout(false)}>
                Cancelar
              </button>
              <button className="config-modal-sair" onClick={confirmarLogout}>
                Sair
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL EXCLUIR CONTA (exige senha) ── */}
      {modalExcluir && (
        <div className="config-modal-overlay" onClick={fecharModalExcluir}>
          <div className="config-modal" onClick={e => e.stopPropagation()}>
            <h3 className="config-modal-titulo">Excluir conta</h3>
            <p className="config-modal-texto">
              Esta ação é permanente: sua conta e todos os seus registros serão apagados.
              Digite sua senha para confirmar.
            </p>
            <input
              type="password"
              className="config-modal-input"
              placeholder="••••••••"
              value={senhaExcluir}
              onChange={e => setSenhaExcluir(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && senhaExcluir && confirmarExclusao()}
            />
            {erroExcluir && <p className="config-modal-erro">{erroExcluir}</p>}
            <div className="config-modal-botoes">
              <button className="config-modal-cancelar" onClick={fecharModalExcluir}>
                Cancelar
              </button>
              <button
                className="config-modal-sair"
                onClick={confirmarExclusao}
                disabled={excluindo || !senhaExcluir}
              >
                {excluindo ? 'Excluindo...' : 'Excluir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
