/**
 * relatorios.js: funções de apoio das telas de Relatórios (admin).
 *
 * Tudo aqui trabalha com dados AGREGADOS e ANÔNIMOS vindos do backend
 * (contagens e médias — nunca nomes de usuários nem descrições de registros).
 *
 * Responsabilidades:
 *  - Montar as tabelas ("documentos") usadas na exportação CSV e PDF
 *  - Agrupar a série diária em semanas e calcular a tendência
 *  - Gerar o arquivo CSV (separador ";" e BOM, para abrir certo no Excel em português)
 */
import { EMOCOES } from './constantes';

// Pontuação de cada emoção (mesma escala do backend)
export const PONTOS = { HORRIVEL: 1, RUIM: 2, NEUTRO: 3, BOM: 4, OTIMO: 5 };

// ---------- datas ----------

/** '2026-12-03' → '03/12/2026' */
export function formatarData(iso) {
  if (!iso) return '';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

/** '2026-12-03' → '03/12' */
export function formatarDiaMes(iso) {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

/** Soma dias a uma data ISO ('YYYY-MM-DD'), sem depender de fuso horário. */
export function somarDias(iso, n) {
  const [a, m, d] = iso.split('-').map(Number);
  const data = new Date(a, m - 1, d + n);
  const mm = String(data.getMonth() + 1).padStart(2, '0');
  const dd = String(data.getDate()).padStart(2, '0');
  return `${data.getFullYear()}-${mm}-${dd}`;
}

function diferencaEmDias(isoA, isoB) {
  const [a1, m1, d1] = isoA.split('-').map(Number);
  const [a2, m2, d2] = isoB.split('-').map(Number);
  return Math.round((new Date(a2, m2 - 1, d2) - new Date(a1, m1 - 1, d1)) / 86400000);
}

export function hojeISO() {
  const h = new Date();
  return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
}

// ---------- contagens e médias ----------

/** Contagens de um dia, para a fonte: 'app' | 'dispositivo' | 'geral' */
export function contagensDoDia(dia, fonte) {
  const app = dia.app || {};
  const iot = dia.dispositivo || {};
  const r = {};
  EMOCOES.forEach(e => {
    r[e.valor] =
      (fonte !== 'dispositivo' ? (app[e.valor] || 0) : 0) +
      (fonte !== 'app' ? (iot[e.valor] || 0) : 0);
  });
  return r;
}

export const totalDe = (c) => Object.values(c).reduce((s, v) => s + v, 0);

export function mediaDe(c) {
  const t = totalDe(c);
  if (!t) return null;
  return EMOCOES.reduce((s, e) => s + (c[e.valor] || 0) * PONTOS[e.valor], 0) / t;
}

/** Emoção (com emoji/cor) mais próxima de uma média 1–5. */
export function emocaoDaMediaNumerica(media) {
  if (media == null) return null;
  const idx = Math.min(4, Math.max(0, Math.round(media) - 1));
  return EMOCOES[idx];
}

export const pct = (parte, total) => (total ? Math.round((parte * 100) / total) : 0);

// ---------- semanas e tendência ----------

/**
 * Agrupa a série diária em semanas (blocos de 7 dias a partir do início do período).
 * Retorna [{ inicio, contagens, total, media }] — inclui semanas sem registros.
 */
export function agruparSemanas(dados, fonte) {
  const qtdSemanas = Math.max(1, Math.ceil(dados.dias / 7));
  const semanas = Array.from({ length: qtdSemanas }, (_, i) => {
    const contagens = {};
    EMOCOES.forEach(e => { contagens[e.valor] = 0; });
    return { inicio: somarDias(dados.inicio, i * 7), contagens, total: 0, media: null };
  });

  dados.porDia.forEach(dia => {
    const idx = Math.floor(diferencaEmDias(dados.inicio, dia.data) / 7);
    if (idx < 0 || idx >= semanas.length) return;
    const c = contagensDoDia(dia, fonte);
    EMOCOES.forEach(e => { semanas[idx].contagens[e.valor] += c[e.valor]; });
  });

  semanas.forEach(s => {
    s.total = totalDe(s.contagens);
    s.media = mediaDe(s.contagens);
  });
  return semanas;
}

/**
 * Compara a primeira e a segunda metade do período.
 * Linguagem neutra: o sistema não faz diagnóstico, apenas descreve o clima registrado.
 */
export function resumirTendencia(semanas) {
  const metade = Math.floor(semanas.length / 2);
  const somar = (lista) => {
    const c = {};
    EMOCOES.forEach(e => { c[e.valor] = lista.reduce((s, w) => s + w.contagens[e.valor], 0); });
    return c;
  };
  const c1 = somar(semanas.slice(0, metade));
  const c2 = somar(semanas.slice(metade));
  const m1 = mediaDe(c1);
  const m2 = mediaDe(c2);
  const neg = (c) => pct((c.HORRIVEL || 0) + (c.RUIM || 0), totalDe(c));

  let direcao = 'sem-dados';
  if (m1 != null && m2 != null) {
    const delta = m2 - m1;
    direcao = delta >= 0.15 ? 'melhora' : delta <= -0.15 ? 'queda' : 'estavel';
  } else if (m2 != null || m1 != null) {
    direcao = 'estavel';
  }

  const comDados = semanas.filter(s => s.total >= 5);
  const melhor = comDados.length ? comDados.reduce((a, b) => (b.media > a.media ? b : a)) : null;
  const pior = comDados.length ? comDados.reduce((a, b) => (b.media < a.media ? b : a)) : null;

  return { m1, m2, neg1: neg(c1), neg2: neg(c2), direcao, melhor, pior };
}

export const TEXTO_TENDENCIA = {
  melhora: 'Os registros mais recentes estão mais positivos do que no início do período.',
  queda: 'Os registros mais recentes estão mais pesados do que no início do período. Pode ser um bom momento para observar o ambiente e conversar com as pessoas.',
  estavel: 'O clima emocional registrado se manteve estável ao longo do período.',
  'sem-dados': 'Ainda não há registros suficientes neste período.',
};

// ---------- tabelas (usadas no CSV e no PDF) ----------

export function tabelaPorDia(dados, fonte, titulo) {
  return {
    titulo,
    colunas: ['Data', ...EMOCOES.map(e => e.label), 'Total'],
    linhas: dados.porDia
      .map(d => {
        const c = contagensDoDia(d, fonte);
        return [formatarData(d.data), ...EMOCOES.map(e => c[e.valor]), totalDe(c)];
      })
      .filter(l => l[l.length - 1] > 0),
  };
}

export function tabelaResumoEmocoes(dados) {
  const total = dados.geral.total;
  const linhas = EMOCOES.map(e => {
    const a = dados.app.contagens[e.valor] || 0;
    const t = dados.dispositivo.contagens[e.valor] || 0;
    return [e.label, a, t, a + t, `${pct(a + t, total)}%`];
  });
  linhas.push(['Total', dados.app.total, dados.dispositivo.total, total, total ? '100%' : '0%']);
  return {
    titulo: 'Distribuição por emoção',
    colunas: ['Emoção', 'Registros no app', 'Reações do tablet', 'Total', '% do total'],
    linhas,
  };
}

export function tabelaMedias(dados) {
  const linha = (nome, r) => [
    nome,
    r.total,
    r.total ? String(r.media).replace('.', ',') : '-',
    r.emocaoMedia ? EMOCOES.find(e => e.valor === r.emocaoMedia).label : '-',
    `${r.pctPositivas}%`,
    `${r.pctNeutras}%`,
    `${r.pctNegativas}%`,
  ];
  return {
    titulo: 'Médias emocionais (escala de 1 a 5)',
    colunas: ['Fonte', 'Total', 'Média', 'Emoção equivalente', '% positivas', '% neutras', '% negativas'],
    linhas: [linha('Registros no app', dados.app), linha('Tablet (IoT)', dados.dispositivo), linha('Geral', dados.geral)],
  };
}

export function tabelaTags(dados) {
  return {
    titulo: 'Tags mais usadas',
    colunas: ['Tag', 'Quantidade'],
    linhas: dados.tags.map(t => [t.tag, t.qtd]),
  };
}

export function tabelaSemanas(semanas, titulo) {
  return {
    titulo,
    colunas: ['Semana (início)', 'Registros', 'Média (1 a 5)', 'Emoção equivalente'],
    linhas: semanas.map(s => [
      formatarData(s.inicio),
      s.total,
      s.media != null ? s.media.toFixed(2).replace('.', ',') : '-',
      s.media != null ? emocaoDaMediaNumerica(s.media).label : '-',
    ]),
  };
}

export function tabelaUsuarios(u) {
  return {
    titulo: 'Indicadores de usuários',
    colunas: ['Indicador', 'Valor'],
    linhas: [
      ['Total de usuários', u.totalUsuarios],
      [`Ativos (uso nos últimos ${u.diasParaInativar} dias)`, u.ativos],
      ['Inativos', u.inativos],
      ['Contas banidas', u.banidos],
      ['Contas públicas', u.contasPublicas],
      ['Contas privadas', u.contasPrivadas],
      [`Novos usuários no período`, u.novosNoPeriodo],
      ['Usuários que registraram no período', u.participantes],
      ['Registros no período', u.registrosNoPeriodo],
      ['Média de registros por participante', String(u.mediaRegistrosPorParticipante).replace('.', ',')],
    ],
  };
}

export function tabelaFaixas(u) {
  return {
    titulo: 'Participação por quantidade de registros',
    colunas: ['Faixa', 'Usuários'],
    linhas: u.faixas.map(f => [f.faixa, f.qtd]),
  };
}

/** Monta o "documento" (título + seções) que alimenta o CSV e o PDF. */
export function criarDocumento(titulo, dados, secoes) {
  return {
    titulo,
    periodo: `${formatarData(dados.inicio)} a ${formatarData(dados.fim)}`,
    secoes,
  };
}

// ---------- CSV ----------

function escaparCSV(valor) {
  const s = valor == null ? '' : String(valor);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Baixa o documento como CSV (UTF-8 com BOM, separador ";" — abre certo no Excel em português). */
export function baixarCSV(nomeBase, doc) {
  const linhas = [escaparCSV(`ORIS - ${doc.titulo}`), escaparCSV(`Período: ${doc.periodo}`), ''];
  doc.secoes.forEach((sec, i) => {
    if (i > 0) linhas.push('');
    linhas.push(escaparCSV(sec.titulo));
    linhas.push(sec.colunas.map(escaparCSV).join(';'));
    sec.linhas.forEach(l => linhas.push(l.map(escaparCSV).join(';')));
  });

  const blob = new Blob(['\uFEFF' + linhas.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `oris-${nomeBase}-${hojeISO()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
