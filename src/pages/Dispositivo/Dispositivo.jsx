import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { dispositivoAPI } from '../../services/api';
import { EMOCOES } from '../../services/constantes';
import './Dispositivo.css';

// Tempo (em segundos) em que os botões ficam travados depois de cada reação.
// Evita toques repetidos/acidentais e dá tempo de a pessoa ver a confirmação.
const TRAVA_SEGUNDOS = 3;

/**
 * Dispositivo: simulação de IoT — tela do tablet de reações.
 *
 * Acessada ao logar com a conta "reacoes". Pensada para o tablet DEITADO (paisagem):
 * as 5 reações ocupam quase toda a tela, lado a lado.
 *
 * Fluxo:
 *  1. A pessoa toca em uma reação → é enviada de forma anônima ao backend
 *  2. Os botões travam por 3 segundos (com contagem e barra de progresso)
 *  3. Os dados alimentam a aba "Reações" do painel admin
 *
 * Não pede descrição: é um registro rápido e anônimo, como um botão físico de um
 * dispositivo IoT real (que não teria teclado).
 *
 * O ícone discreto de engrenagem (canto superior direito) abre as configurações:
 * alternar tema claro/escuro e sair da conta (com confirmação, sem senha).
 */
export default function Dispositivo() {
  const { tema, alternarTema, logout } = useAuth();

  const [bloqueado, setBloqueado] = useState(false);
  const [restante, setRestante] = useState(0);
  const [ultima, setUltima] = useState(null);   // emoção enviada por último (para o feedback)
  const [erro, setErro] = useState('');
  const [ciclo, setCiclo] = useState(0);        // +1 a cada reação (reinicia a barra de progresso)

  const [menuAberto, setMenuAberto] = useState(false);
  const [confirmandoSaida, setConfirmandoSaida] = useState(false);

  // refs: a trava precisa ser síncrona (dois toques rápidos não podem passar)
  const travaRef = useRef(false);
  const timerRef = useRef(null);

  const limparTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const liberar = () => {
    limparTimer();
    travaRef.current = false;
    setBloqueado(false);
    setRestante(0);
  };

  // Garante que o timer não continue rodando se a tela for fechada (logout)
  useEffect(() => limparTimer, []);

  const handleReagir = async (emocao) => {
    if (travaRef.current) return;

    // Trava e inicia a contagem imediatamente (não espera a rede)
    travaRef.current = true;
    setBloqueado(true);
    setErro('');
    setUltima(emocao);
    setCiclo((c) => c + 1);
    setRestante(TRAVA_SEGUNDOS);

    let faltam = TRAVA_SEGUNDOS;
    timerRef.current = setInterval(() => {
      faltam -= 1;
      setRestante(faltam);
      if (faltam <= 0) liberar();
    }, 1000);

    try {
      await dispositivoAPI.reagir(emocao.valor);
    } catch (err) {
      // Falhou: mostra o erro e libera na hora para a pessoa tentar de novo
      setUltima(null);
      setErro(err.message || 'Não foi possível enviar. Tente novamente.');
      liberar();
    }
  };

  const fecharMenu = () => {
    setMenuAberto(false);
    setConfirmandoSaida(false);
  };

  return (
    <div className="disp">
      {/* Engrenagem discreta */}
      <button
        className="disp-engrenagem"
        onClick={() => setMenuAberto(true)}
        aria-label="Configurações"
        title="Configurações"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z" />
        </svg>
      </button>

      {/* Cabeçalho: pergunta + feedback */}
      <header className="disp-topo">
        {bloqueado && ultima ? (
          <div className="disp-feedback" role="status">
            <span className="disp-feedback-emoji">{ultima.emoji}</span>
            <span>
              Obrigado! Sua reação foi registrada.
              <span className="disp-feedback-tempo"> Nova reação em {restante}s</span>
            </span>
          </div>
        ) : erro ? (
          <div className="disp-erro" role="alert">{erro}</div>
        ) : (
          <h1 className="disp-titulo">Como você está se sentindo?</h1>
        )}
      </header>

      {/* As 5 reações */}
      <main className={`disp-botoes ${bloqueado ? 'disp-botoes--travado' : ''}`}>
        {EMOCOES.map((emocao) => (
          <button
            key={emocao.valor}
            className={`disp-btn ${ultima?.valor === emocao.valor && bloqueado ? 'disp-btn--escolhido' : ''}`}
            style={{ '--cor-emocao': emocao.cor }}
            onClick={() => handleReagir(emocao)}
            disabled={bloqueado}
            aria-label={emocao.label}
          >
            <span className="disp-btn-emoji">{emocao.emoji}</span>
            <span className="disp-btn-label">{emocao.label}</span>
          </button>
        ))}
      </main>

      {/* Barra de progresso da trava de 3s (a key muda a cada reação e reinicia a animação) */}
      {bloqueado && (
        <div className="disp-trava" aria-hidden="true">
          <div
            key={ciclo}
            className="disp-trava-barra"
            style={{ animationDuration: `${TRAVA_SEGUNDOS}s` }}
          />
        </div>
      )}

      {/* Configurações (tema + sair) */}
      {menuAberto && (
        <div className="disp-overlay" onClick={fecharMenu}>
          <div className="disp-modal" onClick={(e) => e.stopPropagation()}>
            {!confirmandoSaida ? (
              <>
                <h2 className="disp-modal-titulo">Configurações</h2>

                <div className="disp-modal-linha">
                  <div>
                    <p className="disp-modal-label">Tema</p>
                    <p className="disp-modal-desc">{tema === 'claro' ? 'Modo claro' : 'Modo escuro'}</p>
                  </div>
                  <button className="disp-modal-tema" onClick={alternarTema}>
                    {tema === 'claro' ? '🌙 Escuro' : '☀️ Claro'}
                  </button>
                </div>

                <button className="disp-modal-sair" onClick={() => setConfirmandoSaida(true)}>
                  Sair da conta
                </button>
                <button className="disp-modal-fechar" onClick={fecharMenu}>
                  Fechar
                </button>
              </>
            ) : (
              <>
                <h2 className="disp-modal-titulo">Sair da conta</h2>
                <p className="disp-modal-desc disp-modal-aviso">
                  Deseja realmente sair? O tablet deixará de receber reações até o próximo login.
                </p>
                <div className="disp-modal-botoes">
                  <button className="disp-modal-fechar" onClick={() => setConfirmandoSaida(false)}>
                    Cancelar
                  </button>
                  <button className="disp-modal-sair" onClick={logout}>
                    Sair
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
