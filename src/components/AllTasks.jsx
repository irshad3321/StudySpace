import React, { useRef, useState } from 'react';
import { 
  Calendar, 
  CalendarDays, 
  Check, 
  Plus, 
  Trash2, 
  CheckCircle2, 
  CircleDashed,
  BookOpen,
  Pencil,
  AlertCircle,
  Clock,
  Sparkles
} from 'lucide-react';
import { formatDate, onDate, shiftDate } from '../lib/dates';
import useTaskPagination from '../lib/useTaskPagination';
import { Select } from './life/shared';
import TaskPagination from './life/TaskPagination';

export default function AllTasks({ 
  tasks,
  today: todayStr,
  onEditTask, 
  onDeleteTask, 
  onOpenAddModal,
  onToggleTask,
  onToggleSubtopic,
  onMarkLearnedToday,
  onMoveTaskToToday
}) {
  const [dateFilter, updateDateFilter] = useState('all');
  const [priority, setPriority] = useState('');
  const [category, setCategory] = useState('');
  const listRef = useRef(null);
  const categories = [...new Set(tasks.map((task) => task.category || 'General'))].sort();

  const getCategoryClass = (category) => {
    switch (category?.toLowerCase()) {
      case 'data structures':
        return 'category-dsa';
      case 'algorithms':
        return 'category-algorithms';
      case 'practice':
        return 'category-practice';
      default:
        return 'category-general';
    }
  };

  // Helper to format date string safely
  const formatDateLabel = (dateStr) => {
    if (!dateStr) return { title: 'Unscheduled', relative: 'No Date', diffDays: 0, pillClass: 'pill-today' };
    
    // Parse date components safely to prevent timezone shift
    const [year, month, day] = dateStr.split('-').map(Number);
    const dateObj = new Date(year, month - 1, day);
    
    const options = { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' };
    const formatted = dateObj.toLocaleDateString('en-US', options);

    // Calculate relative day
    const today = onDate(todayStr);
    const target = onDate(dateStr);
    
    const diffTime = target - today;
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

    let relative = '';
    let pillClass = '';
    if (diffDays === 0) {
      relative = 'Today';
      pillClass = 'pill-today';
    } else if (diffDays === 1) {
      relative = 'Tomorrow';
      pillClass = 'pill-tomorrow';
    } else if (diffDays === -1) {
      relative = 'Yesterday';
      pillClass = 'pill-past';
    } else if (diffDays > 1) {
      relative = `In ${diffDays} days`;
      pillClass = 'pill-upcoming';
    } else {
      relative = `${Math.abs(diffDays)} days ago`;
      pillClass = 'pill-past';
    }

    return { title: formatted, relative, pillClass, diffDays };
  };

  // Count totals for filter chips
  const overdue = (task) => !task.completed && ((task.date || todayStr) < todayStr || (task.deadline && task.deadline < todayStr));
  const missedTotalCount = tasks.filter(overdue).length;

  const completedTotalCount = tasks.filter((t) => t.completed).length;

  // Filter tasks based on selected date filter
  const tomorrow = shiftDate(todayStr, 1);
  const filteredTasks = tasks.filter((task) => {
    const taskDate = task.date || todayStr;
    if (priority && priority !== (task.priority || 'normal')) return false;
    if (category && category !== (task.category || 'General')) return false;
    if (dateFilter === 'today') return taskDate === todayStr || task.deadline === todayStr;
    if (dateFilter === 'tomorrow') return taskDate === tomorrow || task.deadline === tomorrow;
    if (dateFilter === 'upcoming') return taskDate >= todayStr;
    if (dateFilter === 'missed') return overdue(task);
    if (dateFilter === 'completed') return task.completed;
    return true; // 'all'
  });

  // Group tasks by date string
  const groupedTasks = filteredTasks.reduce((groups, task) => {
    const dateKey = task.date || todayStr;
    if (!groups[dateKey]) {
      groups[dateKey] = [];
    }
    groups[dateKey].push(task);
    return groups;
  }, {});

  const orderedTasks = Object.keys(groupedTasks).sort().flatMap((day) => groupedTasks[day]);
  const pagination = useTaskPagination(orderedTasks);
  const visibleGroups = {};
  for (const task of pagination.items) {
    const day = task.date || todayStr;
    (visibleGroups[day] ??= []).push(task);
  }
  const setDateFilter = (value) => {
    updateDateFilter(value);
    pagination.reset();
  };

  return (
    <div className="all-tasks-wrapper">
      {/* Header with Title and Filters */}
      <div className="all-tasks-header-card">
        <div className="all-tasks-title-group">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="all-tasks-icon-box">
              <CalendarDays size={20} />
            </div>
            <div>
              <h2 className="section-heading">Task schedule</h2>
            </div>
          </div>
        </div>

        <div className="plan-actions-group">
          {/* Date Filter Chips */}
          <div className="filter-chips" role="group" aria-label="Task date and status filters">
            <button
              className={`chip-btn ${dateFilter === 'all' ? 'active' : ''}`}
              aria-pressed={dateFilter === 'all'}
              onClick={() => setDateFilter('all')}
            >
              All ({tasks.length})
            </button>
            <button
              className={`chip-btn ${dateFilter === 'today' ? 'active' : ''}`}
              aria-pressed={dateFilter === 'today'}
              onClick={() => setDateFilter('today')}
            >
              Today
            </button>
            <button
              className={`chip-btn ${dateFilter === 'tomorrow' ? 'active' : ''}`}
              aria-pressed={dateFilter === 'tomorrow'}
              onClick={() => setDateFilter('tomorrow')}
            >
              Tomorrow
            </button>
            <button
              className={`chip-btn ${dateFilter === 'upcoming' ? 'active' : ''}`}
              aria-pressed={dateFilter === 'upcoming'}
              onClick={() => setDateFilter('upcoming')}
            >
              Upcoming
            </button>
            <button
              className={`chip-btn chip-missed ${dateFilter === 'missed' ? 'active' : ''}`}
              aria-pressed={dateFilter === 'missed'}
              onClick={() => setDateFilter('missed')}
            >
              Overdue {missedTotalCount > 0 ? `(${missedTotalCount})` : ''}
            </button>
            <button
              className={`chip-btn ${dateFilter === 'completed' ? 'active' : ''}`}
              aria-pressed={dateFilter === 'completed'}
              onClick={() => setDateFilter('completed')}
            >
              Completed ({completedTotalCount})
            </button>
          </div>

          <Select aria-label="Filter by priority" value={priority} onChange={(event) => { setPriority(event.target.value); pagination.reset(); }}>
            <option value="">All priorities</option><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option>
          </Select>
          <Select aria-label="Filter by category" value={category} onChange={(event) => { setCategory(event.target.value); pagination.reset(); }}>
            <option value="">All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}
          </Select>
          <button
            className="btn-primary" 
            onClick={onOpenAddModal}
            aria-label="Add new task"
          >
            <Plus size={16} />
            <span>Add Task</span>
          </button>
        </div>
      </div>

      {/* Date Cards Section */}
      <div className="date-groups-list life-paged-task-list" ref={listRef}>
        {filteredTasks.length === 0 ? (
          <div className="empty-tasks-card">
            <div className="empty-icon">
              <BookOpen size={22} />
            </div>
            <p style={{ fontWeight: 600, color: 'var(--text-main)' }}>No tasks found for this date filter.</p>
            <p className="summary-subtitle">Try selecting another filter or scheduling a task.</p>
          </div>
        ) : (
          Object.entries(visibleGroups).map(([dateKey, dateTasks]) => {
            const allDateTasks = groupedTasks[dateKey];
            const dateMeta = formatDateLabel(dateKey);
            const completedCount = allDateTasks.filter(t => t.completed).length;
            const missedInDate = allDateTasks.filter(t => !t.completed && dateMeta.diffDays < 0).length;
            const allDateDone = completedCount === allDateTasks.length;

            return (
              <div key={dateKey} className="date-group-card">
                {/* Date Card Header */}
                <div className="date-card-header">
                  <div className="date-card-title-left">
                    <Calendar size={18} className="date-card-icon" />
                    <span className="date-card-title">{dateMeta.title}</span>
                    <span className={`date-relative-pill ${dateMeta.pillClass}`}>
                      {dateMeta.relative}
                    </span>
                  </div>

                  <div className="date-card-meta-right">
                    <span className="date-completion-ratio">
                      {completedCount} of {allDateTasks.length} completed
                    </span>
                    {allDateDone && (
                      <span className="date-all-done-badge">
                        <Check size={12} strokeWidth={3} /> All Covered
                      </span>
                    )}
                    {missedInDate > 0 && (
                      <span className="date-missed-badge">
                        <AlertCircle size={12} /> {missedInDate} not completed
                      </span>
                    )}
                  </div>
                </div>

                {/* Task Items inside this Date Card */}
                <div className="date-card-tasks">
                  {dateTasks.map((task) => {
                    const isDone = task.completed;
                    const isMissed = dateMeta.diffDays < 0 && !isDone;
                    const isLearnedToday = isDone && task.learnedDate === todayStr && dateMeta.diffDays < 0;
                    const hasSubtopics = Array.isArray(task.subtopics) && task.subtopics.length > 0;
                    const completedSubs = hasSubtopics ? task.subtopics.filter(s => s.completed).length : 0;

                    return (
                      <div 
                        key={task.id || task._id} 
                        className={`task-item all-tasks-item ${isDone ? 'completed' : ''} ${isMissed ? 'missed' : ''}`}
                      >
                        <div className="task-left">
                          {/* Interactive Checkbox */}
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={isDone}
                            aria-label={`Mark "${task.title}" as ${isDone ? 'incomplete' : 'complete'}`}
                            className={`all-tasks-status-btn ${isDone ? 'covered' : isMissed ? 'missed' : 'planned'}`}
                            onClick={() => {
                              if (isMissed && onMarkLearnedToday) {
                                onMarkLearnedToday(task.id || task._id);
                              } else if (onToggleTask) {
                                onToggleTask(task.id || task._id);
                              }
                            }}
                            title={isDone ? 'Mark as incomplete' : isMissed ? 'Mark as completed today' : 'Mark as complete'}
                          >
                            {isDone ? (
                              <Check size={13} strokeWidth={3} />
                            ) : isMissed ? (
                              <AlertCircle size={13} strokeWidth={2.5} />
                            ) : (
                              <CircleDashed size={13} />
                            )}
                          </button>

                          <div className="task-details">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <span className={`task-title ${isMissed ? 'missed-title' : ''}`}>
                                {task.title}
                              </span>
                              <div className="life-task-meta">
                                {task.priority && task.priority !== 'normal' && <span className={task.priority}>{task.priority}</span>}
                                {task.deadline && <span className={task.deadline < todayStr && !isDone ? 'late' : ''}>Due {formatDate(task.deadline)}</span>}
                                {task.recurrence && task.recurrence !== 'none' && <span>{task.recurrence}</span>}
                              </div>
                              {isLearnedToday && (
                                <span className="badge-learned-today">
                                  <Sparkles size={11} /> Completed Today
                                </span>
                              )}
                              {hasSubtopics && (
                                <span className={`task-subtopics-badge ${isMissed ? 'missed-badge' : ''}`}>
                                  {completedSubs}/{task.subtopics.length} completed
                                </span>
                              )}
                            </div>

                            {/* Subtopics with interactive check circles */}
                            {hasSubtopics && (
                              <div className="task-subtopics-list all-tasks-subtopics">
                                {task.subtopics.map((sub) => {
                                  const isSubDone = sub.completed;
                                  return (
                                    <div 
                                      key={sub.id} 
                                      className={`subtopic-item ${isSubDone ? 'completed' : isMissed ? 'missed' : ''}`}
                                    >
                                      <button
                                        type="button"
                                        role="checkbox"
                                        aria-checked={isSubDone}
                                        className="subtopic-circle-btn"
                                        onClick={() => onToggleSubtopic && onToggleSubtopic(task.id || task._id, sub.id)}
                                        aria-label={`Mark "${sub.text}" as ${isSubDone ? 'incomplete' : 'complete'}`}
                                        title={isSubDone ? 'Mark as incomplete' : 'Mark as complete'}
                                      >
                                        {isSubDone ? (
                                          <span className="subtopic-circle-checked">
                                            <Check size={9} strokeWidth={3.5} />
                                          </span>
                                        ) : (
                                          <span className="subtopic-circle-empty" />
                                        )}
                                      </button>
                                      <span className={`subtopic-text ${isSubDone ? 'covered-text' : isMissed ? 'missed-text' : ''}`}>
                                        {sub.text}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {/* Backwards compatibility for single-detail tasks */}
                            {task.details && !hasSubtopics && (
                              <span className={`task-subtext ${isMissed ? 'missed-text' : ''}`}>{task.details}</span>
                            )}
                          </div>
                        </div>

                        <div className="task-right">
                          {task.category && (
                            <span className={`category-badge ${getCategoryClass(task.category)}`}>
                              {task.category}
                            </span>
                          )}

                          {/* Quick Action for Missed Tasks: Completed Today */}
                          {isMissed && (
                            <button
                              type="button"
                              className="btn-mark-learned-today"
                              onClick={() => onMarkLearnedToday && onMarkLearnedToday(task.id || task._id)}
                              title="Mark this task as completed today"
                            >
                              <Sparkles size={12} />
                              <span>Completed Today</span>
                            </button>
                          )}

                          {/* Status Tag */}
                          <div className={`status-indicator ${isLearnedToday ? 'done-caughtup' : isDone ? 'done' : isMissed ? 'missed' : 'pending'}`}>
                            {isLearnedToday ? (
                              <>
                                <Sparkles size={13} />
                                <span>Completed Today</span>
                              </>
                            ) : isDone ? (
                              <>
                                <CheckCircle2 size={13} />
                                <span>Covered</span>
                              </>
                            ) : isMissed ? (
                              <>
                                <AlertCircle size={13} />
                                <span>Not Covered</span>
                              </>
                            ) : (
                              <>
                                <Clock size={13} />
                                <span>Planned</span>
                              </>
                            )}
                          </div>

                          {/* Action Buttons: Move to Today, Edit & Delete */}
                          <div className="task-actions-group">
                            {dateMeta.diffDays !== 0 && (
                              <button
                                className="task-action-btn move-btn"
                                onClick={() => onMoveTaskToToday && onMoveTaskToToday(task.id || task._id)}
                                title="Move task to today's schedule"
                                aria-label={`Move task ${task.title} to today`}
                              >
                                <CalendarDays size={14} />
                              </button>
                            )}
                            <button
                              className="task-action-btn edit-btn"
                              onClick={() => onEditTask && onEditTask(task)}
                              title="Edit task / correct details"
                              aria-label={`Edit task ${task.title}`}
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              className="task-action-btn delete-btn"
                              onClick={() => onDeleteTask(task.id || task._id)}
                              title="Delete task"
                              aria-label={`Delete task ${task.title}`}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>
      <TaskPagination pagination={pagination} label="All tasks pagination" listRef={listRef} />
    </div>
  );
}
