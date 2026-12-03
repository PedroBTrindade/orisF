import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { adminAPI } from '../../services/api';
import { EMOCOES } from '../../services/constantes';
import {
  baixarCSV, criarDocumento, formatarData, formatarDiaMes, pct, totalDe, mediaDe,
  emocaoDaMediaNumerica, agruparSemanas, resumirTendencia, TEXTO_TENDENCIA,
  tabelaPorDia, tabelaResumoEmocoes, tabelaMedias, tabelaTags, tabelaSemanas,
  tabelaUsuarios, tabelaFaixas, hojeISO,
} from '../../services/relatorios';

/**
 * Relatorios: aba "Relatórios" do painel admin.
 *
 * Telas:
 *  - Lista de relatórios (cards)
 *  - Relatório de Emoções   (7 / 30 / 90 dias)
 *  - Relatório de Usuários  (7 / 30 / 90 dias)
 *  - Tendências             (30 / 60 / 90 dias) com gráfico semanal
 *  - Exportar Dados         (CSV ou PDF, escolhendo conteúdo e período)
 *
 * Todos os dados são AGREGADOS e ANÔNIMOS (o admin vê o clima do ambiente,
 * nunca quem registrou o quê). O PDF usa a impressão do navegador
 * ("Salvar como PDF"), que preserva emojis e acentos.
 */

// ---------- utilidades de interface ----------

const rotuloPeriodo = (n) => (n >= 3650 ? 'Tudo' : `${n} dias`);

/** Busca um relatório no backend sempre que o período muda. */
function useRelatorio(buscar, dias) {
  const [estado, setEstado] = useState({ dados: null, erro: '', carregando: true });

  useEffect(() => {
    let cancelado = false;
    setEstado(e => ({ ...e, carregando: true, erro: '' }));
    buscar(dias)
      .then(dados => { if (!cancelado) setEstado({ dados, erro: '', carregando: false }); })
      .catch(err => {
        if (!cancelado) setEstado({ dados: null, erro: err.message || 'Erro ao carregar relatório', carregando: false });
      });
    return () => { cancelado = true; };
  }, [buscar, dias]);

  return estado;
}

/** Cartão com a média em emoji (mesmo visual do dashboard). */
function CartaoMedia({ titulo, resumo }) {
  const emocao = resumo.total > 0 && resumo.emocaoMedia
    ? EMOCOES.find(e => e.valor === resumo.emocaoMedia)
    : null;
  return (
    <div className="admin-media-card" style={emocao ? { '--cor-emocao': emocao.cor } : undefined}>
      <span className="admin-media-titulo">{titulo}</span>
      <span className="admin-media-emoji">{emocao ? emocao.emoji : '—'}</span>
      <span className="admin-media-label">{emocao ? emocao.label : 'Sem dados'}</span>
      <span className="admin-media-desc">
        {resumo.total > 0
          ? `${resumo.media.toFixed(1)} de 5 · ${resumo.total} ${resumo.total === 1 ? 'registro' : 'registros'}`
          : 'Nenhum registro no período'}
      </span>
    </div>
  );
}

function Indicador({ valor, label, desc }) {
  return (
    <div className="rel-card">
      <span className="rel-card-valor">{valor}</span>
      <span className="rel-card-label">{label}</span>
      {desc && <span className="rel-card-desc">{desc}</span>}
    </div>
  );
}

/** Barra horizontal simples (rótulo, barra proporcional, valor). */
function LinhaBarra({ rotulo, valor, maximo, cor, texto }) {
  return (
    <div className="admin-semana-linha">
      <span className="admin-semana-dia rel-rotulo">{rotulo}</span>
      <div className="admin-barra-simples">
        <div
          className="admin-barra-simples-fill"
          style={{ width: `${maximo ? (valor / maximo) * 100 : 0}%`, background: cor }}
        />
      </div>
      <span className="admin-semana-total">{texto ?? valor}</span>
    </div>
  );
}

