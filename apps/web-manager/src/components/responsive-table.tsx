"use client";

import EmptyState from "@/components/empty-state";
import React, { useEffect, useState, useMemo } from "react";
import TableSkeleton from "./table-skeleton";
import { useIsMobile } from "../hooks/use-is-mobile";

export interface Column<T> {
  header: string;
  className?: string;
  render: (item: T) => React.ReactNode;
}

export interface ResponsiveTableProps<T> {
  columns: Column<T>[];
  data: T[];
  renderMobileCard: (item: T) => React.ReactNode;
  keyExtractor: (item: T) => string;
  onRowClick?: (item: T) => void;
  emptyState?: React.ReactNode;
  rowClassName?: string | ((item: T) => string);
  paginate?: boolean;
  defaultPageSize?: number;
  mode?: "auto" | "table" | "cards";
  /** When true, wrap the table in its own card chrome. Keep false when nested in a panel. */
  framed?: boolean;
}

export default function ResponsiveTable<T>({
  columns,
  data,
  renderMobileCard,
  keyExtractor,
  onRowClick,
  emptyState = <EmptyState />,
  rowClassName = "",
  paginate = true,
  defaultPageSize = 10,
  mode = "auto",
  framed = false,
}: ResponsiveTableProps<T>): React.ReactElement {
  const { isMobile, isMounted } = useIsMobile();
  const [requestedPage, setCurrentPage] = useState(1);

  const isMobileView = mode === "cards" || (mode === "auto" && isMobile);

  const totalPages = useMemo(() => {
    if (!paginate) return 1;
    return Math.max(1, Math.ceil(data.length / defaultPageSize));
  }, [data.length, paginate, defaultPageSize]);

  // Retain the current page across refreshes unless it no longer exists.
  const currentPage = Math.min(requestedPage, totalPages);
  useEffect(() => {
    if (requestedPage > totalPages) setCurrentPage(totalPages);
  }, [requestedPage, totalPages]);

  const paginatedData = useMemo(() => {
    if (!paginate) return data;
    const startIndex = (currentPage - 1) * defaultPageSize;
    return data.slice(startIndex, startIndex + defaultPageSize);
  }, [data, paginate, currentPage, defaultPageSize]);

  if (!isMounted) {
    return <TableSkeleton layout="rows" />;
  }

  if (data.length === 0) {
    return (
      <div className={`${framed ? "hh-table-frame overflow-hidden" : "overflow-hidden bg-white dark:bg-[#0d1526]"}`}>
        {emptyState}
      </div>
    );
  }

  const handlePrevPage = () => {
    setCurrentPage((prev) => Math.max(1, prev - 1));
  };

  const handleNextPage = () => {
    setCurrentPage((prev) => Math.min(totalPages, prev + 1));
  };

  const paginationControls = paginate && totalPages > 1 ? (
    <div className="flex items-center justify-between border-t border-slate-200 bg-white px-4 py-3 sm:px-6 dark:border-slate-800 dark:bg-[#0d1526]">
      <div className="flex flex-1 justify-between sm:hidden">
        <button
          title="Page précédente" onClick={handlePrevPage}
          disabled={currentPage === 1}
          className="hh-btn hh-btn-outline min-w-[44px]"
        >
          Précédent
        </button>
        <button
          title="Page suivante" onClick={handleNextPage}
          disabled={currentPage === totalPages}
          className="hh-btn hh-btn-outline ml-3 min-w-[44px]"
        >
          Suivant
        </button>
      </div>
      <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-slate-700 dark:text-slate-300">
            Affichage de{" "}
            <span className="font-medium">
              {(currentPage - 1) * defaultPageSize + 1}
            </span>{" "}
            à{" "}
            <span className="font-medium">
              {Math.min(currentPage * defaultPageSize, data.length)}
            </span>{" "}
            sur <span className="font-medium">{data.length}</span> résultats
          </p>
        </div>
        <div>
          <nav
            className="isolate inline-flex -space-x-px rounded-lg shadow-xs tabular-nums"
            aria-label="Pagination"
          >
            <button
              title="Page précédente" onClick={handlePrevPage}
              disabled={currentPage === 1}
              className="relative inline-flex items-center rounded-l-lg px-3 py-2 text-slate-600 ring-1 ring-inset ring-slate-300 hover:bg-slate-50 focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:cursor-not-allowed min-h-[42px] transition-colors dark:text-slate-500 dark:ring-slate-700 dark:hover:bg-slate-800"
            >
              <span className="sr-only">Précédent</span>
              <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path fillRule="evenodd" d="M12.79 5.23a.75.75 0 01-.02 1.06L8.832 10l3.938 3.71a.75.75 0 11-1.04 1.08l-4.5-4.25a.75.75 0 010-1.08l4.5-4.25a.75.75 0 011.06.02z" clipRule="evenodd" />
              </svg>
            </button>
            <span className="relative inline-flex items-center px-4 py-2 text-sm font-semibold text-slate-900 ring-1 ring-inset ring-slate-300 focus:outline-offset-0 dark:text-white dark:ring-slate-700">
              Page {currentPage} sur {totalPages}
            </span>
            <button
              title="Page suivante" onClick={handleNextPage}
              disabled={currentPage === totalPages}
              className="relative inline-flex items-center rounded-r-lg px-3 py-2 text-slate-600 ring-1 ring-inset ring-slate-300 hover:bg-slate-50 focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:cursor-not-allowed min-h-[42px] transition-colors dark:text-slate-500 dark:ring-slate-700 dark:hover:bg-slate-800"
            >
              <span className="sr-only">Suivant</span>
              <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path fillRule="evenodd" d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z" clipRule="evenodd" />
              </svg>
            </button>
          </nav>
        </div>
      </div>
    </div>
  ) : null;

  if (isMobileView) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4">
          {paginatedData.map((item) => (
            <div
              key={keyExtractor(item)}
              onClick={() => onRowClick && onRowClick(item)}
              className={`hh-card transition duration-150 active:scale-[0.99] active:bg-slate-50 dark:border-slate-800 dark:bg-[#0d1526] dark:active:bg-slate-800 ${
                onRowClick ? "cursor-pointer" : ""
              } ${typeof rowClassName === "function" ? rowClassName(item) : rowClassName}`}
            >
              {renderMobileCard(item)}
            </div>
          ))}
        </div>
        {paginationControls}
      </div>
    );
  }

  return (
    <div className={`${framed ? "hh-table-frame" : "bg-white dark:bg-[#0d1526]"} overflow-hidden`}>
      <div className="overflow-x-auto">
        <table className="hh-table">
          <thead>
            <tr>
              {columns.map((col, idx) => (
                <th key={idx} scope="col" className={col.className}>
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {paginatedData.map((item) => (
              <tr
                key={keyExtractor(item)}
                onClick={() => onRowClick && onRowClick(item)}
                className={`hover:bg-slate-50/80 transition-colors dark:hover:bg-slate-800/40 ${
                  onRowClick ? "cursor-pointer" : ""
                } ${typeof rowClassName === "function" ? rowClassName(item) : rowClassName}`}
              >
                {columns.map((col, idx) => (
                  <td key={idx} className={col.className?.includes("text-right") ? "text-right tabular-nums" : undefined}>
                    {col.render(item)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {paginationControls}
    </div>
  );
}
