'use client';

/**
 * The user's saved Market Prices list (screen spec S5 "Change Asset List or Columns"): a change shows at once and is undone
 * with a message if it cannot be saved. Kept on the server only, never in the browser (SC-AP-03).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PanelList, SavedPanelList } from '@/application/dtos/marketPrices';
import { BffError } from '@/application/ports/IBffClient';
import type { IMarketPricesClient } from '@/application/ports/IMarketPricesClient';

/** CONFLICT: the list was changed elsewhere (SC-AP-10). UNREADABLE: it could not be read, so nothing can be changed. */
export type ListProblem = { readonly kind: 'CONFLICT' | 'UNREADABLE' } | { readonly kind: 'NOT_SAVED'; readonly message: string };

export interface PanelListState {
  /** The list as last read or saved, with any change still on its way; null until it has been read. */
  readonly list: PanelList | null;
  /** True while the panel must show `list` instead of the order and columns of the last read. */
  readonly ahead: boolean;
  readonly problem: ListProblem | null;
  /** Reads the list, for the first change. */
  load(): Promise<void>;
  change(apply: (list: PanelList) => PanelList): Promise<void>;
  /** Tell it the revision a read of the prices was made with. */
  seen(revision: number): void;
  dismiss(): void;
}

export function usePanelList(
  client: IMarketPricesClient,
  csrfToken: string,
  /** The list to start from when the user has saved none: what the panel shows. */
  shown: () => PanelList,
  /** The saved list has changed, so the prices must be read again. */
  onSaved: () => void,
): PanelListState {
  const [list, setListState] = useState<PanelList | null>(null);
  const [ahead, setAhead] = useState(false);
  const [problem, setProblem] = useState<ListProblem | null>(null);
  const saved = useRef<{ revision: number; value: PanelList } | null>(null);
  /** The same as `list`, for changes made before the next render. */
  const local = useRef<PanelList | null>(null);
  const wanted = useRef<PanelList | null>(null);
  const saving = useRef(false);
  const latest = useRef({ csrfToken, shown, onSaved });
  useEffect(() => {
    latest.current = { csrfToken, shown, onSaved };
  });

  const setList = useCallback((value: PanelList | null) => {
    local.current = value;
    setListState(value);
  }, []);

  const accept = useCallback((read: SavedPanelList) => {
    saved.current = { revision: read.revision, value: read.value ?? latest.current.shown() };
    return saved.current.value;
  }, []);

  const read = useCallback(async (): Promise<boolean> => {
    try {
      setList(accept(await client.getPanelList()));
      return true;
    } catch {
      saved.current = null;
      setList(null);
      return false;
    }
  }, [accept, client, setList]);

  const load = useCallback(async () => {
    setProblem(null);
    if (!(await read())) setProblem({ kind: 'UNREADABLE' });
  }, [read]);

  /** One save at a time, each from the revision before it. Changes made meanwhile go together in the next one. */
  const save = useCallback(async () => {
    if (saving.current) return;
    saving.current = true;
    try {
      while (wanted.current !== null && saved.current !== null) {
        const value = wanted.current;
        wanted.current = null;
        accept(await client.savePanelList(latest.current.csrfToken, saved.current.revision, value));
      }
      latest.current.onSaved();
    } catch (error) {
      wanted.current = null;
      setAhead(false);
      if (error instanceof BffError && error.error === 'CONFLICT') {
        setProblem({ kind: 'CONFLICT' });
      } else {
        setProblem({ kind: 'NOT_SAVED', message: error instanceof Error ? error.message : 'Request failed' });
      }
      // The answer may have been lost after the save was made, so the list is read again rather than assumed.
      if (!(await read())) setProblem({ kind: 'UNREADABLE' });
      latest.current.onSaved();
    } finally {
      saving.current = false;
    }
  }, [accept, client, read]);

  const change = useCallback(
    async (apply: (list: PanelList) => PanelList) => {
      if (saved.current === null && !(await read())) {
        setProblem({ kind: 'UNREADABLE' });
        return;
      }
      if (local.current === null) return;
      const current = local.current;
      const next = apply(current);
      if (next === current) return;
      setProblem(null);
      wanted.current = next;
      setList(next);
      setAhead(true);
      await save();
    },
    [read, save, setList],
  );

  const seen = useCallback((revision: number) => {
    if (!saving.current && saved.current !== null && revision >= saved.current.revision) setAhead(false);
  }, []);

  return { list, ahead, problem, load, change, seen, dismiss: useCallback(() => setProblem(null), []) };
}