/** Moldura comum: voltar, título, períodos, ações (CSV/PDF) e estados de carregamento/erro. */
function Moldura({ titulo, onVoltar, dias, onDias, opcoes, estado, montarDoc, arquivo, onPdf, children }) {
  const doc = estado.dados && montarDoc ? montarDoc(estado.dados) : null;
  return (
    <div className="rel-tela">
      <button className="rel-voltar" onClick={onVoltar}>← Voltar aos relatórios</button>

      <div className="rel-topo">
        <h3 className="rel-titulo">{titulo}</h3>
        <div className="admin-periodos">
          {opcoes.map(n => (
            <button
              key={n}
              className={`admin-periodo ${dias === n ? 'admin-periodo--ativo' : ''}`}
              onClick={() => onDias(n)}
            >
              {rotuloPeriodo(n)}
            </button>
          ))}
        </div>
      </div>

      {estado.carregando && !estado.dados && <div className="admin-loading">Carregando...</div>}
      {estado.erro && <div className="rel-erro">{estado.erro}</div>}

      {estado.dados && (
        <>
          <p className="rel-periodo-info">
            Período: {formatarData(estado.dados.inicio)} a {formatarData(estado.dados.fim)}
          </p>

          {children(estado.dados)}

          {doc && (
            <div className="rel-acoes">
              <button className="rel-btn" onClick={() => baixarCSV(arquivo, doc)}>⬇ Exportar CSV</button>
              <button className="rel-btn rel-btn--sec" onClick={() => onPdf(doc)}>🖨 Exportar PDF</button>
            </div>
          )}
          <p className="rel-nota">
            Dados agregados e anônimos. O ORIS não realiza diagnósticos psicológicos ou médicos.
          </p>
        </>
      )}
    </div>
  );
}

// ---------- 1) Relatório de Emoções ----------

function RelatorioEmocoes({ onVoltar, onPdf }) {
  const [dias, setDias] = useState(7);
  const estado = useRelatorio(adminAPI.getRelatorioEmocoes, dias);

  const montarDoc = (d) => criarDocumento('Relatório de Emoções', d, [
    tabelaMedias(d),
    tabelaResumoEmocoes(d),
    tabelaTags(d),
    tabelaPorDia(d, 'geral', 'Registros por dia (app + tablet)'),
  ]);

  return (
    <Moldura titulo="Relatório de Emoções" onVoltar={onVoltar} dias={dias} onDias={setDias}
             opcoes={[7, 30, 90]} estado={estado} montarDoc={montarDoc}
             arquivo={`emocoes-${dias}d`} onPdf={onPdf}>
      {(d) => {
        const total = d.geral.total;
        const maior = EMOCOES.reduce((a, e) => ((d.geral.contagens[e.valor] || 0) > (d.geral.contagens[a.valor] || 0) ? e : a), EMOCOES[0]);
        const maximo = Math.max(1, ...EMOCOES.map(e => d.geral.contagens[e.valor] || 0));
        return (
          <>
            <div className="rel-cards">
              <Indicador valor={d.app.total} label="Registros no app" />
              <Indicador valor={d.dispositivo.total} label="Reações do tablet" />
              <Indicador
                valor={total > 0 ? `${maior.emoji} ${maior.label}` : '—'}
                label="Emoção mais usada"
                desc={total > 0 ? `${pct(d.geral.contagens[maior.valor], total)}% do total` : undefined}
              />
            </div>

            <div className="admin-tendencia">
              <h3 className="admin-secao-titulo">Média emocional</h3>
              <div className="admin-media-grid">
                <CartaoMedia titulo="Registros no app" resumo={d.app} />
                <CartaoMedia titulo="Tablet (IoT)" resumo={d.dispositivo} />
                <CartaoMedia titulo="Geral" resumo={d.geral} />
              </div>
            </div>

            <div className="admin-tendencia">
              <h3 className="admin-secao-titulo">Distribuição por emoção (app + tablet)</h3>
              {total === 0 ? (
                <p className="rel-vazio">Nenhum registro neste período.</p>
              ) : (
                <div className="admin-semana">
                  {EMOCOES.map(e => {
                    const q = d.geral.contagens[e.valor] || 0;
                    return (
                      <LinhaBarra key={e.valor} rotulo={`${e.emoji} ${e.label}`} valor={q}
                                  maximo={maximo} cor={e.cor} texto={`${q} (${pct(q, total)}%)`} />
                    );
                  })}
                </div>
              )}
            </div>

            <div className="admin-tendencia">
              <h3 className="admin-secao-titulo">Positivas × neutras × negativas</h3>
              {total === 0 ? (
                <p className="rel-vazio">Nenhum registro neste período.</p>
              ) : (
                <>
                  <div className="admin-pn-barra">
                    {d.geral.positivas > 0 && <div className="admin-pn-seg admin-pn-seg--pos" style={{ flex: d.geral.positivas }} />}
                    {d.geral.neutras > 0 && <div className="admin-pn-seg admin-pn-seg--neu" style={{ flex: d.geral.neutras }} />}
                    {d.geral.negativas > 0 && <div className="admin-pn-seg admin-pn-seg--neg" style={{ flex: d.geral.negativas }} />}
                  </div>
                  <div className="admin-pn-legenda">
                    <span className="admin-pn-item">😊 Positivas <strong>{d.geral.pctPositivas}%</strong> ({d.geral.positivas})</span>
                    <span className="admin-pn-item">😐 Neutras <strong>{d.geral.pctNeutras}%</strong> ({d.geral.neutras})</span>
                    <span className="admin-pn-item">😞 Negativas <strong>{d.geral.pctNegativas}%</strong> ({d.geral.negativas})</span>
                  </div>
                </>
              )}
            </div>

            <div className="admin-tendencia">
              <h3 className="admin-secao-titulo">Tags mais usadas</h3>
              {d.tags.length === 0 ? (
                <p className="rel-vazio">Nenhuma tag neste período.</p>
              ) : (
                <div className="rel-tags">
                  {d.tags.map(t => (
                    <span key={t.tag} className="rel-tag">{t.tag} <strong>{t.qtd}</strong></span>
                  ))}
                </div>
              )}
            </div>
          </>
        );
      }}
    </Moldura>
  );
}

