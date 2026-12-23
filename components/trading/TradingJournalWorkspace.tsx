"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { buildPerformanceReport, type PerformanceReport } from "@/lib/trading-journal/performance-report";
import { buildPerformanceAnalytics, type PerformanceAnalytics } from "@/lib/trading-journal/performance-analytics";
import { buildCalendarMonths } from "@/lib/trading-journal/calendar";
import { filterTradesByDateRange, resolveTradeDateRange, type TradeDateRangePreset } from "@/lib/trading-journal/date-range";
import { buildPerformanceCurve, buildPerformanceYAxisTicks, formatPerformanceAxisTick } from "@/lib/trading-journal/performance-chart";
import { loadTicketPageWithTaxAvailabilityFallback } from "@/lib/trading-journal/tax-availability-compat";
import {
  buildMt4TicketRows,
  makeSourceFilePath,
  MAX_MT4_TICKETS_PER_IMPORT,
  MAX_SOURCE_FILE_BYTES,
  MT4_SOURCE_BUCKET,
} from "../../lib/trading-journal/import-mapping";
import type { Mt4ClosedTrade, Mt4StatementPreview } from "../../lib/trading-journal/mt4-statement";
import type { SupabasePublicConfig } from "../../lib/supabase/config";
import { createTradingBrowserClient } from "../../lib/supabase/browser";
import TradingJournalImporter from "./TradingJournalImporter";

type Language = "pt" | "en";
type Account = { id: string; label: string; mode: "demo" | "live" | "unknown"; currency: string | null };
type ImportBatch = {
  id: string;
  source_file_name: string;
  source_file_path: string;
  imported_at: string;
  source_ticket_count: number;
  imported_ticket_count: number;
  currency: string | null;
};
type TicketRow = {
  source_record_id: string;
  open_time_source: string;
  close_time_source: string;
  side: "buy" | "sell";
  volume: number | string;
  symbol: string;
  entry_price: number | string;
  stop_loss: number | string | null;
  take_profit: number | string | null;
  exit_price: number | string;
  commission: number | string;
  taxes: number | string;
  taxes_available?: boolean;
  swap: number | string;
  gross_profit: number | string;
  net_profit: number | string;
  source_comment: string | null;
};

type WorkspaceCopy = {
  accounts: string;
  accountName: string;
  accountNamePlaceholder: string;
  mode: string;
  demo: string;
  live: string;
  unknown: string;
  currency: string;
  currencyPlaceholder: string;
  createAccount: string;
  createAccountSection: string;
  creatingAccount: string;
  selectAccount: string;
  currentAccount: string;
  emptyAction: string;
  loading: string;
  setupError: string;
  authError: string;
  createError: string;
  reportTitle: string;
  netResultPeriod: string;
  dateRangeLabel: string;
  allHistory: string;
  today: string;
  thisWeek: string;
  thisMonth: string;
  lastMonth: string;
  last3Months: string;
  last6Months: string;
  thisYear: string;
  custom: string;
  startDate: string;
  endDate: string;
  customRangeHint: string;
  noTradesInPeriod: string;
  netResult: string;
  noTrades: string;
  trades: string;
  winRate: string;
  profitFactor: string;
  maxDrawdown: string;
  grossProfit: string;
  costs: string;
  taxesWarning: string;
  overviewTab: string;
  operationsTab: string;
  dailyTab: string;
  calendarTitle: string;
  monthResult: string;
  tradingDays: string;
  positiveDay: string;
  negativeDay: string;
  noTradesDay: string;
  performanceChart: string;
  historyPeriod: string;
  closeDate: string;
  ticketLabel: string;
  symbolLabel: string;
  sideLabel: string;
  volumeLabel: string;
  entryLabel: string;
  exitLabel: string;
  dailyResult: string;
  accumulated: string;
  showMore: string;
  noDailyData: string;
  clearDayFilter: string;
  calendarHint: string;
  previousMonth: string;
  nextMonth: string;
  averageWin: string;
  averageLoss: string;
  bySymbol: string;
  hourActivity: string;
  sideBreakdown: string;
  volumeByDay: string;
  dailySummary: string;
  sourceHourNote: string;
  unparsedHourWarning: (count: number) => string;
  lots: string;
  totalVolume: string;
  averageVolume: string;
  daysSummary: (count: number) => string;
  tradeCountShort: string;
  winsShort: string;
  winRateShort: string;
  recentFiles: string;
  downloaded: string;
  downloadError: string;
  importSaved: (newCount: number, sourceCount: number) => string;
  currencyMismatch: string;
  invalidAccount: string;
  invalidCurrency: string;
};

