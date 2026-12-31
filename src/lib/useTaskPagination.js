import { useState } from 'react';

const defaultTasksPerPage = 10;
const maxPages = 3;

export default function useTaskPagination(tasks) {
  const [requestedPage, setPage] = useState(1);
  const total = tasks.length;
  const tasksPerPage = Math.max(defaultTasksPerPage, Math.ceil(total / maxPages));
  const pages = Math.max(1, Math.ceil(total / tasksPerPage));
  const page = Math.min(requestedPage, pages);
  if (page !== requestedPage) setPage(page);

  const offset = (page - 1) * tasksPerPage;
  const end = Math.min(offset + tasksPerPage, total);
  return {
    items: tasks.slice(offset, end),
    page,
    pages,
    total,
    start: offset + 1,
    end,
    reset: () => setPage(1),
    goTo: setPage
  };
}
