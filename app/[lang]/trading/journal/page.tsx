import TradingJournalImporter from "../../../../components/trading/TradingJournalImporter";
import { languages, type LanguageCode } from "../../../../data/languages";

type TradingJournalPageProps = {
  params: Promise<{ lang: LanguageCode }>;
};

export function generateStaticParams() {
  return languages.map((language) => ({ lang: language.code }));
}

export async function generateMetadata({ params }: TradingJournalPageProps) {
  const { lang } = await params;
  return {
    title: lang === "pt" ? "Diário de Trades | NexTool" : "Trade Journal | NexTool",
    description: lang === "pt"
      ? "Importe localmente um relatório detalhado do MT4 e visualize uma prévia do seu histórico de trades."
      : "Import an MT4 detailed statement locally and preview your trade history.",
    robots: { index: false, follow: false },
  };
}

export default async function TradingJournalPage({ params }: TradingJournalPageProps) {
  const { lang } = await params;
  return <TradingJournalImporter lang={lang} />;
}
