import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function TaskPagination({ pagination, label }) {
  const { page, pages, total, start, end, goTo } = pagination;
  if (total === 0) return null;

  return <nav className="life-task-pagination" aria-label={label}>
    <span className="life-task-page-range">Showing {start === end ? start : `${start}–${end}`} of {total} {total === 1 ? 'task' : 'tasks'}</span>
    <div className="life-task-page-controls">
      <button type="button" className="btn-secondary" disabled={page === 1} onClick={() => goTo(page - 1)}>
        <ChevronLeft size={16} aria-hidden="true" /> Previous
      </button>
      <span className="life-task-page-number" aria-live="polite">Page {page} of {pages}</span>
      <button type="button" className="btn-secondary" disabled={page === pages} onClick={() => goTo(page + 1)}>
        Next <ChevronRight size={16} aria-hidden="true" />
      </button>
    </div>
  </nav>;
}