// ---------- 2) Relatório de Usuários ----------

function RelatorioUsuarios({ onVoltar, onPdf }) {
  const [dias, setDias] = useState(30);
  const estado = useRelatorio(adminAPI.getRelatorioUsuarios, dias);

  const montarDoc = (u) => criarDocumento('Relatório de Usuários', u, [tabelaUsuarios(u), tabelaFaixas(u)]);

  return (
    <Moldura titulo="Relatório de Usuários" onVoltar={onVoltar} dias={dias} onDias={setDias}
             opcoes={[7, 30, 90]} estado={estado} montarDoc={montarDoc}
             arquivo={`usuarios-${dias}d`} onPdf={onPdf}>
      {(u) => {
        const maximo = Math.max(1, ...u.faixas.map(f => f.qtd));
        return (
          <>
            <div className="rel-cards">
              <Indicador valor={u.totalUsuarios} label="Usuários" />
              <Indicador valor={u.ativos} label="Ativos" desc={`${pct(u.ativos, u.totalUsuarios)}% · uso nos últimos ${u.diasParaInativar} dias`} />
              <Indicador valor={u.inativos} label="Inativos" desc={`${pct(u.inativos, u.totalUsuarios)}%`} />
              <Indicador valor={u.banidos} label="Banidos" />
            </div>

            <div className="rel-cards">
              <Indicador valor={`${pct(u.participantes, u.totalUsuarios)}%`} label="Participação" desc={`${u.participantes} usuários registraram no período`} />
              <Indicador valor={u.registrosNoPeriodo} label="Registros no período" />
              <Indicador valor={String(u.mediaRegistrosPorParticipante).replace('.', ',')} label="Média por participante" desc="registros por usuário" />
              <Indicador valor={u.novosNoPeriodo} label="Novos usuários" desc="criaram conta no período" />
            </div>

            <div className="admin-tendencia">
              <h3 className="admin-secao-titulo">Contas públicas × privadas</h3>
              {u.totalUsuarios === 0 ? (
                <p className="rel-vazio">Nenhum usuário cadastrado.</p>
              ) : (
                <>
                  <div className="admin-pn-barra">
                    {u.contasPublicas > 0 && <div className="admin-pn-seg admin-pn-seg--pos" style={{ flex: u.contasPublicas }} />}
                    {u.contasPrivadas > 0 && <div className="admin-pn-seg admin-pn-seg--neu" style={{ flex: u.contasPrivadas }} />}
                  </div>
                  <div className="admin-pn-legenda">
                    <span className="admin-pn-item">🌐 Públicas <strong>{pct(u.contasPublicas, u.totalUsuarios)}%</strong> ({u.contasPublicas})</span>
                    <span className="admin-pn-item">🔒 Privadas <strong>{pct(u.contasPrivadas, u.totalUsuarios)}%</strong> ({u.contasPrivadas})</span>
                  </div>
                </>
              )}
            </div>

            <div className="admin-tendencia">
              <h3 className="admin-secao-titulo">Participação por quantidade de registros</h3>
              <div className="admin-semana">
                {u.faixas.map(f => (
                  <LinhaBarra key={f.faixa} rotulo={f.faixa} valor={f.qtd} maximo={maximo} cor="var(--roxo-medio)" />
                ))}
              </div>
            </div>
          </>
        );
      }}
    </Moldura>
  );
}

