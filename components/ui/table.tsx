"use client";

import { ReactNode, useMemo } from "react";
import { Button } from "./button";
import { useViewportMatch } from "@/lib/use-viewport-match";

interface Column<T> {
  key: keyof T;
  header: string;
  render?: (row: T) => ReactNode;
}

interface MobileFieldDefinition<T> {
  label: string;
  render: (row: T) => ReactNode;
  hideIfEmpty?: boolean;
}

interface MobileLayout<T> {
  title: (row: T) => ReactNode;
  subtitle?: (row: T) => ReactNode;
  badges?: (row: T) => ReactNode;
  fields?: MobileFieldDefinition<T>[];
  actions?: (row: T) => ReactNode;
}

interface DataTableProps<T extends object> {
  data: T[];
  columns: Column<T>[];
  totalLabel?: string;
  emptyMessage?: string;
  getRowId?: (row: T, index: number) => string;
  page?: number;
  totalPages?: number;
  onPreviousPage?: () => void;
  onNextPage?: () => void;
  mobileLayout?: MobileLayout<T>;
  mobileBreakpoint?: number;
}

function normalizeHeader(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase();
}

function isEmptyMobileValue(value: ReactNode) {
  if (value === null || value === undefined || value === false) {
    return true;
  }

  if (typeof value === "string") {
    const normalized = value.trim();
    return normalized.length === 0 || normalized === "-";
  }

  return false;
}

export function DataTable<T extends object>({
  data,
  columns,
  totalLabel = "0 resultados",
  emptyMessage = "Nenhum registro encontrado",
  getRowId,
  page = 1,
  totalPages = 1,
  onPreviousPage,
  onNextPage,
  mobileLayout,
  mobileBreakpoint = 760
}: DataTableProps<T>) {
  const isMobile = useViewportMatch(mobileBreakpoint);
  const hasPagination = totalPages > 1 || Boolean(onPreviousPage) || Boolean(onNextPage);

  const resolvedMobileLayout = useMemo<MobileLayout<T>>(() => {
    if (mobileLayout) {
      return mobileLayout;
    }

    const actionColumnIndex = columns.findIndex(
      (column) => normalizeHeader(column.header) === "acoes"
    );
    const titleColumn = columns[0] ?? null;
    const subtitleColumn = columns[1] ?? null;

    const fieldColumns = columns
      .filter((_, index) => index !== 0 && index !== 1 && index !== actionColumnIndex)
      .slice(0, 4);

    return {
      title: (row) =>
        titleColumn
          ? titleColumn.render
            ? titleColumn.render(row)
            : String(row[titleColumn.key] ?? "-")
          : "-",
      subtitle: subtitleColumn
        ? (row) =>
            subtitleColumn.render
              ? subtitleColumn.render(row)
              : String(row[subtitleColumn.key] ?? "-")
        : undefined,
      fields: fieldColumns.map((column) => ({
        label: column.header,
        render: (row: T) =>
          column.render ? column.render(row) : String(row[column.key] ?? "-"),
        hideIfEmpty: true
      })),
      actions:
        actionColumnIndex >= 0
          ? (row) => {
              const actionColumn = columns[actionColumnIndex];
              return actionColumn?.render ? actionColumn.render(row) : null;
            }
          : undefined
    };
  }, [columns, mobileLayout]);

  if (isMobile) {
    return (
      <div className="ui-table-mobile-wrap">
        {data.length === 0 ? (
          <div className="ui-table-mobile-empty">{emptyMessage}</div>
        ) : (
          <div className="ui-table-mobile-list">
            {data.map((row, rowIndex) => {
              const subtitle = resolvedMobileLayout.subtitle?.(row);
              const badges = resolvedMobileLayout.badges?.(row);
              const actions = resolvedMobileLayout.actions?.(row);

              return (
                <article
                  key={getRowId ? getRowId(row, rowIndex) : rowIndex}
                  className="ui-table-mobile-card"
                >
                  <div className="ui-table-mobile-card-head">
                    <div className="ui-table-mobile-card-title-wrap">
                      <div className="ui-table-mobile-card-title">
                        {resolvedMobileLayout.title(row)}
                      </div>
                      {subtitle && !isEmptyMobileValue(subtitle) ? (
                        <div className="ui-table-mobile-card-subtitle">{subtitle}</div>
                      ) : null}
                    </div>
                    {badges && !isEmptyMobileValue(badges) ? (
                      <div className="ui-table-mobile-card-badges">{badges}</div>
                    ) : null}
                  </div>

                  {resolvedMobileLayout.fields && resolvedMobileLayout.fields.length > 0 ? (
                    <div className="ui-table-mobile-fields">
                      {resolvedMobileLayout.fields.map((field) => {
                        const value = field.render(row);

                        if (field.hideIfEmpty && isEmptyMobileValue(value)) {
                          return null;
                        }

                        return (
                          <div key={field.label} className="ui-table-mobile-field">
                            <span className="ui-table-mobile-field-label">{field.label}</span>
                            <div className="ui-table-mobile-field-value">{value}</div>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}

                  {actions && !isEmptyMobileValue(actions) ? (
                    <div className="ui-table-mobile-actions">{actions}</div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}

        <div className="ui-table-footer">
          <span>{totalLabel}</span>
          {hasPagination ? (
            <div className="ui-table-pagination">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onPreviousPage}
                disabled={page <= 1}
              >
                Anterior
              </Button>
              <span>
                Página {page} de {totalPages}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onNextPage}
                disabled={page >= totalPages}
              >
                Próxima
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="ui-table-wrap">
      <table className="ui-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={String(column.key)}>{column.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.length === 0 ? (
            <tr className="ui-table-empty-row">
              <td className="ui-table-empty-cell" colSpan={columns.length}>
                {emptyMessage}
              </td>
            </tr>
          ) : (
            data.map((row, rowIndex) => (
              <tr key={getRowId ? getRowId(row, rowIndex) : rowIndex}>
                {columns.map((column) => (
                  <td key={String(column.key)}>
                    {column.render ? column.render(row) : String(row[column.key] ?? "-")}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
      <div className="ui-table-footer">
        <span>{totalLabel}</span>
        {hasPagination ? (
          <div className="ui-table-pagination">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onPreviousPage}
              disabled={page <= 1}
            >
              Anterior
            </Button>
            <span>
              Página {page} de {totalPages}
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onNextPage}
              disabled={page >= totalPages}
            >
              Próxima
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
