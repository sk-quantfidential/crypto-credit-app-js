'use client';

/** "Loans on this asset" below the chart (TSE app_asset_prices_screen_spec.md S3); needs `risk.portfolio.read`. */

import React, { useEffect, useState } from 'react';
import type { CatalogueAsset } from '@/application/dtos/marketPrices';
import type { LoanSecurednessRow, SecurednessQuery } from '@/application/dtos/screens';
import { BffError, type IBffClient } from '@/application/ports/IBffClient';

export interface AssetLoansProps {
  readonly client: Pick<IBffClient, 'getPortfolioSecuredness'>;
  readonly asset: CatalogueAsset;
  /** The policy whose live price the page shows. */
  readonly shownPolicy: string;
  /** Loans that hold it, as the Market Prices read counts them; null when not known. */
  readonly loanCount: number | null;
  /** The loan figures rest on a stale price; null when not known. */
  readonly stale: boolean | null;
  readonly pollMs: number;
  readonly timeoutMs: number;
}

/** The most the BFF gives on one page. */
const PAGE = 200;

type Read = { readonly kind: 'loading' | 'unavailable' | 'forbidden' } | { readonly kind: 'ready'; readonly loans: readonly LoanSecurednessRow[]; readonly total: number };

export function AssetLoans({ client, asset, shownPolicy, loanCount, stale, pollMs, timeoutMs }: AssetLoansProps) {
  const [read, setRead] = useState<Read>({ kind: 'loading' });
  const [reload, setReload] = useState(0);
  // The BFF lists loans by accepted collateral only.
  const listed = asset.collateralStatus === 'ACCEPTED';
  useEffect(() => {
    if (!listed) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    let next: ReturnType<typeof setTimeout> | null = null;
    let replaced = false;
    const query = {
      assets: [asset.symbol],
      sortBy: 'maintenance_margin_distance_pct',
      sortDirection: 'ASC',
      pageSize: PAGE,
    } as SecurednessQuery;
    client
      .getPortfolioSecuredness(query, controller.signal)
      .then(
        (result) => {
          if (!replaced) setRead({ kind: 'ready', loans: result.loans, total: result.pagination.totalCount });
        },
        (error: unknown) => {
          if (!replaced) setRead({ kind: error instanceof BffError && error.forbidden ? 'forbidden' : 'unavailable' });
        },
      )
      .finally(() => {
        clearTimeout(timeout);
        if (!replaced) next = setTimeout(() => setReload((n) => n + 1), pollMs);
      });
    return () => {
      replaced = true;
      clearTimeout(timeout);
      if (next !== null) clearTimeout(next);
      controller.abort();
    };
  }, [client, asset.symbol, listed, pollMs, timeoutMs, reload]);

  if (read.kind === 'forbidden') return null;
  const none = <p>No open loan holds {asset.symbol} as collateral.</p>;
  let content: React.ReactNode;
  if (!listed) {
    content = loanCount === null ? (
      <p>It is not known whether an open loan holds {asset.symbol}: loan figures are unavailable.</p>
    ) : loanCount > 0 ? (
      <p>
        {loanCount === 1 ? '1 open loan holds' : `${loanCount} open loans hold`} {asset.symbol}, which is not accepted collateral, so it
        cannot be listed here.
      </p>
    ) : (
      none
    );
  } else if (read.kind === 'loading') content = <p className="text-text-secondary">Loading loans{'\u2026'}</p>;
  else if (read.kind === 'unavailable') {
    content = (
      <p role="alert">
        Loans are unavailable.{' '}
        <button type="button" className="underline" onClick={() => setReload((n) => n + 1)}>
          Retry
        </button>
      </p>
    );
  } else if (read.kind === 'ready' && read.loans.length === 0) content = none;
  else if (read.kind === 'ready') {
    content = (
      <>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-text-secondary border-b border-border">
                {['Loan', 'Borrower', 'Price policy', 'Fall to margin call'].map((h, i) => (
                  <th key={h} className={`py-2 pr-4 font-normal ${i === 3 ? 'text-right' : 'text-left'}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {read.loans.map((loan) => (
                <tr key={loan.loanId} className="border-b border-border/50" data-testid="asset-loan">
                  <td className="py-2 pr-4">{loan.loanId}</td>
                  <td className="pr-4">{loan.borrower}</td>
                  <td className="pr-4">
                    {loan.pricePolicy}
                    {loan.pricePolicy === shownPolicy ? null : <span className="ml-2 text-xs text-warning">not the live price above</span>}
                  </td>
                  <td className="pr-4 text-right">
                    {loan.maintenanceMarginDistancePct <= 0 ? (
                      <span className="px-2 py-0.5 rounded font-bold whitespace-nowrap text-white" style={{ background: '#c0392b' }}>
                        Past Maintenance
                      </span>
                    ) : (
                      `${loan.maintenanceMarginDistancePct.toFixed(1)}%`
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {read.total > read.loans.length ? (
          <p className="mt-2 text-text-secondary">
            The {read.loans.length} loans nearest to a margin call, of {read.total}.
          </p>
        ) : null}
      </>
    );
  }
  return (
    <section aria-label="Loans on this asset" className="bg-background-secondary border border-border rounded p-4">
      <div className="flex flex-wrap items-baseline gap-x-4 mb-3">
        <h2 className="text-sm uppercase tracking-wide text-text-secondary">Loans on this asset</h2>
        {listed && read.kind === 'ready' ? <span className="text-text-secondary">{read.total}</span> : null}
        {stale && read.kind === 'ready' && read.loans.length > 0 ? (
          <span className="text-warning text-xs">
            <span className="px-1.5 py-0.5 mr-1 rounded border border-warning">Stale</span>
            these figures rest on an old price
          </span>
        ) : null}
      </div>
      {content}
    </section>
  );
}