// ---------- 3) Tendências ----------

const FONTES = [
  { id: 'geral', label: 'Geral' },
  { id: 'app', label: 'App' },
  { id: 'dispositivo', label: 'Tablet' },
];

/** Gráfico de linha da média semanal (eixo vertical com os emojis de 1 a 5). */
function GraficoSemanal({ semanas }) {
  const L = 52, R = 16, T = 16, B = 30, W = 640, H = 240;
  const largura = W - L - R;
  const altura = H - T - B;
  const n = semanas.length;
  const x = (i) => L + (n === 1 ? largura / 2 : (i / (n - 1)) * largura);
  const y = (v) => T + ((5 - v) / 4) * altura;

  // Segmentos contínuos (semanas sem registros quebram a linha)
  const segmentos = [];
  let atual = [];
  semanas.forEach((s, i) => {
    if (s.media != null) atual.push([x(i), y(s.media)]);
    else if (atual.length) { segmentos.push(atual); atual = []; }
  });
  if (atual.length) segmentos.push(atual);

  const passo = Math.max(1, Math.ceil(n / 7));

  return (
    <div className="rel-grafico">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Média emocional por semana">
        {EMOCOES.map((e, i) => (
          <g key={e.valor}>
            <line x1={L} x2={W - R} y1={y(i + 1)} y2={y(i + 1)} className="rel-grade" />
            <text x={L - 10} y={y(i + 1) + 6} textAnchor="end" fontSize="18">{e.emoji}</text>
          </g>
        ))}
        {segmentos.map((seg, i) => (
          <polyline key={i} points={seg.map(p => p.join(',')).join(' ')} className="rel-linha" />
        ))}
        {semanas.map((s, i) => s.media != null && (
          <circle key={i} cx={x(i)} cy={y(s.media)} r="4.5" className="rel-ponto">
            <title>{`Semana de ${formatarDiaMes(s.inicio)}: média ${s.media.toFixed(1)} (${s.total} registros)`}</title>
          </circle>
        ))}
        {semanas.map((s, i) => i % passo === 0 && (
          <text key={i} x={x(i)} y={H - 8} textAnchor="middle" className="rel-eixo-x">{formatarDiaMes(s.inicio)}</text>
        ))}
      </svg>
    </div>
  );
}

function RelatorioTendencias({ onVoltar, onPdf }) {
  const [dias, setDias] = useState(90);
  const [fonte, setFonte] = useState('geral');
  const estado = useRelatorio(adminAPI.getRelatorioEmocoes, dias);

  const montarDoc = (d) => {
    const semanas = agruparSemanas(d, fonte);
    const nomeFonte = FONTES.find(f => f.id === fonte).label;
    return criarDocumento('Tendências Emocionais', d, [
      tabelaSemanas(semanas, `Média semanal (${nomeFonte})`),
      tabelaMedias(d),
    ]);
  };

  return (
    <Moldura titulo="Tendências" onVoltar={onVoltar} dias={dias} onDias={setDias}
             opcoes={[30, 60, 90]} estado={estado} montarDoc={montarDoc}
             arquivo={`tendencias-${dias}d`} onPdf={onPdf}>
      {(d) => {
        const semanas = agruparSemanas(d, fonte);
        const t = resumirTendencia(semanas);
        const sinal = t.direcao === 'melhora' ? '▲' : t.direcao === 'queda' ? '▼' : '●';
        const totalPeriodo = semanas.reduce((s, w) => s + w.total, 0);
        const emo = (m) => (m != null ? emocaoDaMediaNumerica(m) : null);

        return (
          <>
            <div className="admin-periodos rel-fontes">
              {FONTES.map(f => (
                <button key={f.id}
                        className={`admin-periodo ${fonte === f.id ? 'admin-periodo--ativo' : ''}`}
                        onClick={() => setFonte(f.id)}>
                  {f.label}
                </button>
              ))}
            </div>

            <div className={`rel-resumo rel-resumo--${t.direcao}`}>
              <span className="rel-resumo-sinal">{sinal}</span>
              <p>{TEXTO_TENDENCIA[t.direcao]}</p>
            </div>

            <div className="admin-tendencia">
              <h3 className="admin-secao-titulo">Média emocional por semana</h3>
              {totalPeriodo === 0 ? (
                <p className="rel-vazio">Nenhum registro neste período.</p>
              ) : (
                <GraficoSemanal semanas={semanas} />
              )}
            </div>

            <div className="rel-cards">
              <Indicador valor={emo(t.m1) ? `${emo(t.m1).emoji} ${t.m1.toFixed(1)}` : '—'}
                         label="Início do período" desc={t.m1 != null ? `${t.neg1}% negativas` : 'sem dados'} />
              <Indicador valor={emo(t.m2) ? `${emo(t.m2).emoji} ${t.m2.toFixed(1)}` : '—'}
                         label="Fim do período" desc={t.m2 != null ? `${t.neg2}% negativas` : 'sem dados'} />
              <Indicador valor={t.melhor ? `${emo(t.melhor.media).emoji} ${t.melhor.media.toFixed(1)}` : '—'}
                         label="Semana mais leve" desc={t.melhor ? `de ${formatarDiaMes(t.melhor.inicio)}` : 'poucos dados'} />
              <Indicador valor={t.pior ? `${emo(t.pior.media).emoji} ${t.pior.media.toFixed(1)}` : '—'}
                         label="Semana mais pesada" desc={t.pior ? `de ${formatarDiaMes(t.pior.inicio)}` : 'poucos dados'} />
            </div>
          </>
        );
      }}
    </Moldura>
  );
}

