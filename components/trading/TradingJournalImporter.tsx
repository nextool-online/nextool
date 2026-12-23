"use client";

import { useMemo, useState } from "react";

import { parseMt4Statement, type Mt4ClosedTrade, type Mt4StatementPreview } from "../../lib/trading-journal/mt4-statement";

const MAX_FILE_BYTES = 10 * 1024 * 1024;

type Language = "pt" | "en";

const copy = {
  pt: {
    eyebrow: "NEXTOOL · TRADING",
    title: "Diário de trades",
    intro: "Comece trazendo seu histórico MT4. Nesta primeira etapa, o arquivo é lido no seu navegador e não é enviado nem salvo.",
    savedIntro: "Revise a prévia e escolha quando salvar. O HTML original ficará em armazenamento privado; os tickets normalizados serão usados no relatório.",
    privacy: "Importação local · nenhuma senha da corretora · sem envio do arquivo",
    savedPrivacy: "HTML privado · acesso restrito à sua conta · nenhuma senha da corretora",
    choose: "Selecionar relatório detalhado MT4",
    supported: "Arquivo .htm ou .html · até 10 MB",
    save: "Salvar HTML e gravar trades",
    saving: "Salvando arquivo e trades…",
    localOnly: "O relatório é processado somente nesta página. Ao atualizar ou sair, a prévia é descartada.",
    savedNote: "Nada é salvo até você clicar no botão. O arquivo fica privado e o relatório usa os tickets normalizados.",
    loading: "Lendo arquivo…",
    invalidType: "Selecione um arquivo HTML (.htm ou .html).",
    tooLarge: "O arquivo excede o limite de 10 MB.",
    count: "Tickets fechados",
    net: "Resultado líquido do relatório",
    wins: "Tickets positivos",
    symbols: "Ativos encontrados",
    byAsset: "Resultado por ativo",
    tradeList: "Tickets importados",
    note: "Cada ticket aparece separado. Ordens parciais ou saídas em vários alvos ainda não são agrupadas em uma operação única.",
    timezone: "Horários conforme exportados pelo MT4; o fuso do servidor ainda não foi identificado.",
    ticket: "Ticket",
    opened: "Abertura",
    closed: "Fechamento",
    side: "Lado",
    asset: "Ativo",
    size: "Volume",
    entry: "Entrada",
    exit: "Saída",
    costs: "Custos",
    result: "Líquido",
    clear: "Limpar prévia",
    failed: "Não consegui reconhecer um histórico detalhado MT4 nesse arquivo.",
    embeddedTitle: "Adicionar histórico MT4",
    embeddedIntro: "Revise seu relatório antes de salvar os tickets e atualizar a análise da conta.",
  },
  en: {
    eyebrow: "NEXTOOL · TRADING",
    title: "Trade journal",
    intro: "Start by importing your MT4 history. The file is read in your browser and is not uploaded or saved unless you explicitly save it.",
    savedIntro: "Review the preview, then choose when to save. The original HTML stays in private storage; normalized tickets power the report.",
    privacy: "Local import · no broker password · file not uploaded",
    savedPrivacy: "Private HTML · restricted to your account · no broker password",
    choose: "Select detailed MT4 statement",
    supported: ".htm or .html file · up to 10 MB",
    save: "Save HTML and import trades",
    saving: "Saving file and trades…",
    localOnly: "The statement is processed only on this page. Refreshing or leaving discards the preview.",
    savedNote: "Nothing is saved until you click the button. The file stays private and the report uses normalized tickets.",
    loading: "Reading file…",
    invalidType: "Choose an HTML file (.htm or .html).",
    tooLarge: "The file is larger than the 10 MB limit.",
    count: "Closed tickets",
    net: "Statement net result",
    wins: "Positive tickets",
    symbols: "Assets found",
    byAsset: "Result by asset",
    tradeList: "Imported tickets",
    note: "Each ticket is listed separately. Partial orders or multi-target exits are not yet grouped into one trade.",
    timezone: "Times are shown as exported by MT4; the server timezone has not been identified yet.",
    ticket: "Ticket",
    opened: "Opened",
    closed: "Closed",
    side: "Side",
    asset: "Asset",
    size: "Size",
    entry: "Entry",
    exit: "Exit",
    costs: "Costs",
    result: "Net",
    clear: "Clear preview",
    failed: "Could not recognize a detailed MT4 history in this file.",
    embeddedTitle: "Add MT4 history",
    embeddedIntro: "Review your statement before saving tickets and updating this account's analysis.",
  },
};