const copy: Record<Language, WorkspaceCopy> = {
  pt: {
    accounts: "Contas de trading",
    accountName: "Nome da conta",
    accountNamePlaceholder: "Ex.: MT4 principal",
    mode: "Tipo",
    demo: "Demo",
    live: "Real",
    unknown: "Não informado",
    currency: "Moeda",
    currencyPlaceholder: "USD",
    createAccount: "Criar conta",
    createAccountSection: "Adicionar conta de trading",
    creatingAccount: "Criando…",
    selectAccount: "Selecionar conta",
    currentAccount: "Conta ativa",
    emptyAction: "Importar histórico",
    loading: "Carregando dados privados…",
    setupError: "Não consegui carregar o diário. Tente recarregar a página; esta falha não altera os dados que já foram salvos.",
    authError: "Sua sessão expirou. Entre novamente antes de continuar.",
    createError: "Não consegui criar a conta. Confira o nome/moeda e tente novamente.",
    reportTitle: "Relatório de performance",
    netResultPeriod: "Saldo no período (resultado líquido)",
    dateRangeLabel: "Período",
    allHistory: "Todo o histórico",
    today: "Hoje",
    thisWeek: "Esta semana",
    thisMonth: "Este mês",
    lastMonth: "Mês passado",
    last3Months: "Últimos 3 meses",
    last6Months: "Últimos 6 meses",
    thisYear: "Este ano",
    custom: "Personalizado",
    startDate: "Data inicial",
    endDate: "Data final",
    customRangeHint: "Escolha uma data inicial e uma data final válidas.",
    noTradesInPeriod: "Não há operações fechadas neste período.",
    netResult: "Resultado líquido",
    noTrades: "Ainda não há tickets salvos nesta conta. Importe um relatório detalhado MT4 abaixo.",
    trades: "Tickets fechados",
    winRate: "Taxa de acerto",
    profitFactor: "Profit factor",
    maxDrawdown: "Drawdown máximo",
    grossProfit: "Resultado bruto",
    costs: "Custos (comissão, taxas e swap)",
    taxesWarning: "O relatório não confirma se o MT4 incluiu impostos. O resultado líquido pode não incluir impostos cobrados pelo broker.",
    overviewTab: "Análises",
    operationsTab: "Operações",
    dailyTab: "Calendário",
    calendarTitle: "Calendário de performance",
    monthResult: "Resultado do mês",
    tradingDays: "Dias operados",
    positiveDay: "Lucro",
    negativeDay: "Prejuízo",
    noTradesDay: "Sem operação",
    performanceChart: "Resultado líquido acumulado",
    historyPeriod: "Histórico completo",
    closeDate: "Fechamento",
    ticketLabel: "Ticket",
    symbolLabel: "Ativo",
    sideLabel: "Lado",
    volumeLabel: "Volume",
    entryLabel: "Entrada",
    exitLabel: "Saída",
    dailyResult: "Resultado do dia",
    accumulated: "Acumulado",
    showMore: "Ver mais operações",
    noDailyData: "Ainda não há operações para mostrar.",
    clearDayFilter: "Limpar filtro do dia",
    calendarHint: "Selecione um dia com operações para abrir esses trades.",
    previousMonth: "Mês anterior",
    nextMonth: "Próximo mês",
    averageWin: "Ganho médio por trade",
    averageLoss: "Perda média por trade",
    bySymbol: "Resultado por ativo",
    hourActivity: "Resultado por hora de abertura",
    sideBreakdown: "Compra × venda",
    volumeByDay: "Volume negociado por dia",
    dailySummary: "Resumo diário",
    sourceHourNote: "Hora conforme exportada pelo MT4; fuso do servidor não identificado.",
    unparsedHourWarning: (count) => `${count} operação(ões) sem horário reconhecido ficaram fora do gráfico.`,
    lots: "lotes",
    totalVolume: "Volume total",
    averageVolume: "Lotes por operação (média)",
    daysSummary: (count) => `${count} ${count === 1 ? "dia" : "dias"}`,
    tradeCountShort: "operações",
    winsShort: "ganhos",
    winRateShort: "acerto",
    recentFiles: "Arquivos MT4 salvos (privados)",
    downloaded: "Download iniciado. O link privado expira em 60 segundos.",
    downloadError: "Não consegui gerar o download privado. Tente novamente.",
    importSaved: (newCount, sourceCount) => `HTML salvo privadamente. ${newCount} ticket(s) novo(s) gravado(s) de ${sourceCount}; IDs já existentes foram ignorados sem sobrescrever dados.`,
    currencyMismatch: "A moeda do arquivo não corresponde à conta. Crie outra conta ou use um arquivo da mesma moeda.",
    invalidAccount: "Informe um nome para a conta (até 100 caracteres).",
    invalidCurrency: "Informe uma moeda ISO de 3 letras (por exemplo, USD) ou deixe em branco.",
  },
  en: {
    accounts: "Trading accounts",
    accountName: "Account name",
    accountNamePlaceholder: "e.g. Main MT4",
    mode: "Type",
    demo: "Demo",
    live: "Live",
    unknown: "Not specified",
    currency: "Currency",
    currencyPlaceholder: "USD",
    createAccount: "Create account",
    createAccountSection: "Add a trading account",
    creatingAccount: "Creating…",
    selectAccount: "Choose account",
    currentAccount: "Active account",
    emptyAction: "Import history",
    loading: "Loading private data…",
    setupError: "Could not load the journal. Try refreshing; this error does not change data that has already been saved.",
    authError: "Your session expired. Sign in again before continuing.",
    createError: "Could not create the account. Check the name/currency and try again.",
    reportTitle: "Performance report",
    netResultPeriod: "Period balance (net P&L)",
    dateRangeLabel: "Period",
    allHistory: "All History",
    today: "Today",
    thisWeek: "This week",
    thisMonth: "This month",
    lastMonth: "Last month",
    last3Months: "Last 3 months",
    last6Months: "Last 6 months",
    thisYear: "This year",
    custom: "Custom",
    startDate: "Start date",
    endDate: "End date",
    customRangeHint: "Choose a valid start and end date.",
    noTradesInPeriod: "No closed trades in this period.",
    netResult: "Net result",
    noTrades: "No tickets are saved for this account yet. Import a detailed MT4 statement below.",
    trades: "Closed tickets",
    winRate: "Win rate",
    profitFactor: "Profit factor",
    maxDrawdown: "Maximum drawdown",
    grossProfit: "Gross result",
    costs: "Costs (commission, taxes, and swap)",
    taxesWarning: "This report does not confirm whether MT4 included taxes. Net results may not include taxes charged by the broker.",
    overviewTab: "Charts",
    operationsTab: "Trades",
    dailyTab: "Daily P&L",
    calendarTitle: "Performance calendar",
    monthResult: "Monthly result",
    tradingDays: "Trading days",
    positiveDay: "Profit",
    negativeDay: "Loss",
    noTradesDay: "No trades",
    performanceChart: "Cumulative net P&L",
    historyPeriod: "All history",
    closeDate: "Closed",
    ticketLabel: "Ticket",
    symbolLabel: "Symbol",
    sideLabel: "Side",
    volumeLabel: "Volume",
    entryLabel: "Entry",
    exitLabel: "Exit",
    dailyResult: "Daily result",
    accumulated: "Cumulative",
    showMore: "Show more trades",
    noDailyData: "No trades to display yet.",
    clearDayFilter: "Clear day filter",
    calendarHint: "Select a day with trades to open those operations.",
    previousMonth: "Previous month",
    nextMonth: "Next month",
    averageWin: "Average profit per trade",
    averageLoss: "Average loss per trade",
    bySymbol: "Result by symbol",
    hourActivity: "Net P&L by open hour",
    sideBreakdown: "Buy vs. sell",
    volumeByDay: "Daily traded volume",
    dailySummary: "Daily summary",
    sourceHourNote: "Time as exported by MT4; server timezone not identified.",
    unparsedHourWarning: (count) => `${count} trade(s) without a recognized time were left out of the chart.`,
    lots: "lots",
    totalVolume: "Total volume",
    averageVolume: "Lots per trade (average)",
    daysSummary: (count) => `${count} ${count === 1 ? "day" : "days"}`,
    tradeCountShort: "trades",
    winsShort: "wins",
    winRateShort: "win rate",
    recentFiles: "Saved MT4 files (private)",
    downloaded: "Download started. The private link expires in 60 seconds.",
    downloadError: "Could not generate the private download. Please try again.",
    importSaved: (newCount, sourceCount) => `HTML saved privately. ${newCount} new ticket(s) stored from ${sourceCount}; existing IDs were skipped without overwriting data.`,
    currencyMismatch: "The file currency does not match this account. Create another account or use a file with the same currency.",
    invalidAccount: "Enter an account name (up to 100 characters).",
    invalidCurrency: "Enter a 3-letter ISO currency (for example, USD), or leave blank.",
  },
};

