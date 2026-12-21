"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { buildPerformanceReport, type PerformanceReport } from "../../lib/trading-journal/performance-report";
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
  creatingAccount: string;
  selectAccount: string;
  loading: string;
  setupError: string;
  authError: string;
  createError: string;
  reportTitle: string;
  netResult: string;
  noTrades: string;
  trades: string;
  winRate: string;
  profitFactor: string;
  maxDrawdown: string;
  grossProfit: string;
  costs: string;
  averageWin: string;
  averageLoss: string;
  bySymbol: string;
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
    creatingAccount: "Criando…",
    selectAccount: "Selecione uma conta",
    loading: "Carregando dados privados…",
    setupError: "Não consegui carregar o diário. A migração Trading precisa estar aplicada no Supabase; o HTML não foi enviado.",
    authError: "Sua sessão expirou. Entre novamente antes de continuar.",
    createError: "Não consegui criar a conta. Confira o nome/moeda e tente novamente.",
    reportTitle: "Relatório de performance",
    netResult: "Resultado líquido",
    noTrades: "Ainda não há tickets salvos nesta conta. Importe um relatório detalhado MT4 abaixo.",
    trades: "Tickets fechados",
    winRate: "Taxa de acerto",
    profitFactor: "Profit factor",
    maxDrawdown: "Drawdown máximo",
    grossProfit: "Resultado bruto",
    costs: "Custos (comissão, taxas e swap)",
    averageWin: "Ganho médio",
    averageLoss: "Perda média",
    bySymbol: "Resultado por ativo",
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
    creatingAccount: "Creating…",
    selectAccount: "Select an account",
    loading: "Loading private data…",
    setupError: "Could not load the journal. The Trading migration must be applied in Supabase; the HTML was not uploaded.",
    authError: "Your session expired. Sign in again before continuing.",
    createError: "Could not create the account. Check the name/currency and try again.",
    reportTitle: "Performance report",
    netResult: "Net result",
    noTrades: "No tickets are saved for this account yet. Import a detailed MT4 statement below.",
    trades: "Closed tickets",
    winRate: "Win rate",
    profitFactor: "Profit factor",
    maxDrawdown: "Maximum drawdown",
    grossProfit: "Gross result",
    costs: "Costs (commission, taxes, and swap)",
    averageWin: "Average win",
    averageLoss: "Average loss",
    bySymbol: "Result by symbol",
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

