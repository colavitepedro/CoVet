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
  getRowId?: (row: T, index: number) => string;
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
  getRowId,
  page = 1,
  totalPages = 1,
  onPreviousPage,
  onNextPage
}: DataTableProps<T>) {
  const hasPagination = totalPages > 1 || Boolean(onPreviousPage) || Boolean(onNextPage);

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