function numberValue(value: number | string | null) {
  if (value === null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toTrade(row: TicketRow): Mt4ClosedTrade {
  return {
    ticket: String(row.source_record_id),
    openTime: row.open_time_source,
    closeTime: row.close_time_source,
    side: row.side,
    volume: Number(row.volume),
    symbol: row.symbol,
    entryPrice: Number(row.entry_price),
    stopLoss: numberValue(row.stop_loss),
    takeProfit: numberValue(row.take_profit),
    exitPrice: Number(row.exit_price),
    commission: Number(row.commission),
    taxes: Number(row.taxes),
    taxesAvailable: row.taxes_available,
    swap: Number(row.swap),
    profit: Number(row.gross_profit),
    netProfit: Number(row.net_profit),
    comment: row.source_comment ?? "",
  };
}

function money(value: number | null, currency: string | null, lang: Language) {
  if (value === null) return "—";
  const locale = lang === "pt" ? "pt-BR" : "en-US";
  if (!currency) return value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

function safeFileName(name: string) {
  const cleaned = name.replace(/[\\/\u0000-\u001f\u007f]/g, "_").trim() || "mt4-statement.html";
  if (cleaned.length <= 255) return cleaned;
  const extension = /\.htm$/i.test(cleaned) ? ".htm" : ".html";
  return `${cleaned.slice(0, 255 - extension.length)}${extension}`;
}

async function sha256(file: File) {
  if (!globalThis.crypto?.subtle) throw new Error("Secure file hashing is unavailable in this browser.");
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function StatCard({ label, value, tone = "neutral", featured = false }: { label: string; value: string | number; tone?: "neutral" | "positive" | "negative"; featured?: boolean }) {
  const cardTone = featured
    ? tone === "negative" ? "border-rose-100 bg-rose-50/70" : "border-emerald-100 bg-emerald-50/70"
    : "border-slate-100 bg-slate-50";
  const valueTone = tone === "positive"
    ? "text-emerald-700"
    : tone === "negative" ? "text-rose-700" : "text-slate-950";
  return (
    <div className={`flex min-h-[108px] min-w-0 flex-col justify-center rounded-2xl border px-4 py-4 sm:px-5 ${cardTone}`}>
      <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-slate-500 sm:text-[11px]">{label}</p>
      <p className={`mt-3 break-words text-xl font-semibold leading-tight tabular-nums sm:text-2xl ${valueTone}`}>{value}</p>
    </div>
  );
}

function PerformanceChart({ points, currency, lang, label }: {
  points: PerformanceReport["dailyPerformance"];
  currency: string | null;
  lang: Language;
  label: string;
}) {
  const width = 920;
  const height = 320;
  const padding = { top: 20, right: 22, bottom: 42, left: 142 };
  const curve = buildPerformanceCurve(points);
  const sampled = curve.points;
  const last = sampled[sampled.length - 1];
  const yTicks = buildPerformanceYAxisTicks(curve.minimum, curve.maximum);
  const minimum = yTicks[0] ?? -1;
  const maximum = yTicks.at(-1) ?? 1;
  const span = Math.max(Number.EPSILON, maximum - minimum);
  const x = (index: number) => padding.left + (sampled.length <= 1 ? 0 : (index / (sampled.length - 1)) * (width - padding.left - padding.right));
  const y = (value: number) => padding.top + ((maximum - value) / span) * (height - padding.top - padding.bottom);
  const coordinates = sampled.map((point, index) => `${x(index)},${y(point.cumulativeNetProfit)}`);
  const baseline = y(0);
  const isPositive = (last?.cumulativeNetProfit ?? 0) >= 0;
  const lineColor = isPositive ? "#0f8b70" : "#d94b65";
  const areaPoints = sampled.length > 0 ? `${x(0)},${baseline} ${coordinates.join(" ")} ${x(sampled.length - 1)},${baseline}` : "";
  const locale = lang === "pt" ? "pt-BR" : "en-US";
  const tickStep = yTicks.length > 1 ? Math.abs(yTicks[1] - yTicks[0]) : 1;
  const dateIndexes = sampled.length > 2 ? [0, Math.floor((sampled.length - 1) / 2), sampled.length - 1]
    : sampled.map((_, index) => index);

  return (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" aria-label={label}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 sm:text-lg">{label}</h3>
          <p className="mt-1 text-xs text-slate-500">{lang === "pt" ? "P&L líquido por data de fechamento · escala na moeda da conta" : "Net P&L by close date · scale in account currency"}</p>
        </div>
        <span className={`rounded-lg px-3 py-1.5 text-sm font-semibold tabular-nums ${isPositive ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>
          {money(last?.cumulativeNetProfit ?? 0, currency, lang)}
        </span>
      </div>
      {sampled.length ? (
        <div className="mt-4 overflow-hidden rounded-xl border border-slate-100 bg-slate-50/70 px-1 py-3 sm:px-3">
          <svg className="h-56 w-full sm:h-64" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} preserveAspectRatio="none">
            <title>{label}</title>
            {yTicks.map((tick) => {
              const isZero = Math.abs(tick) < 1e-10;
              return <g key={tick}>
                <line x1={padding.left} x2={width - padding.right} y1={y(tick)} y2={y(tick)} stroke={isZero ? "#94a3b8" : "#e2e8f0"} strokeWidth={isZero ? 1.5 : 1} strokeDasharray={isZero ? undefined : "3 5"} />
                <text x={padding.left - 12} y={y(tick)} textAnchor="end" dominantBaseline="middle" fill={isZero ? "#475569" : "#64748b"} fontSize="13" fontWeight={isZero ? "600" : "400"} style={{ fontVariantNumeric: "tabular-nums" }}>{formatPerformanceAxisTick(tick, locale, currency, tickStep)}</text>
              </g>;
            })}
            <line x1={padding.left} x2={padding.left} y1={padding.top} y2={height - padding.bottom} stroke="#cbd5e1" strokeWidth="1" />
            <line x1={padding.left} x2={width - padding.right} y1={height - padding.bottom} y2={height - padding.bottom} stroke="#cbd5e1" strokeWidth="1" />
            <polygon points={areaPoints} fill={lineColor} fillOpacity="0.11" />
            {sampled.length > 1 ? <polyline points={coordinates.join(" ")} fill="none" stroke={lineColor} strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" /> : null}
            {sampled.map((point, index) => <circle key={`${point.day}-${index}`} cx={x(index)} cy={y(point.cumulativeNetProfit)} r={sampled.length > 60 ? 2 : 3.5} fill={lineColor} stroke="white" strokeWidth="1.5"><title>{`${point.day}: ${money(point.cumulativeNetProfit, currency, lang)}`}</title></circle>)}
            {dateIndexes.map((index) => <text key={`${sampled[index]?.day}-${index}`} x={x(index)} y={height - 10} textAnchor={index === 0 ? "start" : index === sampled.length - 1 ? "end" : "middle"} fill="#64748b" fontSize="12" style={{ fontVariantNumeric: "tabular-nums" }}>{sampled[index]?.day}</text>)}
          </svg>
          <p className="mt-1 text-right text-[11px] text-slate-500">{lang === "pt" ? "Linha de equilíbrio: 0" : "Break-even line: 0"}</p>
        </div>
      ) : <p className="mt-4 rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-500">—</p>}
    </section>
  );
}

function AnalyticsCard({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-base font-semibold text-slate-950 sm:text-lg">{title}</h3>
        {note ? <p className="max-w-full text-xs font-medium leading-5 text-slate-500 sm:max-w-[65%] sm:text-right">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

function HourActivityChart({ items, label, note, unparsedCount, warning, tradeLabel, volumeLabel, currency, lang }: {
  items: PerformanceAnalytics["byHour"];
  label: string;
  note: string;
  unparsedCount: number;
  warning: (count: number) => string;
  tradeLabel: string;
  volumeLabel: string;
  currency: string | null;
  lang: Language;
}) {
  const width = 920;
  const height = 280;
  const padding = { top: 16, right: 14, bottom: 40, left: 126 };
  const values = items.map((item) => item.netProfit);
  const ticks = buildPerformanceYAxisTicks(Math.min(0, ...values), Math.max(0, ...values));
  const minimum = ticks[0] ?? -1;
  const maximum = ticks.at(-1) ?? 1;
  const step = ticks.length > 1 ? Math.abs(ticks[1] - ticks[0]) : 1;
  const span = Math.max(Number.EPSILON, maximum - minimum);
  const y = (value: number) => padding.top + ((maximum - value) / span) * (height - padding.top - padding.bottom);
  const zeroY = y(0);
  const plotWidth = width - padding.left - padding.right;
  const slotWidth = plotWidth / Math.max(1, items.length);
  const barWidth = Math.min(22, slotWidth * 0.68);
  const locale = lang === "pt" ? "pt-BR" : "en-US";
  const visibleHours = [0, 3, 6, 9, 12, 15, 18, 21];

  return (
    <AnalyticsCard title={label} note={unparsedCount ? `${note} ${warning(unparsedCount)}` : note}>
      <svg className="mt-4 h-48 w-full sm:h-56" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} preserveAspectRatio="none">
        <title>{label}</title>
        {ticks.map((tick) => {
          const isZero = Math.abs(tick) < 1e-10;
          return <g key={tick}>
            <line x1={padding.left} x2={width - padding.right} y1={y(tick)} y2={y(tick)} stroke={isZero ? "#94a3b8" : "#e2e8f0"} strokeWidth={isZero ? 1.5 : 1} strokeDasharray={isZero ? undefined : "3 5"} />
            <text x={padding.left - 10} y={y(tick)} textAnchor="end" dominantBaseline="middle" fill={isZero ? "#475569" : "#64748b"} fontSize="12">{formatPerformanceAxisTick(tick, locale, currency, step)}</text>
          </g>;
        })}
        <line x1={padding.left} x2={padding.left} y1={padding.top} y2={height - padding.bottom} stroke="#cbd5e1" />
        <line x1={padding.left} x2={width - padding.right} y1={height - padding.bottom} y2={height - padding.bottom} stroke="#cbd5e1" />
        {items.map((item, index) => {
          const valueY = y(item.netProfit);
          const barHeight = Math.abs(zeroY - valueY);
          const barX = padding.left + index * slotWidth + (slotWidth - barWidth) / 2;
          const barY = Math.min(zeroY, valueY);
          const color = item.netProfit < 0 ? "#e34f68" : "#10a574";
          return <rect key={item.hour} x={barX} y={barY} width={barWidth} height={item.tradeCount ? Math.max(2, barHeight) : 0} rx="2" fill={color}>
            <title>{`${String(item.hour).padStart(2, "0")}:00 · ${item.tradeCount} ${tradeLabel} · ${money(item.netProfit, currency, lang)} · ${item.volume} ${volumeLabel}`}</title>
          </rect>;
        })}
        {visibleHours.map((hour) => {
          const index = items.findIndex((item) => item.hour === hour);
          const x = padding.left + Math.max(0, index) * slotWidth + slotWidth / 2;
          return <text key={hour} x={x} y={height - 12} textAnchor="middle" fill="#64748b" fontSize="11">{String(hour).padStart(2, "0")}</text>;
        })}
      </svg>
      <p className="mt-2 text-xs text-slate-500">{tradeLabel}: {items.reduce((sum, item) => sum + item.tradeCount, 0)}</p>
    </AnalyticsCard>
  );
}

function SideComparison({ items, currency, lang, labels }: {
  items: PerformanceAnalytics["bySide"];
  currency: string | null;
  lang: Language;
  labels: { sideBreakdown: string; winsShort: string; winRateShort: string; lots: string; tradeCountShort: string };
}) {
  const maxResult = Math.max(1, ...items.map((item) => Math.abs(item.netProfit)));
  return (
    <AnalyticsCard title={labels.sideBreakdown}>
      <div className="mt-4 space-y-4">
        {items.map((item) => {
          const isBuy = item.side === "buy";
          const sideName = isBuy ? (lang === "pt" ? "Compra" : "Buy") : (lang === "pt" ? "Venda" : "Sell");
          const resultTone = item.netProfit > 0 ? "bg-emerald-100/80 text-emerald-800" : item.netProfit < 0 ? "bg-rose-100/80 text-rose-800" : "bg-slate-100 text-slate-700";
          return <div key={item.side} className="rounded-2xl border border-slate-100 bg-slate-50 p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${isBuy ? "bg-emerald-100 text-emerald-900" : "bg-rose-100 text-rose-900"}`}>{sideName}</span>
              <span className={`rounded-lg px-2.5 py-1 text-sm font-semibold tabular-nums ${resultTone}`}>{money(item.netProfit, currency, lang)}</span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white">
              <span className={`block h-full rounded-full ${item.netProfit < 0 ? "bg-rose-500" : "bg-emerald-500"}`} style={{ width: `${item.netProfit ? Math.max(3, (Math.abs(item.netProfit) / maxResult) * 100) : 0}%` }} />
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-[11px] leading-4 text-slate-600">
              <span><b className="block text-slate-900">{item.tradeCount}</b>{labels.tradeCountShort}</span>
              <span><b className="block text-slate-900">{item.wins}</b>{labels.winsShort}</span>
              <span><b className="block text-slate-900">{item.winRatePercent.toFixed(0)}%</b>{labels.winRateShort}</span>
              <span className="col-span-3"><b className="text-slate-900">{item.volume.toLocaleString(lang === "pt" ? "pt-BR" : "en-US", { maximumFractionDigits: 4 })}</b> {labels.lots}</span>
            </div>
          </div>;
        })}
      </div>
    </AnalyticsCard>
  );
}

function VolumeByDayChart({ items, label, lotsLabel, daysSummary, locale }: {
  items: PerformanceAnalytics["volumeByDay"];
  label: string;
  lotsLabel: string;
  daysSummary: (count: number) => string;
  locale: string;
}) {
  const visible = items.slice(-28);
  const maximum = Math.max(0, ...visible.map((item) => item.volume));
  const ticks = buildPerformanceYAxisTicks(0, maximum || 1);
  const axisMaximum = ticks.at(-1) ?? 1;
  const step = ticks.length > 1 ? Math.abs(ticks[1] - ticks[0]) : 1;
  const width = 920;
  const height = 250;
  const padding = { top: 16, right: 14, bottom: 40, left: 90 };
  const span = Math.max(Number.EPSILON, axisMaximum);
  const y = (value: number) => padding.top + ((axisMaximum - value) / span) * (height - padding.top - padding.bottom);
  const plotWidth = width - padding.left - padding.right;
  const slotWidth = plotWidth / Math.max(1, visible.length);
  const barWidth = Math.max(2, Math.min(20, slotWidth * 0.7));
  const stride = Math.max(1, Math.ceil(visible.length / 7));

  return (
    <AnalyticsCard title={label}>
      <svg className="mt-4 h-48 w-full sm:h-56" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} preserveAspectRatio="none">
        <title>{label}</title>
        {ticks.map((tick) => <g key={tick}>
          <line x1={padding.left} x2={width - padding.right} y1={y(tick)} y2={y(tick)} stroke={tick === 0 ? "#94a3b8" : "#e2e8f0"} strokeWidth={tick === 0 ? 1.5 : 1} strokeDasharray={tick === 0 ? undefined : "3 5"} />
          <text x={padding.left - 10} y={y(tick)} textAnchor="end" dominantBaseline="middle" fill="#64748b" fontSize="12">{formatPerformanceAxisTick(tick, locale, null, step)}</text>
        </g>)}
        <line x1={padding.left} x2={padding.left} y1={padding.top} y2={height - padding.bottom} stroke="#cbd5e1" />
        <line x1={padding.left} x2={width - padding.right} y1={height - padding.bottom} y2={height - padding.bottom} stroke="#cbd5e1" />
        {visible.map((item, index) => {
          const barHeight = Math.max(0, y(0) - y(item.volume));
          const barX = padding.left + index * slotWidth + (slotWidth - barWidth) / 2;
          return <g key={item.day}>
            <rect x={barX} y={y(item.volume)} width={barWidth} height={barHeight} rx="2" fill="#1697d4">
              <title>{`${item.day} · ${item.tradeCount} · ${item.volume} ${lotsLabel}`}</title>
            </rect>
            {index % stride === 0 || index === visible.length - 1
              ? <text x={barX + barWidth / 2} y={height - 12} textAnchor="middle" fill="#64748b" fontSize="11">{item.day.slice(8)}</text>
              : null}
          </g>;
        })}
      </svg>
      <p className="mt-2 text-xs text-slate-500">{lotsLabel} · {daysSummary(visible.length)}</p>
    </AnalyticsCard>
  );
}

