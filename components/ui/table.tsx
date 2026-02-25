import { ReactNode } from "react";
import { Button } from "./button";

interface Column<T> {
  key: keyof T;
  header: string;
  render?: (row: T) => ReactNode;
}

interface DataTableProps<T extends object> {
  data: T[];
  columns: Column<T>[];
  totalLabel?: string;
  emptyMessage?: string;
  page?: number;
  totalPages?: number;
  onPreviousPage?: () => void;
  onNextPage?: () => void;
}

export function DataTable<T extends object>({
  data,
  columns,
  totalLabel = "0 resultados",
  emptyMessage = "Nenhum registro encontrado",
  page = 1,
  totalPages = 1,
  onPreviousPage,
  onNextPage
}: DataTableProps<T>) {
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
            <tr>
              <td colSpan={columns.length}>{emptyMessage}</td>
            </tr>
          ) : (
            data.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {columns.map((column) => (
                  <td key={String(column.key)}>
                    {column.render ? column.render(row) : String(row[column.key])}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
      <div className="ui-table-footer">
        <span>{totalLabel}</span>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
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
            P\u00e1gina {page} de {totalPages}
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onNextPage}
            disabled={page >= totalPages}
          >
            Pr\u00f3xima
          </Button>
        </div>
      </div>
    </div>
  );
}