function StatCard({ label, value, tone = "neutral" }: { label: string; value: string | number; tone?: "neutral" | "positive" | "negative" }) {
  const toneClass = tone === "positive" ? "text-emerald-700" : tone === "negative" ? "text-rose-700" : "text-slate-950";
  return (
    <div className="rounded-3xl border border-sky-200 bg-white p-5 shadow-md shadow-sky-900/5">
      <p className="text-xs font-black uppercase tracking-[0.12em] text-slate-500">{label}</p>
      <p className={`mt-3 text-2xl font-black sm:text-3xl ${toneClass}`}>{value}</p>
    </div>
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
    if (!accountId) {
      setReport(null);
      setBatches([]);
      return;
    }

    const allRows: TicketRow[] = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      if (offset >= 100_000) throw new Error("Report exceeds the supported 100,000-ticket limit.");
      const { data, error: ticketError } = await supabase
        .from("trading_journal_tickets")
        .select("source_record_id,open_time_source,close_time_source,side,volume,symbol,entry_price,stop_loss,take_profit,exit_price,commission,taxes,swap,gross_profit,net_profit,source_comment")
        .eq("owner_id", ownerId)
        .eq("account_id", accountId)
        .order("close_time_source", { ascending: true })
        .order("source_record_id", { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (ticketError) throw ticketError;
      const page = (data ?? []) as TicketRow[];
      allRows.push(...page);
      if (page.length < pageSize) break;
    }

    const { data: batchData, error: batchError } = await supabase
      .from("trading_journal_import_batches")
      .select("id,source_file_name,source_file_path,imported_at,source_ticket_count,imported_ticket_count,currency")
      .eq("owner_id", ownerId)
      .eq("account_id", accountId)
      .order("imported_at", { ascending: false })
      .limit(25);
    if (batchError) throw batchError;
    setReport(buildPerformanceReport(allRows.map(toTrade)));
    setBatches((batchData ?? []) as ImportBatch[]);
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
  const reportCards = report ? [
    { label: labels.netResult, value: money(report.netProfit, selectedAccount?.currency ?? null, lang), tone: report.netProfit >= 0 ? "positive" as const : "negative" as const },
    { label: labels.trades, value: report.tradeCount.toLocaleString(locale), tone: "neutral" as const },
    { label: labels.winRate, value: `${report.winRatePercent.toFixed(1)}% · ${report.winningTrades}/${report.tradeCount}`, tone: "neutral" as const },
    { label: labels.profitFactor, value: report.profitFactor === null ? "—" : report.profitFactor.toFixed(2), tone: "neutral" as const },
    { label: labels.maxDrawdown, value: money(report.maxDrawdown, selectedAccount?.currency ?? null, lang), tone: report.maxDrawdown > 0 ? "negative" as const : "neutral" as const },
  ] : [];

  return (
    <section className="mt-8 space-y-6" aria-label={labels.reportTitle}>
      <section className="rounded-3xl border border-sky-200 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-xl font-black text-slate-950">{labels.accounts}</h2>
        <div className="mt-4 grid gap-5 lg:grid-cols-[1fr_1.2fr]">
          <form onSubmit={createAccount} className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
            <label className="text-sm font-bold text-slate-700 sm:col-span-2">
              {labels.accountName}
              <input value={accountLabel} onChange={(event) => setAccountLabel(event.target.value)} maxLength={100} required placeholder={labels.accountNamePlaceholder} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-normal text-slate-900" />
            </label>
            <label className="text-sm font-bold text-slate-700">
              {labels.mode}
              <select value={accountMode} onChange={(event) => setAccountMode(event.target.value as Account["mode"])} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-normal text-slate-900">
                <option value="unknown">{labels.unknown}</option>
                <option value="demo">{labels.demo}</option>
                <option value="live">{labels.live}</option>
              </select>
            </label>
            <label className="text-sm font-bold text-slate-700">
              {labels.currency}
              <input value={accountCurrency} onChange={(event) => setAccountCurrency(event.target.value.toUpperCase().slice(0, 3))} maxLength={3} placeholder={labels.currencyPlaceholder} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-normal uppercase text-slate-900" />
            </label>
            <button type="submit" disabled={creating} className="min-h-11 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-black text-white hover:bg-emerald-800 disabled:opacity-60 sm:col-span-2">
              {creating ? labels.creatingAccount : labels.createAccount}
            </button>
          </form>
          <div>
            <label className="text-sm font-bold text-slate-700">
              {labels.selectAccount}
              <select value={selectedAccountId} onChange={(event) => {
                const nextId = event.target.value;
                setSelectedAccountId(nextId);
                setError("");
                setStatus("");
                void loadReport(nextId).catch(() => setError(labels.setupError));
              }} disabled={loading || accounts.length === 0} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-slate-900 disabled:bg-slate-100">
                <option value="">{labels.selectAccount}</option>
                {accounts.map((account) => <option key={account.id} value={account.id}>{account.label} · {account.mode} · {account.currency ?? "—"}</option>)}
              </select>
            </label>
            {selectedAccount && <p className="mt-3 text-sm text-slate-600">{selectedAccount.label} · {selectedAccount.mode} · {selectedAccount.currency ?? (lang === "pt" ? "moeda ainda não definida" : "currency not set")}</p>}
          </div>
        </div>
      </section>

      {loading ? <p className="rounded-2xl border border-sky-200 bg-white p-5 text-slate-600">{labels.loading}</p> : null}
      {error ? <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-800">{error}</p> : null}
      {status ? <p role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-bold text-emerald-900">{status}</p> : null}

      {selectedAccount && !loading && (
        <>
          <div className="rounded-3xl border border-sky-200 bg-white p-5 shadow-sm sm:p-7">
            <h2 className="text-2xl font-black text-slate-950">{labels.reportTitle}</h2>
            {report && report.tradeCount > 0 ? (
              <>
                <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                  {reportCards.map((card) => <StatCard key={card.label} label={card.label} value={card.value} tone={card.tone} />)}
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard label={labels.grossProfit} value={money(report.grossProfit, selectedAccount.currency, lang)} tone={report.grossProfit >= 0 ? "positive" : "negative"} />
                  <StatCard label={labels.costs} value={money(report.totalCosts, selectedAccount.currency, lang)} />
                  <StatCard label={labels.averageWin} value={money(report.averageWin, selectedAccount.currency, lang)} tone="positive" />
                  <StatCard label={labels.averageLoss} value={money(report.averageLoss, selectedAccount.currency, lang)} tone="negative" />
                </div>
                <section className="mt-6">
                  <h3 className="font-black text-slate-900">{labels.bySymbol}</h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {report.bySymbol.map((symbol) => <div key={symbol.symbol} className="rounded-2xl border border-slate-200 bg-slate-50 p-4"><div className="flex justify-between gap-3"><span className="font-black">{symbol.symbol}</span><span className="text-sm text-slate-500">{symbol.tradeCount}</span></div><p className={`mt-2 text-xl font-black ${symbol.netProfit >= 0 ? "text-emerald-700" : "text-rose-700"}`}>{money(symbol.netProfit, selectedAccount.currency, lang)}</p></div>)}
                  </div>
                </section>
              </>
            ) : <p className="mt-4 text-slate-600">{labels.noTrades}</p>}
          </div>

          {batches.length > 0 && (
            <section className="rounded-3xl border border-sky-200 bg-white p-5 shadow-sm sm:p-7">
              <h2 className="text-xl font-black text-slate-950">{labels.recentFiles}</h2>
              <ul className="mt-4 divide-y divide-slate-100">
                {batches.map((batch) => <li key={batch.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0"><p className="break-all font-bold text-slate-900">{batch.source_file_name}</p><p className="mt-1 text-xs text-slate-500">{new Date(batch.imported_at).toLocaleString(locale)} · {batch.imported_ticket_count}/{batch.source_ticket_count} {labels.trades.toLowerCase()}</p></div>
                  <button type="button" disabled={downloadBusy === batch.id} onClick={() => void downloadSource(batch)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60">{downloadBusy === batch.id ? "…" : (lang === "pt" ? "Baixar HTML" : "Download HTML")}</button>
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