function DailySummaryTable({ report, volumeByDay, currency, lang, labels }: {
  report: PerformanceReport;
  volumeByDay: PerformanceAnalytics["volumeByDay"];
  currency: string | null;
  lang: Language;
  labels: { dailySummary: string; closeDate: string; tradeCountShort: string; lots: string; netResult: string };
}) {
  const recent = report.dailyPerformance.slice(-7).reverse();
  const volumes = new Map(volumeByDay.map((item) => [item.day, item.volume]));
  return (
    <AnalyticsCard title={labels.dailySummary}>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[430px] text-left text-xs">
          <thead className="text-[10px] font-semibold uppercase tracking-wide text-slate-400"><tr><th className="py-2 pr-2">{labels.closeDate}</th><th className="px-2 py-2 text-right">{labels.tradeCountShort}</th><th className="px-2 py-2 text-right">{labels.lots}</th><th className="py-2 pl-2 text-right">{labels.netResult}</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{recent.map((item) => <tr key={item.day}>
            <td className="whitespace-nowrap py-2 pr-2 font-semibold text-slate-700">{item.day}</td>
            <td className="px-2 py-2 text-right tabular-nums text-slate-600">{item.tradeCount}</td>
            <td className="px-2 py-2 text-right tabular-nums text-slate-600">{(volumes.get(item.day) ?? 0).toLocaleString(lang === "pt" ? "pt-BR" : "en-US", { maximumFractionDigits: 2 })}</td>
            <td className={`whitespace-nowrap py-2 pl-2 text-right font-semibold tabular-nums ${item.netProfit >= 0 ? "text-emerald-700" : "text-rose-700"}`}>{money(item.netProfit, currency, lang)}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </AnalyticsCard>
  );
}

export default function TradingJournalWorkspace({
  lang,
  ownerId,
  supabaseConfig,
}: {
  lang: Language;
  ownerId: string;
  supabaseConfig: SupabasePublicConfig;
}) {
  const labels = copy[lang];
  const supabaseUrl = supabaseConfig.url;
  const supabaseKey = supabaseConfig.key;
  const supabase = useMemo(() => createTradingBrowserClient({ url: supabaseUrl, key: supabaseKey }), [supabaseKey, supabaseUrl]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [report, setReport] = useState<PerformanceReport | null>(null);
  const [closedTrades, setClosedTrades] = useState<Mt4ClosedTrade[]>([]);
  const [activeTab, setActiveTab] = useState<"overview" | "operations" | "daily">("daily");
  const [visibleTradeCount, setVisibleTradeCount] = useState(20);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [dateRangePreset, setDateRangePreset] = useState<TradeDateRangePreset>("allHistory");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [calendarPage, setCalendarPage] = useState(-1);
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [accountLabel, setAccountLabel] = useState("");
  const [accountMode, setAccountMode] = useState<Account["mode"]>("unknown");
  const [accountCurrency, setAccountCurrency] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [downloadBusy, setDownloadBusy] = useState("");

  const selectedAccount = accounts.find((account) => account.id === selectedAccountId) ?? null;

  const loadReport = useCallback(async (accountId: string) => {
    setReport(null);
    setClosedTrades([]);
    setBatches([]);
    if (!accountId) {
      setReportLoading(false);
      return;
    }
    setReportLoading(true);
    try {
      const allRows: TicketRow[] = [];
      const pageSize = 1000;
      let taxAvailabilityColumnExists: boolean | null = null;
      const ticketColumns = "source_record_id,open_time_source,close_time_source,side,volume,symbol,entry_price,stop_loss,take_profit,exit_price,commission,taxes,swap,gross_profit,net_profit,source_comment";
      for (let offset = 0; ; offset += pageSize) {
        if (offset >= 100_000) throw new Error("Report exceeds the supported 100,000-ticket limit.");
        const page: { rows: TicketRow[]; taxAvailabilityColumnExists: boolean } = await loadTicketPageWithTaxAvailabilityFallback<TicketRow>(
          async (includeTaxAvailability) => {
            const { data, error } = await supabase
              .from("trading_journal_tickets")
              .select(includeTaxAvailability ? `${ticketColumns},taxes_available` : ticketColumns)
              .eq("owner_id", ownerId)
              .eq("account_id", accountId)
              .order("close_time_source", { ascending: true })
              .order("source_record_id", { ascending: true })
              .range(offset, offset + pageSize - 1);
            return { data: data as TicketRow[] | null, error };
          },
          taxAvailabilityColumnExists,
        );
        taxAvailabilityColumnExists = page.taxAvailabilityColumnExists;
        allRows.push(...page.rows);
        if (page.rows.length < pageSize) break;
      }

    const { data: batchData, error: batchError } = await supabase
      .from("trading_journal_import_batches")
      .select("id,source_file_name,source_file_path,imported_at,source_ticket_count,imported_ticket_count,currency")
      .eq("owner_id", ownerId)
      .eq("account_id", accountId)
      .order("imported_at", { ascending: false })
      .limit(25);
    if (batchError) throw batchError;
    const trades = allRows.map(toTrade);
    setClosedTrades(trades);
    setVisibleTradeCount(20);
    setReport(buildPerformanceReport(trades));
    setBatches((batchData ?? []) as ImportBatch[]);
    } finally {
      setReportLoading(false);
    }
  }, [ownerId, supabase]);

  const loadAccounts = useCallback(async () => {
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || authData.user?.id !== ownerId) throw new Error("auth");
    const { data, error: accountError } = await supabase
      .from("trading_journal_accounts")
      .select("id,label,mode,currency")
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false });
    if (accountError) throw accountError;
    const nextAccounts = (data ?? []) as Account[];
    setAccounts(nextAccounts);
    setShowAddAccount(nextAccounts.length === 0);
    const nextSelected = nextAccounts.some((account) => account.id === selectedAccountId)
      ? selectedAccountId
      : nextAccounts[0]?.id ?? "";
    setSelectedAccountId(nextSelected);
    await loadReport(nextSelected);
  }, [loadReport, ownerId, selectedAccountId, supabase]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        await loadAccounts();
      } catch (caught) {
        if (active) setError(caught instanceof Error && caught.message === "auth" ? labels.authError : labels.setupError);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [labels.authError, labels.setupError, loadAccounts]);

  async function createAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setStatus("");
    const label = accountLabel.trim();
    const currency = accountCurrency.trim().toUpperCase() || null;
    if (!label || label.length > 100) {
      setError(labels.invalidAccount);
      return;
    }
    if (currency && !/^[A-Z]{3}$/.test(currency)) {
      setError(labels.invalidCurrency);
      return;
    }
    setCreating(true);
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || authData.user?.id !== ownerId) throw new Error("auth");
      const { data, error: insertError } = await supabase
        .from("trading_journal_accounts")
        .insert({ owner_id: ownerId, label, mode: accountMode, currency })
        .select("id,label,mode,currency")
        .single();
      if (insertError || !data) throw insertError ?? new Error("account");
      const account = data as Account;
      setAccounts((current) => [account, ...current]);
      setSelectedAccountId(account.id);
      setAccountLabel("");
      setAccountCurrency("");
      setShowAddAccount(false);
      setActiveTab("daily");
      setSelectedDay(null);
      setCalendarPage(-1);
      setVisibleTradeCount(20);
      setClosedTrades([]);
      setReport(buildPerformanceReport([]));
      setBatches([]);
      setStatus("");
    } catch (caught) {
      setError(caught instanceof Error && caught.message === "auth" ? labels.authError : labels.createError);
    } finally {
      setCreating(false);
    }
  }

  async function saveImport(file: File, preview: Mt4StatementPreview) {
    if (!selectedAccount) throw new Error(labels.selectAccount);
    if (file.size < 1 || file.size > MAX_SOURCE_FILE_BYTES || preview.trades.length > MAX_MT4_TICKETS_PER_IMPORT) {
      throw new Error(lang === "pt" ? "Arquivo ou quantidade de tickets fora do limite permitido." : "File or ticket count exceeds the supported limit.");
    }
    if (selectedAccount.currency && preview.currency && selectedAccount.currency !== preview.currency) {
      throw new Error(labels.currencyMismatch);
    }

    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || authData.user?.id !== ownerId) throw new Error(labels.authError);

    const effectivePreview: Mt4StatementPreview = {
      ...preview,
      currency: preview.currency ?? selectedAccount.currency,
    };
    if (!selectedAccount.currency && preview.currency) {
      const { error: currencyError } = await supabase
        .from("trading_journal_accounts")
        .update({ currency: preview.currency })
        .eq("owner_id", ownerId)
        .eq("id", selectedAccount.id);
      if (currencyError) throw new Error(labels.setupError);
      setAccounts((current) => current.map((account) => account.id === selectedAccount.id ? { ...account, currency: preview.currency } : account));
    }

    const batchId = crypto.randomUUID();
    const path = makeSourceFilePath(ownerId, selectedAccount.id, batchId);
    const digest = await sha256(file);
    const rows = buildMt4TicketRows(effectivePreview, {
      ownerId,
      accountId: selectedAccount.id,
      batchId,
    });
    const { error: uploadError } = await supabase.storage
      .from(MT4_SOURCE_BUCKET)
      .upload(path, file, { contentType: "text/html", upsert: false });
    if (uploadError) throw new Error(lang === "pt" ? "Não consegui salvar o HTML privado. Confira se a migração de Trading foi aplicada." : "Could not save the private HTML. Check that the Trading migration has been applied.");

    const { data: insertedCount, error: saveError } = await supabase.rpc("save_trading_journal_import", {
      p_account_id: selectedAccount.id,
      p_batch_id: batchId,
      p_source_file_path: path,
      p_source_file_name: safeFileName(file.name),
      p_source_file_sha256: digest,
      p_source_file_size_bytes: file.size,
      p_currency: effectivePreview.currency,
      p_tickets: rows,
    });
    if (saveError) {
      const { error: cleanupError } = await supabase.storage.from(MT4_SOURCE_BUCKET).remove([path]);
      const cleanupWarning = cleanupError
        ? (lang === "pt" ? " Um upload privado temporário pode precisar de limpeza." : " A temporary private upload may need cleanup.")
        : "";
      throw new Error((lang === "pt" ? "Não consegui gravar os trades. Nenhum relatório parcial foi mantido." : "Could not save the trades. No partial report was kept.") + cleanupWarning);
    }

    const newCount = Number(insertedCount ?? 0);
    const successMessage = labels.importSaved(newCount, preview.trades.length);
    try {
      await loadReport(selectedAccount.id);
    } catch {
      setError(labels.setupError);
    }
    return successMessage;
  }

  async function downloadSource(batch: ImportBatch) {
    setDownloadBusy(batch.id);
    setError("");
    try {
      const { data, error: signedError } = await supabase.storage
        .from(MT4_SOURCE_BUCKET)
        .createSignedUrl(batch.source_file_path, 60, { download: batch.source_file_name });
      if (signedError || !data?.signedUrl) throw signedError ?? new Error("download");
      const anchor = document.createElement("a");
      anchor.href = data.signedUrl;
      anchor.download = batch.source_file_name;
      anchor.rel = "noreferrer";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setStatus(labels.downloaded);
    } catch {
      setError(labels.downloadError);
    } finally {
      setDownloadBusy("");
    }
  }

  const locale = lang === "pt" ? "pt-BR" : "en-US";
  const dateRange = useMemo(
    () => resolveTradeDateRange(dateRangePreset, new Date(), customStartDate, customEndDate),
    [customEndDate, customStartDate, dateRangePreset],
  );
  const customRangeReady = dateRangePreset !== "custom" || dateRange !== null;
  const periodTrades = useMemo(() => filterTradesByDateRange(closedTrades, dateRange), [closedTrades, dateRange]);
  const periodReport = useMemo(() => buildPerformanceReport(periodTrades), [periodTrades]);
  const calendarMonths = useMemo(() => buildCalendarMonths(periodReport.dailyPerformance), [periodReport]);
  const calendarIndex = calendarMonths.length
    ? Math.max(0, calendarPage < 0 ? calendarMonths.length - 1 : Math.min(calendarPage, calendarMonths.length - 1))
    : -1;
  const analytics = useMemo(() => buildPerformanceAnalytics(periodTrades), [periodTrades]);
  const filteredTrades = useMemo(() => {
    const latestFirst = periodTrades.slice().reverse();
    if (!selectedDay) return latestFirst;
    return latestFirst.filter((trade) => trade.closeTime.trim().split(/\s+/)[0] === selectedDay);
  }, [periodTrades, selectedDay]);
  const visibleTrades = useMemo(() => filteredTrades.slice(0, visibleTradeCount), [filteredTrades, visibleTradeCount]);
  const reportCards = report && customRangeReady ? [
    { label: labels.netResultPeriod, value: money(periodReport.netProfit, selectedAccount?.currency ?? null, lang), tone: periodReport.netProfit >= 0 ? "positive" as const : "negative" as const },
    { label: labels.winRate, value: `${periodReport.winRatePercent.toFixed(1)}%`, tone: "neutral" as const },
    { label: labels.averageWin, value: money(periodReport.averageWin, selectedAccount?.currency ?? null, lang), tone: periodReport.averageWin === null ? "neutral" as const : "positive" as const },
    { label: labels.averageLoss, value: money(periodReport.averageLoss, selectedAccount?.currency ?? null, lang), tone: periodReport.averageLoss === null ? "neutral" as const : "negative" as const },
  ] : [];

  return (
    <section className="mt-6 space-y-5 sm:space-y-6" aria-label={labels.reportTitle}>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">NEXTOOL · TRADING</p>
            <h2 className="mt-2 text-lg font-semibold text-slate-950 sm:text-xl">{labels.accounts}</h2>
          </div>
          <button type="button" aria-expanded={showAddAccount} onClick={() => setShowAddAccount((current) => !current)} className="min-h-10 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition hover:border-sky-400 hover:bg-sky-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2">
            <span aria-hidden="true" className="mr-2 text-sky-700">{showAddAccount ? "−" : "+"}</span>{labels.createAccountSection}
          </button>
        </div>
        <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(240px,1fr)_auto] lg:items-end">
          <label className="block text-sm font-medium text-slate-700">
            {labels.selectAccount}
            <select value={selectedAccountId} onChange={(event) => {
              const nextId = event.target.value;
              setSelectedAccountId(nextId);
              setActiveTab("daily");
              setSelectedDay(null);
              setCalendarPage(-1);
              setVisibleTradeCount(20);
              setError("");
              setStatus("");
              void loadReport(nextId).catch(() => setError(labels.setupError));
            }} disabled={loading || accounts.length === 0} className="mt-1.5 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 shadow-sm outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100 disabled:bg-slate-100">
              <option value="">{labels.selectAccount}</option>
              {accounts.map((account) => <option key={account.id} value={account.id}>{account.label} · {labels[account.mode]} · {account.currency ?? "—"}</option>)}
            </select>
          </label>
          {selectedAccount && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{labels.currentAccount}</span>
              <span className="max-w-48 truncate text-sm font-semibold text-slate-950">{selectedAccount.label}</span>
              <span className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-medium text-sky-900">{labels[selectedAccount.mode]}</span>
              <span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-slate-700">{selectedAccount.currency ?? (lang === "pt" ? "Moeda não definida" : "Currency not set")}</span>
            </div>
          )}
        </div>
        {showAddAccount && (
          <form onSubmit={createAccount} className="mt-4 grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 sm:p-5">
            <label className="text-sm font-medium text-slate-700 sm:col-span-2">
              {labels.accountName}
              <input value={accountLabel} onChange={(event) => setAccountLabel(event.target.value)} maxLength={100} required placeholder={labels.accountNamePlaceholder} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-normal text-slate-900 shadow-sm outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100" />
            </label>
            <label className="text-sm font-medium text-slate-700">
              {labels.mode}
              <select value={accountMode} onChange={(event) => setAccountMode(event.target.value as Account["mode"])} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-normal text-slate-900 shadow-sm outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100">
                <option value="unknown">{labels.unknown}</option>
                <option value="demo">{labels.demo}</option>
                <option value="live">{labels.live}</option>
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700">
              {labels.currency}
              <input value={accountCurrency} onChange={(event) => setAccountCurrency(event.target.value.toUpperCase().slice(0, 3))} maxLength={3} placeholder={labels.currencyPlaceholder} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-normal uppercase text-slate-900 shadow-sm outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100" />
            </label>
            <button type="submit" disabled={creating} className="min-h-11 rounded-xl bg-sky-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:col-span-2">
              {creating ? labels.creatingAccount : labels.createAccount}
            </button>
          </form>
        )}
      </section>

      {loading ? <p className="rounded-2xl border border-sky-200 bg-white p-5 text-slate-600">{labels.loading}</p> : null}
      {error ? <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800">{error}</p> : null}
      {status ? <p role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900">{status}</p> : null}

      {selectedAccount && !loading && (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-700">{selectedAccount.label}</p>
                <h2 className="mt-2 text-xl font-semibold text-slate-950">{labels.reportTitle}</h2>
              </div>
              <div className="flex flex-wrap items-end gap-2 sm:justify-end">
                <label className="block min-w-[190px] text-[11px] font-medium text-slate-500">
                  <span className="mb-1.5 block uppercase tracking-[0.1em]">{labels.dateRangeLabel}</span>
                  <select
                    aria-label={labels.dateRangeLabel}
                    value={dateRangePreset}
                    onChange={(event) => {
                      setDateRangePreset(event.target.value as TradeDateRangePreset);
                      setSelectedDay(null);
                      setVisibleTradeCount(20);
                      setCalendarPage(-1);
                    }}
                    className="min-h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-800 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                  >
                    <option value="allHistory">{labels.allHistory}</option>
                    <option value="today">{labels.today}</option>
                    <option value="thisWeek">{labels.thisWeek}</option>
                    <option value="thisMonth">{labels.thisMonth}</option>
                    <option value="lastMonth">{labels.lastMonth}</option>
                    <option value="last3Months">{labels.last3Months}</option>
                    <option value="last6Months">{labels.last6Months}</option>
                    <option value="thisYear">{labels.thisYear}</option>
                    <option value="custom">{labels.custom}</option>
                  </select>
                </label>
                {dateRangePreset === "custom" ? (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block text-[11px] font-medium text-slate-500">
                      <span className="mb-1.5 block uppercase tracking-[0.1em]">{labels.startDate}</span>
                      <input type="date" value={customStartDate} max={customEndDate || undefined} onChange={(event) => {
                        setCustomStartDate(event.target.value);
                        setSelectedDay(null);
                        setVisibleTradeCount(20);
                      }} className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-2 text-sm text-slate-800 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100" />
                    </label>
                    <label className="block text-[11px] font-medium text-slate-500">
                      <span className="mb-1.5 block uppercase tracking-[0.1em]">{labels.endDate}</span>
                      <input type="date" value={customEndDate} min={customStartDate || undefined} onChange={(event) => {
                        setCustomEndDate(event.target.value);
                        setSelectedDay(null);
                        setVisibleTradeCount(20);
                      }} className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-2 text-sm text-slate-800 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100" />
                    </label>
                  </div>
                ) : null}
              </div>
            </div>
            {dateRangePreset === "custom" && !customRangeReady ? <p role="status" className="mt-3 text-xs font-medium text-slate-500">{labels.customRangeHint}</p> : null}
            {reportLoading ? <p className="mt-5 rounded-xl border border-sky-100 bg-sky-50 p-4 text-sm font-semibold text-slate-600">{labels.loading}</p> : null}
            {periodReport.tradeCount > 0 && !periodReport.taxesAvailable ? <p role="status" className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-medium leading-6 text-amber-900">{labels.taxesWarning}</p> : null}
            {report && customRangeReady ? (
              <>
                <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-[1.25fr_repeat(3,minmax(0,1fr))]">
                  {reportCards.map((card, index) => <StatCard key={card.label} label={card.label} value={card.value} tone={card.tone} featured={index === 0} />)}
                </div>
                {periodReport.tradeCount > 0 ? (
                  <>
                <div className="mt-6 overflow-x-auto border-b border-slate-200">
                  <div role="tablist" aria-label={labels.reportTitle} className="flex min-w-max gap-1">
                    {([
                      ["daily", labels.dailyTab],
                      ["operations", labels.operationsTab],
                      ["overview", labels.overviewTab],
                    ] as const).map(([tab, title]) => (
                      <button key={tab} type="button" role="tab" id={`trading-tab-${tab}`} aria-controls="trading-panel" aria-selected={activeTab === tab} onClick={() => setActiveTab(tab)} className={`min-h-11 border-b-2 px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${activeTab === tab ? "border-sky-600 text-sky-800" : "border-transparent text-slate-500 hover:text-slate-900"}`}>
                        {title}
                      </button>
                    ))}
                  </div>
                </div>
                <div id="trading-panel" role="tabpanel" aria-labelledby={`trading-tab-${activeTab}`} className="mt-5">
                  {activeTab === "overview" ? (
                    <div className="space-y-4">
                    <PerformanceChart points={periodReport.dailyPerformance} currency={selectedAccount.currency} lang={lang} label={labels.performanceChart} />
                    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                        <div className="flex flex-wrap items-end justify-between gap-2">
                          <h3 className="text-lg font-semibold text-slate-950">{labels.bySymbol}</h3>
                          <span className="text-xs font-semibold text-slate-500">{periodReport.bySymbol.length} {lang === "pt" ? "ativos" : "symbols"}</span>
                        </div>
                        <ul className="mt-4 grid gap-4 sm:grid-cols-2">
                          {periodReport.bySymbol.map((symbol) => {
                            const largestResult = Math.max(1, ...periodReport.bySymbol.map((item) => Math.abs(item.netProfit)));
                            const barWidth = Math.max(3, (Math.abs(symbol.netProfit) / largestResult) * 100);
                            return <li key={symbol.symbol}>
                              <div className="flex items-center justify-between gap-3 text-sm">
                                <span className="font-semibold tracking-wide text-slate-900">{symbol.symbol}<span className="ml-2 text-xs font-semibold text-slate-400">{symbol.tradeCount}</span></span>
                                <span className={`rounded-lg px-2 py-1 text-sm font-semibold tabular-nums ${symbol.netProfit >= 0 ? "bg-emerald-100/80 text-emerald-800" : "bg-rose-100/80 text-rose-800"}`}>{money(symbol.netProfit, selectedAccount.currency, lang)}</span>
                              </div>
                              <p className="mt-1 text-[11px] font-medium text-slate-500">{symbol.wins}/{symbol.tradeCount} {labels.winsShort} · {symbol.tradeCount ? ((symbol.wins / symbol.tradeCount) * 100).toFixed(0) : 0}% {labels.winRateShort}</p>
                              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><span className={`block h-full rounded-full ${symbol.netProfit >= 0 ? "bg-emerald-500" : "bg-rose-500"}`} style={{ width: `${barWidth}%` }} /></div>
                            </li>;
                          })}
                        </ul>
                      </section>
                    <div className="mt-4 grid gap-4 xl:grid-cols-2">
                      <HourActivityChart
                        items={analytics.byHour}
                        label={labels.hourActivity}
                        note={labels.sourceHourNote}
                        unparsedCount={analytics.unparsedOpenTimeCount}
                        warning={labels.unparsedHourWarning}
                        tradeLabel={labels.tradeCountShort}
                        volumeLabel={labels.lots}
                        currency={selectedAccount.currency}
                        lang={lang}
                      />
                      <SideComparison
                        items={analytics.bySide}
                        currency={selectedAccount.currency}
                        lang={lang}
                        labels={labels}
                      />
                      <VolumeByDayChart
                        items={analytics.volumeByDay}
                        label={labels.volumeByDay}
                        lotsLabel={labels.lots}
                        daysSummary={labels.daysSummary}
                        locale={locale}
                      />
                      <DailySummaryTable
                        report={periodReport}
                        volumeByDay={analytics.volumeByDay}
                        currency={selectedAccount.currency}
                        lang={lang}
                        labels={labels}
                      />
                    </div>
                  </div>
                  ) : null}
                  {activeTab === "operations" ? (
                    <section aria-label={labels.operationsTab}>
                      {selectedDay ? <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5"><p className="text-sm font-medium text-sky-950">{labels.closeDate}: <span className="font-semibold">{selectedDay}</span></p><button type="button" onClick={() => { setSelectedDay(null); setVisibleTradeCount(20); }} className="min-h-9 rounded-lg px-3 text-xs font-semibold text-sky-800 transition hover:bg-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500">{labels.clearDayFilter}</button></div> : null}
                      <div className="overflow-x-auto rounded-2xl border border-slate-200">
                        <table className="min-w-[860px] w-full border-collapse text-left text-sm">
                          <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500"><tr>
                            <th scope="col" className="px-3 py-3">{labels.closeDate}</th><th scope="col" className="px-3 py-3">{labels.ticketLabel}</th><th scope="col" className="px-3 py-3">{labels.symbolLabel}</th><th scope="col" className="px-3 py-3">{labels.sideLabel}</th><th scope="col" className="px-3 py-3 text-right">{labels.volumeLabel}</th><th scope="col" className="px-3 py-3 text-right">{labels.entryLabel}</th><th scope="col" className="px-3 py-3 text-right">{labels.exitLabel}</th><th scope="col" className="px-3 py-3 text-right">{labels.netResult}</th>
                          </tr></thead>
                          <tbody className="divide-y divide-slate-100">
                            {visibleTrades.map((trade) => <tr key={trade.ticket} className="transition hover:bg-sky-50/50">
                              <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-500">{trade.closeTime}</td><td className="px-3 py-3 font-semibold text-slate-600">{trade.ticket}</td><td className="px-3 py-3 font-semibold text-slate-900">{trade.symbol}</td><td className="px-3 py-3 font-medium text-slate-700">{trade.side === "buy" ? (lang === "pt" ? "Compra" : "Buy") : (lang === "pt" ? "Venda" : "Sell")}</td><td className="px-3 py-3 text-right tabular-nums text-slate-700">{trade.volume.toLocaleString(locale, { maximumFractionDigits: 2 })}</td><td className="px-3 py-3 text-right tabular-nums text-slate-700">{trade.entryPrice.toLocaleString(locale, { maximumFractionDigits: 5 })}</td><td className="px-3 py-3 text-right tabular-nums text-slate-700">{trade.exitPrice.toLocaleString(locale, { maximumFractionDigits: 5 })}</td><td className={`whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums ${trade.netProfit >= 0 ? "text-emerald-700" : "text-rose-700"}`}>{money(trade.netProfit, selectedAccount.currency, lang)}</td>
                            </tr>)}
                          </tbody>
                        </table>
                      </div>
                      {visibleTradeCount < filteredTrades.length ? <button type="button" onClick={() => setVisibleTradeCount((count) => count + 20)} className="mt-4 min-h-10 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 transition hover:border-sky-400 hover:bg-sky-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500">{labels.showMore} · {Math.min(visibleTradeCount, filteredTrades.length)}/{filteredTrades.length}</button> : null}
                    </section>
                  ) : null}
                  {activeTab === "daily" ? (
                    <section aria-label={labels.dailyTab}>
                      {calendarMonths.length ? (
                        <div className="space-y-4">
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                            <div>
                              <h3 className="text-xl font-semibold tracking-tight text-slate-950">{labels.calendarTitle}</h3>
                              <p className="mt-1 text-sm text-slate-500">{labels.calendarHint}</p>
                            </div>
                            <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600">
                              <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-emerald-200" />{labels.positiveDay}</span>
                              <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-rose-200" />{labels.negativeDay}</span>
                              <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-slate-200" />{labels.noTradesDay}</span>
                            </div>
                          </div>
                          {calendarMonths.slice(calendarIndex, calendarIndex + 1).map((month) => {
                            const monthLabel = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(month.year, month.month - 1, 1)));
                            const weekdays = lang === "pt" ? ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"] : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
                            const monthPoints = month.cells.flatMap((cell) => cell.point ? [cell.point] : []);
                            const monthResult = monthPoints.reduce((sum, point) => sum + point.netProfit, 0);
                            const monthTradeDays = monthPoints.filter((point) => point.tradeCount > 0).length;
                            const monthTrades = monthPoints.reduce((sum, point) => sum + point.tradeCount, 0);
                            const monthResultTone = monthResult >= 0 ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800";
                            return <section key={`${month.year}-${month.month}`} className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-5">
                              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                                <div className="flex items-center justify-between gap-3">
                                  <button type="button" aria-label={labels.previousMonth} disabled={calendarIndex <= 0} onClick={() => setCalendarPage(calendarIndex - 1)} className="min-h-10 min-w-10 rounded-xl border border-slate-200 bg-white text-lg font-semibold text-slate-700 transition hover:border-sky-300 hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-40">‹</button>
                                  <h3 className="text-center text-lg font-semibold capitalize tracking-tight text-slate-950">{monthLabel}</h3>
                                  <button type="button" aria-label={labels.nextMonth} disabled={calendarIndex >= calendarMonths.length - 1} onClick={() => setCalendarPage(calendarIndex + 1)} className="min-h-10 min-w-10 rounded-xl border border-slate-200 bg-white text-lg font-semibold text-slate-700 transition hover:border-sky-300 hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-40">›</button>
                                </div>
                                <div className="grid grid-cols-2 gap-2 sm:min-w-[360px]">
                                  <div className={`rounded-xl px-3 py-2 ${monthResultTone}`}>
                                    <p className="text-[10px] font-medium uppercase tracking-wide opacity-75">{labels.monthResult}</p>
                                    <p className="mt-0.5 text-sm font-semibold tabular-nums">{money(monthResult, selectedAccount.currency, lang)}</p>
                                  </div>
                                  <div className="rounded-xl bg-slate-50 px-3 py-2 text-slate-700">
                                    <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">{labels.tradingDays}</p>
                                    <p className="mt-0.5 text-sm font-semibold tabular-nums">{monthTradeDays} · {monthTrades} {labels.trades.toLowerCase()}</p>
                                  </div>
                                </div>
                              </div>
                              <div className="mt-3 grid grid-cols-7 gap-1 sm:gap-2">
                                {weekdays.map((weekday) => <div key={weekday} className="py-1 text-center text-[10px] font-semibold uppercase tracking-wide text-slate-400 sm:text-xs">{weekday}</div>)}
                                {Array.from({ length: month.firstWeekdayOffset }, (_, index) => <div key={`blank-${index}`} aria-hidden="true" />)}
                                {month.cells.map((cell) => {
                                  const point = cell.point;
                                  if (!point) return <div key={cell.dateKey} aria-hidden="true" className="min-h-[76px] rounded-xl border border-slate-100 bg-slate-50/50 p-1.5 text-xs font-medium text-slate-400 sm:min-h-[96px] sm:p-2">{cell.day}</div>;
                                  const resultTone = point.netProfit > 0 ? "text-emerald-800" : point.netProfit < 0 ? "text-rose-800" : "text-slate-700";
                                  const resultBadge = point.netProfit > 0 ? "bg-emerald-100/80" : point.netProfit < 0 ? "bg-rose-100/80" : "bg-slate-100";
                                  const resultBg = point.netProfit > 0 ? "border-emerald-200 bg-emerald-50 hover:bg-emerald-100" : point.netProfit < 0 ? "border-rose-200 bg-rose-50 hover:bg-rose-100" : "border-slate-200 bg-slate-50 hover:bg-slate-100";
                                  const selectedTone = selectedDay === cell.dateKey ? "ring-2 ring-sky-500 ring-offset-1" : "";
                                  return <button key={cell.dateKey} type="button" aria-pressed={selectedDay === cell.dateKey} aria-label={`${cell.dateKey}; ${point.tradeCount} ${labels.trades.toLowerCase()}; ${labels.dailyResult}: ${money(point.netProfit, selectedAccount.currency, lang)}`} title={labels.calendarHint} onClick={() => { setSelectedDay(cell.dateKey); setVisibleTradeCount(20); setActiveTab("operations"); }} className={`min-h-[76px] overflow-hidden rounded-xl border p-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 sm:min-h-[96px] sm:p-2 ${resultBg} ${selectedTone}`}>
                                    <span className="block text-xs font-semibold text-slate-700">{cell.day}</span>
                                    <span className={`mt-1.5 block w-fit max-w-full truncate rounded-md px-1.5 py-0.5 text-[10px] font-semibold sm:text-xs ${resultTone} ${resultBadge}`}>{money(point.netProfit, selectedAccount.currency, lang)}</span>
                                    <span className="mt-1 block text-[9px] font-medium text-slate-500 sm:text-[10px]">{point.tradeCount} {lang === "pt" ? (point.tradeCount === 1 ? "operação" : "operações") : (point.tradeCount === 1 ? "trade" : "trades")}</span>
                                  </button>;
                                })}
                              </div>
                            </section>;
                          })}
                        </div>
                      ) : periodReport.dailyPerformance.length ? <div className="overflow-x-auto rounded-2xl border border-slate-200">
                        <table className="w-full min-w-[560px] border-collapse text-left text-sm">
                          <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500"><tr><th scope="col" className="px-4 py-3">{labels.closeDate}</th><th scope="col" className="px-4 py-3 text-right">{labels.trades}</th><th scope="col" className="px-4 py-3 text-right">{labels.dailyResult}</th><th scope="col" className="px-4 py-3 text-right">{labels.accumulated}</th></tr></thead>
                          <tbody className="divide-y divide-slate-100">{periodReport.dailyPerformance.slice().reverse().map((day) => <tr key={day.day} className="hover:bg-sky-50/50"><td className="px-4 py-3 font-semibold text-slate-700">{day.day}</td><td className="px-4 py-3 text-right tabular-nums text-slate-600">{day.tradeCount}</td><td className={`px-4 py-3 text-right font-semibold tabular-nums ${day.netProfit >= 0 ? "text-emerald-700" : "text-rose-700"}`}>{money(day.netProfit, selectedAccount.currency, lang)}</td><td className={`px-4 py-3 text-right font-semibold tabular-nums ${day.cumulativeNetProfit >= 0 ? "text-emerald-700" : "text-rose-700"}`}>{money(day.cumulativeNetProfit, selectedAccount.currency, lang)}</td></tr>)}</tbody>
                        </table>
                      </div> : <p className="rounded-2xl bg-slate-50 p-6 text-sm text-slate-600">{labels.noDailyData}</p>}
                    </section>
                  ) : null}
                </div>
                  </>
                ) : (
                  <div className="mt-5 flex flex-col items-start gap-4 rounded-2xl border border-dashed border-sky-300 bg-sky-50/60 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <p className="max-w-2xl text-sm leading-6 text-slate-700">{closedTrades.length ? labels.noTradesInPeriod : labels.noTrades}</p>
                    {!closedTrades.length ? <a href="#trading-journal-import" className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-sky-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2">{labels.emptyAction}</a> : null}
                  </div>
                )}
              </>
            ) : report && !reportLoading ? (
              <div className="mt-5 flex flex-col items-start gap-4 rounded-2xl border border-dashed border-sky-300 bg-sky-50/60 p-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="max-w-2xl text-sm leading-6 text-slate-700">{!customRangeReady ? labels.customRangeHint : closedTrades.length ? labels.noTradesInPeriod : labels.noTrades}</p>
                {!closedTrades.length ? <a href="#trading-journal-import" className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-sky-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2">{labels.emptyAction}</a> : null}
              </div>
            ) : null}
          </section>

          {batches.length > 0 && (
            <section className="rounded-2xl border border-sky-200 bg-white p-5 shadow-sm sm:p-7">
              <h2 className="text-lg font-semibold text-slate-950">{labels.recentFiles}</h2>
              <ul className="mt-4 divide-y divide-slate-100">
                {batches.map((batch) => <li key={batch.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0"><p className="break-all font-medium text-slate-900">{batch.source_file_name}</p><p className="mt-1 text-xs text-slate-500">{new Date(batch.imported_at).toLocaleString(locale)} · {batch.imported_ticket_count}/{batch.source_ticket_count} {labels.trades.toLowerCase()}</p></div>
                  <button type="button" disabled={downloadBusy === batch.id} onClick={() => void downloadSource(batch)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60">{downloadBusy === batch.id ? "…" : (lang === "pt" ? "Baixar HTML" : "Download HTML")}</button>
                </li>)}
              </ul>
            </section>
          )}

          <TradingJournalImporter lang={lang} onSave={saveImport} />
        </>
      )}
    </section>
  );
}
