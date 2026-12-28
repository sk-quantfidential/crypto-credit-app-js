import { Suspense } from 'react';
import { AssetChartPage } from '@/presentation/components/screens/ScreenPages';

export default async function Page({ params }: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await params;
  return (
    <Suspense>
      <AssetChartPage key={symbol} symbol={symbol} />
    </Suspense>
  );
}