// ---------- 4) Exportar dados ----------

const CONTEUDOS = [
  { id: 'completo', label: 'Relatório completo (resumo + série diária)' },
  { id: 'app', label: 'Registros do app por dia' },
  { id: 'tablet', label: 'Reações do tablet por dia' },
  { id: 'usuarios', label: 'Indicadores de usuários' },
];
const PERIODOS_EXPORT = [7, 30, 90, 3650];

function ExportarDados({ onVoltar, onPdf }) {
  const [dias, setDias] = useState(30);
  const [conteudo, setConteudo] = useState('completo');
  const emocoes = useRelatorio(adminAPI.getRelatorioEmocoes, dias);
  const usuarios = useRelatorio(adminAPI.getRelatorioUsuarios, dias);

  const pronto = emocoes.dados && usuarios.dados;
  const erro = emocoes.erro || usuarios.erro;

  const montarDoc = () => {
    const e = emocoes.dados;
    const u = usuarios.dados;
    switch (conteudo) {
      case 'app':
        return criarDocumento('Registros do app por dia', e, [tabelaPorDia(e, 'app', 'Registros do app por dia')]);
      case 'tablet':
        return criarDocumento('Reações do tablet por dia', e, [tabelaPorDia(e, 'dispositivo', 'Reações do tablet por dia')]);
      case 'usuarios':
        return criarDocumento('Indicadores de usuários', u, [tabelaUsuarios(u), tabelaFaixas(u)]);
      default:
        return criarDocumento('Relatório completo', e, [
          tabelaMedias(e), tabelaResumoEmocoes(e), tabelaTags(e),
          tabelaPorDia(e, 'app', 'Registros do app por dia'),
          tabelaPorDia(e, 'dispositivo', 'Reações do tablet por dia'),
          tabelaUsuarios(u), tabelaFaixas(u),
        ]);
    }
  };

  const nomeArquivo = `${conteudo}-${dias >= 3650 ? 'tudo' : `${dias}d`}`;

  return (
    <div className="rel-tela">
      <button className="rel-voltar" onClick={onVoltar}>← Voltar aos relatórios</button>
      <div className="rel-topo"><h3 className="rel-titulo">Exportar Dados</h3></div>

      <div className="admin-tendencia rel-form">
        <label className="rel-campo">
          <span>Conteúdo</span>
          <select className="rel-select" value={conteudo} onChange={e => setConteudo(e.target.value)}>
            {CONTEUDOS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </label>
        <label className="rel-campo">
          <span>Período</span>
          <select className="rel-select" value={dias} onChange={e => setDias(Number(e.target.value))}>
            {PERIODOS_EXPORT.map(n => (
              <option key={n} value={n}>{n >= 3650 ? 'Todos os períodos' : `Últimos ${n} dias`}</option>
            ))}
          </select>
        </label>

        {!pronto && !erro && <p className="rel-vazio">Carregando dados...</p>}
        {erro && <div className="rel-erro">{erro}</div>}

        <div className="rel-acoes">
          <button className="rel-btn" disabled={!pronto} onClick={() => baixarCSV(nomeArquivo, montarDoc())}>⬇ Baixar CSV</button>
          <button className="rel-btn rel-btn--sec" disabled={!pronto} onClick={() => onPdf(montarDoc())}>🖨 Gerar PDF</button>
        </div>
      </div>

      <p className="rel-nota">
        O CSV usa ponto e vírgula e abre direto no Excel. Para o PDF, escolha &quot;Salvar como PDF&quot; na janela de impressão.
        Os dados são agregados e anônimos.
      </p>
    </div>
  );
}

// ---------- impressão (PDF) ----------

/** Conteúdo exibido só na impressão. Renderizado fora do #root via portal. */
function Impressao({ doc }) {
  return createPortal(
    <div className="rel-print">
      <h1>ORIS — {doc.titulo}</h1>
      <p className="rel-print-sub">
        Período: {doc.periodo} · Gerado em {new Date().toLocaleString('pt-BR')}
      </p>
      {doc.secoes.map(sec => (
        <section key={sec.titulo}>
          <h2>{sec.titulo}</h2>
          <table>
            <thead>
              <tr>{sec.colunas.map(c => <th key={c}>{c}</th>)}</tr>
            </thead>
            <tbody>
              {sec.linhas.length === 0 ? (
                <tr><td colSpan={sec.colunas.length}>Sem dados no período.</td></tr>
              ) : (
                sec.linhas.map((l, i) => (
                  <tr key={i}>{l.map((v, j) => <td key={j}>{v}</td>)}</tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      ))}
      <p className="rel-print-nota">
        Dados agregados e anônimos. O ORIS não realiza diagnósticos psicológicos ou médicos e não substitui
        avaliações técnicas ou profissionais especializados.
      </p>
    </div>,
    document.body
  );
}

// ---------- componente principal ----------

const LISTA = [
  { id: 'emocoes', titulo: 'Relatório de Emoções', desc: 'Análise detalhada de emoções por período', periodo: 'Últimos 7 dias' },
  { id: 'usuarios', titulo: 'Relatório de Usuários', desc: 'Atividade e engajamento dos usuários', periodo: 'Últimos 30 dias' },
  { id: 'tendencias', titulo: 'Tendências', desc: 'Análise de tendências emocionais', periodo: 'Últimos 90 dias' },
  { id: 'exportar', titulo: 'Exportar Dados', desc: 'Baixe dados em formato CSV ou PDF', periodo: 'Todos os períodos' },
];

export default function Relatorios() {
  const [tela, setTela] = useState(null);
  const [docImpressao, setDocImpressao] = useState(null);

  // Ao pedir um PDF: esconde o app, abre a impressão e restaura tudo depois
  useEffect(() => {
    if (!docImpressao) return undefined;

    const tituloOriginal = document.title;
    document.title = `oris-${docImpressao.titulo.toLowerCase().replace(/\s+/g, '-')}-${hojeISO()}`;
    document.body.classList.add('imprimindo-relatorio');

    const limpar = () => {
      document.body.classList.remove('imprimindo-relatorio');
      document.title = tituloOriginal;
      setDocImpressao(null);
    };

    window.addEventListener('afterprint', limpar, { once: true });
    const t = setTimeout(() => {
      window.print();
      setTimeout(limpar, 500);
    }, 200);

    return () => {
      clearTimeout(t);
      window.removeEventListener('afterprint', limpar);
      document.body.classList.remove('imprimindo-relatorio');
      document.title = tituloOriginal;
    };
  }, [docImpressao]);

  const voltar = () => setTela(null);
  const props = { onVoltar: voltar, onPdf: setDocImpressao };

  return (
    <>
      {tela === null && (
        <div className="admin-relatorios">
          {LISTA.map(rel => (
            <div key={rel.id} className="admin-relatorio-card">
              <div>
                <h3 className="admin-relatorio-titulo">{rel.titulo}</h3>
                <p className="admin-relatorio-desc">{rel.desc}</p>
                <p className="admin-relatorio-periodo">{rel.periodo}</p>
              </div>
              <button className="admin-relatorio-btn" onClick={() => setTela(rel.id)}>Ver</button>
            </div>
          ))}
        </div>
      )}

      {tela === 'emocoes' && <RelatorioEmocoes {...props} />}
      {tela === 'usuarios' && <RelatorioUsuarios {...props} />}
      {tela === 'tendencias' && <RelatorioTendencias {...props} />}
      {tela === 'exportar' && <ExportarDados {...props} />}

      {docImpressao && <Impressao doc={docImpressao} />}
    </>
  );
}