function money(value: number, currency: string | null, lang: Language) {
  if (!currency) return value.toLocaleString(lang === "pt" ? "pt-BR" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  try {
    return new Intl.NumberFormat(lang === "pt" ? "pt-BR" : "en-US", { style: "currency", currency }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

function totalCosts(trade: Mt4ClosedTrade) {
  return trade.commission + trade.taxes + trade.swap;
}

export default function TradingJournalImporter({
  lang,
  onSave,
}: {
  lang: Language;
  onSave?: (file: File, preview: Mt4StatementPreview) => Promise<string | void>;
}) {
  const labels = copy[lang];
  const embedded = Boolean(onSave);
  const [preview, setPreview] = useState<Mt4StatementPreview | null>(null);
  const [fileName, setFileName] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  const assetResults = useMemo(() => {
    if (!preview) return [];
    const groups = new Map<string, { count: number; net: number }>();
    for (const trade of preview.trades) {
      const current = groups.get(trade.symbol) || { count: 0, net: 0 };
      groups.set(trade.symbol, { count: current.count + 1, net: current.net + trade.netProfit });
    }
    return Array.from(groups, ([symbol, values]) => ({ symbol, ...values })).sort((a, b) => b.net - a.net);
  }, [preview]);

  async function importFile(file?: File) {
    setError("");
    setSaveMessage("");
    if (!file) return;
    if (!/\.html?$/i.test(file.name)) {
      setError(labels.invalidType);
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError(labels.tooLarge);
      setSelectedFile(null);
      return;
    }

    setBusy(true);
    try {
      const contents = await file.text();
      const parsed = parseMt4Statement(contents);
      setPreview(parsed);
      setFileName(file.name);
      setSelectedFile(file);
    } catch (caught) {
      setPreview(null);
      setFileName("");
      setSelectedFile(null);
      setError(caught instanceof Error ? caught.message : labels.failed);
    } finally {
      setBusy(false);
    }
  }

  async function savePreview() {
    if (!onSave || !selectedFile || !preview) return;
    setError("");
    setSaveMessage("");
    setSaving(true);
    try {
      const message = await onSave(selectedFile, preview);
      setSaveMessage(message || (lang === "pt" ? "HTML e tickets salvos." : "HTML and tickets saved."));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.failed);
    } finally {
      setSaving(false);
    }
  }

  const net = preview?.trades.reduce((sum, trade) => sum + trade.netProfit, 0) ?? 0;
  const positive = preview?.trades.filter((trade) => trade.netProfit > 0).length ?? 0;

  return (
    <div
      id={embedded ? "trading-journal-import" : undefined}
      className={embedded ? "space-y-5 text-slate-900" : "min-h-screen bg-gradient-to-br from-sky-50 via-white to-emerald-50 px-4 py-10 text-slate-900 sm:px-6 lg:px-8"}
    >
      <div className={embedded ? "space-y-5" : "mx-auto max-w-7xl"}>
        {embedded ? (
          <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-sky-200 bg-gradient-to-r from-white to-sky-50 p-5 shadow-sm sm:items-center sm:p-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">{labels.eyebrow}</p>
              <h2 className="mt-2 text-lg font-semibold tracking-tight text-slate-950 sm:text-xl">{labels.embeddedTitle}</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{labels.embeddedIntro}</p>
            </div>
            <span className="rounded-full border border-sky-200 bg-white px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">MT4 · HTML</span>
          </header>
        ) : (
          <header className="mb-8">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-emerald-700">{labels.eyebrow}</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{labels.title}</h1>
            <p className="mt-3 max-w-3xl text-base leading-7 text-slate-600">{labels.intro}</p>
          </header>
        )}

        <section className={embedded ? "rounded-2xl border border-sky-200 bg-white p-5 shadow-sm sm:p-6" : "rounded-2xl border border-sky-200 bg-white p-5 shadow-sm sm:p-7"} aria-label={labels.choose}>
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-lg font-semibold">{labels.choose}</h2>
              <p className="mt-1 text-sm text-slate-600">{labels.supported}</p>
              <p className="mt-2 text-xs font-semibold text-slate-500">{onSave ? labels.savedNote : labels.localOnly}</p>
            </div>
            <label className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-2xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-700/15 transition hover:bg-emerald-800">
              <span>{busy ? labels.loading : labels.choose}</span>
              <input
                aria-label={labels.choose}
                className="sr-only"
                type="file"
                accept=".htm,.html,text/html"
                disabled={busy || saving}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  void importFile(file);
                }}
              />
            </label>
          </div>
          <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">{onSave ? labels.savedPrivacy : labels.privacy}</div>
          {error && <p className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800" role="alert">{error}</p>}
        </section>

        {preview && (
          <div className="mt-8 space-y-6">
            <p className="text-xs font-semibold text-slate-500">{fileName} · {labels.timezone}</p>
            {onSave && (
              <section className="rounded-2xl border border-emerald-200 bg-white p-4">
                <button type="button" disabled={saving || busy} onClick={() => void savePreview()} className="min-h-12 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60">
                  {saving ? labels.saving : labels.save}
                </button>
                {saveMessage && <p role="status" className="mt-3 text-sm font-medium text-emerald-800">{saveMessage}</p>}
              </section>
            )}
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label={labels.count}>
              <StatCard label={labels.count} value={preview.trades.length.toLocaleString(lang === "pt" ? "pt-BR" : "en-US")} />
              <StatCard label={labels.net} value={money(net, preview.currency, lang)} tone={net >= 0 ? "positive" : "negative"} />
              <StatCard label={labels.wins} value={`${positive} / ${preview.trades.length}`} />
              <StatCard label={labels.symbols} value={assetResults.length} />
            </section>

            <section className="rounded-2xl border border-sky-200 bg-white p-5 shadow-sm sm:p-7">
              <h2 className="text-lg font-semibold">{labels.byAsset}</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {assetResults.map((item) => (
                  <div key={item.symbol} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-semibold uppercase tracking-wide">{item.symbol}</span>
                      <span className="text-xs font-medium text-slate-500">{item.count}</span>
                    </div>
                    <p className="mt-3"><span className={`inline-flex max-w-full break-words rounded-lg px-2.5 py-1.5 text-base font-semibold tabular-nums ${item.net >= 0 ? "bg-emerald-100/80 text-emerald-800" : "bg-rose-100/80 text-rose-800"}`}>{money(item.net, preview.currency, lang)}</span></p>
                  </div>
                ))}
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 p-5 sm:p-7">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <h2 className="text-lg font-semibold">{labels.tradeList}</h2>
                  <button type="button" disabled={saving} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60" onClick={() => { setPreview(null); setFileName(""); setSelectedFile(null); setError(""); setSaveMessage(""); }}>
                    {labels.clear}
                  </button>
                </div>
                <p className="mt-2 text-sm leading-6 text-slate-600">{labels.note}</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1050px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>{[labels.ticket, labels.opened, labels.closed, labels.side, labels.asset, labels.size, labels.entry, labels.exit, labels.costs, labels.result].map((label) => <th key={label} className="px-4 py-3">{label}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {preview.trades.map((trade) => (
                      <tr key={trade.ticket} className="hover:bg-sky-50/60">
                        <td className="px-4 py-3 font-mono text-xs font-medium">{trade.ticket}</td>
                        <td className="whitespace-nowrap px-4 py-3">{trade.openTime}</td>
                        <td className="whitespace-nowrap px-4 py-3">{trade.closeTime}</td>
                        <td className={`px-4 py-3 font-semibold uppercase ${trade.side === "buy" ? "text-emerald-700" : "text-rose-700"}`}>{trade.side}</td>
                        <td className="px-4 py-3 font-medium uppercase">{trade.symbol}</td>
                        <td className="px-4 py-3">{trade.volume}</td>
                        <td className="px-4 py-3 font-mono">{trade.entryPrice}</td>
                        <td className="px-4 py-3 font-mono">{trade.exitPrice}</td>
                        <td className="px-4 py-3">{money(totalCosts(trade), preview.currency, lang)}</td>
                        <td className={`px-4 py-3 font-semibold ${trade.netProfit >= 0 ? "text-emerald-700" : "text-rose-700"}`}>{money(trade.netProfit, preview.currency, lang)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ label, value, tone = "neutral" }: { label: string; value: string | number; tone?: "neutral" | "positive" | "negative" }) {
  const valueTone = tone === "positive" ? "bg-emerald-100/80 text-emerald-800" : tone === "negative" ? "bg-rose-100/80 text-rose-800" : "bg-slate-100 text-slate-800";
  return (
    <div className="min-w-0 rounded-2xl border border-sky-100 bg-white p-3.5 shadow-sm">
      <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">{label}</p>
      <p className="mt-2.5"><span className={`inline-flex max-w-full break-words rounded-lg px-2.5 py-1.5 text-base font-semibold leading-tight tabular-nums sm:text-lg ${valueTone}`}>{value}</span></p>
    </div>
  );
}
