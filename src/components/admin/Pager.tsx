"use client";

import { useEffect, useState } from "react";

/** The paging fields Laravel's paginate() returns next to `data`. */
export interface PageInfo {
  last_page?: number;
  total?: number;
}

/**
 * Page number for a tabbed admin list. Switching tab goes back to page 1.
 * Call useClampPage with the loaded result as well.
 */
export function useTabPage(tab: string): [number, (page: number) => void] {
  const [state, setState] = useState({ tab, page: 1 });
  if (state.tab !== tab) setState({ tab, page: 1 });
  const page = state.tab === tab ? state.page : 1;
  return [page, (next) => setState({ tab, page: next })];
}

/**
 * Clearing the last item on the last page leaves us past the end. Steps back to
 * the real last page; returns true while that happens so no "empty" text flashes.
 */
export function useClampPage(page: number, setPage: (page: number) => void, info?: PageInfo): boolean {
  const lastPage = Math.max(1, info?.last_page ?? page);
  const pastEnd = page > lastPage;
  useEffect(() => {
    if (pastEnd) setPage(lastPage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pastEnd, lastPage]);
  return pastEnd;
}

export function Pager({ page, setPage, info, label, dark = false }: {
  page: number;
  setPage: (page: number) => void;
  info?: PageInfo;
  label: string;
  dark?: boolean;
}) {
  const lastPage = info?.last_page ?? 1;
  const button = `rounded-lg border px-4 py-2 text-sm font-medium transition-colors disabled:opacity-40 ${
    dark ? "border-white/20 text-white hover:bg-white/10" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
  }`;
  const count = info?.total !== undefined ? `${info.total} ${label}` : "";

  return (
    <div className="mt-4 flex items-center justify-between gap-2">
      {lastPage > 1 && (
        <button onClick={() => setPage(page - 1)} disabled={page <= 1} className={button}>Previous</button>
      )}
      <span className={`flex-1 text-center text-sm ${dark ? "text-white/70" : "text-gray-600"}`}>
        {lastPage > 1 ? `Page ${page} of ${lastPage}${count && ` · ${count}`}` : count}
      </span>
      {lastPage > 1 && (
        <button onClick={() => setPage(page + 1)} disabled={page >= lastPage} className={button}>Next</button>
      )}
    </div>
  );
}
