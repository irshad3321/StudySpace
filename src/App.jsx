import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, CircleAlert, Wallet, X } from 'lucide-react';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import LoginPage from './components/LoginPage';
import Settings from './components/Settings';
import Notes from './components/Notes';
import StudyPlan from './components/StudyPlan';
import AllTasks from './components/AllTasks';
import AddTaskModal from './components/AddTaskModal';
import Dashboard from './components/life/Dashboard';
import Calendar from './components/life/Calendar';
import Meetings from './components/life/Meetings';
import Goals, { GoalEditor } from './components/life/Goals';
import GoalGate, { GoalPasswordEditor } from './components/life/GoalGate';
import Documents, { DocumentEditor } from './components/life/Documents';
import ScheduleEditor from './components/life/ScheduleEditor';
import Assistant from './components/life/Assistant';
import { Empty, Feedback, PageTitle, SiteUpdateNotice } from './components/life/shared';
import { useAuth } from './context/AuthContext';
import { createTaskAPI, deleteTaskAPI, fetchTasksAPI, syncTasksAPI, updateTaskAPI } from './services/taskService';
import { createNoteAPI, deleteNoteAPI, fetchNotesAPI, syncNotesAPI, updateNoteAPI } from './services/noteService';
import { deleteResource, fetchWorkspace, saveResource, uploadDocument } from './services/workspaceService';
import { fetchGoals, goalsHeaders, revokeGoalAccess } from './services/goalService';
import { agendaEntries, localDate, onDay } from './lib/dates';

const emptyWorkspace = { events: [], meetings: [], goals: [], folders: [], documents: [] };
const taskKey = (task) => task.id || task._id;
const names = { events: 'Event', meetings: 'Meeting', goals: 'Goal', folders: 'Folder', documents: 'Document' };
const workspacePages = ['dashboard', 'calendar', 'tasks', 'meetings', 'goals', 'expenses', 'assistant', 'documents', 'notes', 'settings'];
const taskViews = ['All tasks', 'Today’s plan'];

function useSessionSelection(key, options) {
  const [selection, setSelection] = useState(() => {
    try {
      const saved = sessionStorage.getItem(key);
      if (options.includes(saved)) return saved;
    } catch { /* Storage may be disabled. */ }
    return options[0];
  });
  const select = (next) => {
    setSelection(next);
    try { sessionStorage.setItem(key, next); } catch { /* Keep navigation available without storage. */ }
  };
  return [selection, select];
}

function cachedItems(collection, userId) {
  try {
    const data = JSON.parse(localStorage.getItem('studyspace_' + collection + '_' + userId));
    return Array.isArray(data) ? data : [];
  } catch { return []; }
}

async function loadCollection(collection, userId, signal) {
  const [fetchItems, syncItems] = collection === 'tasks' ? [fetchTasksAPI, syncTasksAPI] : [fetchNotesAPI, syncNotesAPI];
  const data = await fetchItems(signal);
  const migrationKey = 'lifeos_migrated_' + collection + '_' + userId;
  if (localStorage.getItem(migrationKey) || signal.aborted) return data;
  const cached = cachedItems(collection, userId);
  if (!data.length && cached.length) {
    const result = await syncItems(cached, signal);
    localStorage.setItem(migrationKey, '1');
    return result;
  }
  localStorage.setItem(migrationKey, '1');
  return data;
}

function Workspace({ user }) {
  const { logout, updateUserProfile } = useAuth();
  const userId = user.id || user._id;
  const pageKey = 'lifeos_page_' + userId;
  const taskViewKey = 'lifeos_task_view_' + userId;
  const [active, setActive] = useSessionSelection(pageKey, workspacePages);
  const [activeNoteId, setActiveNoteId] = useState(null);
  const [taskView, setTaskView] = useSessionSelection(taskViewKey, taskViews);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [workspace, setWorkspace] = useState(emptyWorkspace);
  const [goalWorkspace, setGoalWorkspace] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);
  const [clock, setClock] = useState(() => new Date());
  const [dark, setDark] = useState(Boolean(user.settings?.darkMode));
  const request = useRef(null);
  const noteQueue = useRef(new Map());
  const busyWrites = useRef(0);
  const revision = useRef(0);
  const themeWriting = useRef(false);
  const taskWrites = useRef(new Set());
  const goalGrant = useRef(null);
  const goalExpiry = useRef(null);
  const newGoalPending = useRef(false);
  const today = localDate(clock);

  const releaseGoalGrant = useCallback(() => {
    const grant = goalGrant.current;
    goalGrant.current = null;
    clearTimeout(goalExpiry.current);
    if (grant) void revokeGoalAccess(grant.token).catch(() => {});
    return Boolean(grant);
  }, []);

  const lockGoals = useCallback(() => {
    if (!releaseGoalGrant()) return;
    setGoalWorkspace(null);
    setDialog((current) => ['goals', 'tasks'].includes(current?.collection) ? null : current);
  }, [releaseGoalGrant]);

  useEffect(() => () => { releaseGoalGrant(); }, [releaseGoalGrant]);

  const unlockGoals = async (grant, signal) => {
    releaseGoalGrant();
    goalGrant.current = grant;
    const timeRemaining = Math.max(0, new Date(grant.expiresAt).getTime() - Date.now());
    goalExpiry.current = setTimeout(lockGoals, timeRemaining);
    try {
      const [goals, privateTasks] = await Promise.all([
        fetchGoals(grant.token, signal), fetchTasksAPI(signal, goalsHeaders(grant.token))
      ]);
      if (goalGrant.current !== grant || signal.aborted) return;
      setGoalWorkspace({ goals, tasks: privateTasks });
      if (newGoalPending.current) {
        newGoalPending.current = false;
        setDialog({ collection: 'goals', item: {} });
      }
    } catch (failure) {
      if (goalGrant.current === grant) lockGoals();
      throw failure;
    }
  };

  const refreshGoalTasks = async (grant) => {
    try {
      const privateTasks = await fetchTasksAPI(undefined, goalsHeaders(grant.token));
      if (goalGrant.current === grant) setGoalWorkspace((current) => current && { ...current, tasks: privateTasks });
    } catch (failure) {
      if (failure.status === 423 && goalGrant.current === grant) lockGoals();
    }
  };

  const refresh = useCallback(async (quiet = false) => {
    request.current?.abort();
    const controller = new AbortController();
    const startedAt = revision.current;
    request.current = controller;
    if (!quiet) {
      setLoading(true);
      setError('');
    }
    try {
      const [nextWorkspace, nextTasks, nextNotes] = await Promise.all([
        fetchWorkspace(controller.signal),
        loadCollection('tasks', userId, controller.signal),
        loadCollection('notes', userId, controller.signal)
      ]);
      if (!controller.signal.aborted && busyWrites.current === 0 && startedAt === revision.current) {
        setWorkspace({ ...nextWorkspace, goals: [] });
        setTasks(nextTasks);
        setNotes(nextNotes);
        setError('');
      }
    } catch (error) {
      if (!controller.signal.aborted) setError(error.message);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    let disposed = false;
    queueMicrotask(() => { if (!disposed) refresh(true); });
    const timer = setInterval(() => setClock(new Date()), 30_000);
    const focus = () => {
      setClock(new Date());
      if (document.visibilityState === 'visible' && busyWrites.current === 0) refresh(true);
    };
    document.addEventListener('visibilitychange', focus);
    return () => {
      disposed = true;
      request.current?.abort();
      document.removeEventListener('visibilitychange', focus);
      clearInterval(timer);
    };
  }, [refresh]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const previousTheme = root.dataset.theme;
    root.dataset.theme = dark ? 'dark' : 'light';
    return () => {
      if (previousTheme) root.dataset.theme = previousTheme;
      else delete root.dataset.theme;
    };
  }, [dark]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const notify = (text) => setToast({ text, error: false });
  const reportError = (text) => setToast({ text, error: true });
  const theme = async () => {
    if (themeWriting.current) return;
    themeWriting.current = true;
    const next = !dark;
    setDark(next);
    try {
      const result = await updateUserProfile({ settings: { darkMode: next } });
      if (!result.success) { setDark(dark); reportError(result.message); }
    } finally { themeWriting.current = false; }
  };

  const signOut = async () => {
    lockGoals();
    try {
      await logout();
    } catch (error) {
      reportError(error.message);
      return;
    }
    try {
      sessionStorage.removeItem(pageKey);
      sessionStorage.removeItem(taskViewKey);
    } catch { /* Storage may be disabled. */ }
  };

  const runWrite = async (operation) => {
    revision.current += 1;
    busyWrites.current += 1;
    try { return await operation(); } finally { busyWrites.current -= 1; }
  };

  const updateTaskState = (saved) => setTasks((current) => {
    const exists = current.some((task) => taskKey(task) === taskKey(saved));
    const next = exists ? current.map((task) => taskKey(task) === taskKey(saved) ? saved : task) : [...current, saved];
    return next.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  });

  const saveTask = async (fields, id) => {
    if (id && taskWrites.current.has(id)) throw new Error('This task is still saving.');
    if (id) taskWrites.current.add(id);
    const grant = goalGrant.current;
    const headers = goalsHeaders(grant?.token);
    try {
      const task = await runWrite(() => id ? updateTaskAPI(id, fields, headers) : createTaskAPI(fields, headers));
      const publicTask = { ...task };
      delete publicTask.goal;
      delete publicTask.milestone;
      updateTaskState(publicTask);
      if (grant && goalGrant.current === grant) void refreshGoalTasks(grant);
      if (task.completed && task.recurrence && task.recurrence !== 'none') refresh(true);
      return task;
    } catch (failure) {
      if (grant && goalGrant.current === grant && failure.status === 423) lockGoals();
      throw failure;
    } finally {
      if (id) taskWrites.current.delete(id);
    }
  };

  const taskAction = async (id, changes) => {
    const task = tasks.find((entry) => taskKey(entry) === id);
    if (!task || taskWrites.current.has(id)) return;
    try { await saveTask(changes(task), id); } catch (error) { reportError(error.message); }
  };

  const setCompleted = (task, completed) => ({
    completed, learnedDate: completed ? today : null,
    subtopics: (task.subtopics || []).map((item) => ({ ...item, completed }))
  });
  const deleteTask = async (id) => {
    if (taskWrites.current.has(id) || !window.confirm('Delete this task?')) return;
    taskWrites.current.add(id);
    try {
      await runWrite(() => deleteTaskAPI(id));
      setTasks((current) => current.filter((task) => taskKey(task) !== id));
      notify('Task deleted');
    } catch (error) { reportError(error.message); } finally { taskWrites.current.delete(id); }
  };

  const updateWorkspace = (collection, item) => setWorkspace((current) => {
    const next = [item, ...current[collection].filter((entry) => entry.id !== item.id)];
    if (collection === 'events' || collection === 'meetings') next.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
    if (collection === 'folders') next.sort((a, b) => a.name.localeCompare(b.name));
    return { ...current, [collection]: next };
  });

  const save = async (collection, fields, id) => {
    const grant = collection === 'goals' ? goalGrant.current : null;
    try {
      const item = await runWrite(() => saveResource(collection, fields, id, goalsHeaders(grant?.token)));
      if (collection === 'goals') {
        if (!grant || goalGrant.current !== grant) return;
        setGoalWorkspace((current) => current && { ...current, goals: [item, ...current.goals.filter((goal) => goal.id !== item.id)] });
        if (id) void refreshGoalTasks(grant);
      } else updateWorkspace(collection, item);
      notify(names[collection] + ' saved');
    } catch (failure) {
      if (grant && goalGrant.current === grant && failure.status === 423) lockGoals();
      throw failure;
    }
  };
  const remove = async (collection, id) => {
    const grant = collection === 'goals' ? goalGrant.current : null;
    try {
      await runWrite(() => deleteResource(collection, id, goalsHeaders(grant?.token)));
      if (collection === 'goals') {
        if (!grant || goalGrant.current !== grant) return;
        setGoalWorkspace((current) => current && { ...current, goals: current.goals.filter((goal) => goal.id !== id) });
        void refreshGoalTasks(grant);
      } else setWorkspace((current) => ({
        ...current, [collection]: current[collection].filter((item) => item.id !== id),
        ...(collection === 'folders' ? { documents: current.documents.map((document) => document.folder === id ? { ...document, folder: null } : document) } : {})
      }));
      notify(names[collection] + ' deleted');
    } catch (failure) {
      if (grant && goalGrant.current === grant && failure.status === 423) lockGoals();
      throw failure;
    }
  };
  const upload = async (file, fields) => {
    const item = await runWrite(() => uploadDocument(file, fields));
    updateWorkspace('documents', item);
    notify('Document uploaded');
  };

  const addNote = async (body) => {
    const note = await runWrite(() => createNoteAPI(body));
    setNotes((current) => [note, ...current]);
    return taskKey(note);
  };

  const updateNote = async (id, fields) => {
    setNotes((current) => current.map((note) => taskKey(note) === id ? { ...note, ...fields } : note));
    const previous = noteQueue.current.get(id) || Promise.resolve();
    const pending = runWrite(() => previous.catch(() => {}).then(() => updateNoteAPI(id, fields)));
    noteQueue.current.set(id, pending);
    try {
      await pending;
    } finally {
      if (noteQueue.current.get(id) === pending) noteQueue.current.delete(id);
    }
  };

  const deleteNote = async (id) => {
    if (!window.confirm('Delete this note?')) return false;
    try {
      await runWrite(async () => {
        await noteQueue.current.get(id)?.catch(() => {});
        await deleteNoteAPI(id);
      });
      setNotes((current) => current.filter((note) => taskKey(note) !== id));
      notify('Note deleted');
      return true;
    } catch (error) { reportError(error.message); return false; }
  };

  const edit = (collection, item = {}) => setDialog({ collection, item });
  const openGoalPasswordSettings = () => setDialog({ collection: 'goal-password' });
  const closeGoalPasswordSettings = () => setDialog((current) => current?.collection === 'goal-password' ? null : current);
  const scheduleOnDate = (date) => setDialog({ collection: 'events', item: { date }, calendarDate: date });
  const close = () => setDialog(null);
  const addTask = (item = {}) => edit('tasks', item);
  const navigate = (next) => {
    if (next !== 'goals') {
      lockGoals();
      newGoalPending.current = false;
    }
    setActive(next);
    setActiveNoteId(null);
    close();
  };
  const openEntry = (entry) => {
    if (entry.kind === 'note') { navigate('notes'); setActiveNoteId(taskKey(entry)); }
    if (entry.kind === 'document') { navigate('documents'); edit('preview', entry); }
    if (entry.kind === 'meeting') edit('meetings', entry);
    if (entry.kind === 'event') edit('events', entry);
    if (entry.kind === 'task') addTask(tasks.find((task) => taskKey(task) === taskKey(entry)) || entry);
  };
  const createFromHeader = async (collection) => {
    if (collection === 'goals') {
      navigate('goals');
      if (goalWorkspace) edit('goals');
      else newGoalPending.current = true;
      return;
    }
    if (collection !== 'notes') { edit(collection); return; }
    try {
      const id = await addNote({ title: 'Untitled Note', content: '' });
      navigate('notes');
      setActiveNoteId(id);
      close();
    } catch (error) { reportError(error.message); }
  };
  const agenda = agendaEntries(workspace, tasks);
  const reminders = agenda.filter((entry) => {
    if (entry.kind === 'task' || entry.reminderMinutes == null) return false;
    const start = new Date(entry.date + 'T' + (entry.startTime || '09:00')).getTime();
    const end = entry.endTime ? new Date((entry.endDate || entry.date) + 'T' + entry.endTime).getTime() : start + 60 * 60_000;
    return clock.getTime() >= start - entry.reminderMinutes * 60_000 && clock.getTime() <= end;
  });

  const taskProps = {
    tasks, today, onOpenAddModal: () => addTask(), onEditTask: addTask, onDeleteTask: deleteTask,
    onToggleTask: (id) => taskAction(id, (task) => setCompleted(task, !task.completed)),
    onMarkLearnedToday: (id) => taskAction(id, (task) => setCompleted(task, true)),
    onMoveTaskToToday: (id) => taskAction(id, () => ({ date: today })),
    onToggleSubtopic: (id, subId) => taskAction(id, (task) => {
      const subtopics = task.subtopics.map((item) => item.id === subId ? { ...item, completed: !item.completed } : item);
      const completed = subtopics.every((item) => item.completed);
      return { subtopics, completed, learnedDate: completed ? today : null };
    }),
    onSelectNav: navigate
  };
  const editorProps = { item: dialog?.item, today, save, remove, close };

  return <div className="app-layout life-layout">
    <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} activeNav={active} onSelectNav={navigate} user={user} logout={signOut} />
    <div className="main-wrapper">
      <Header active={active} onOpenSidebar={() => setSidebarOpen(true)} today={today} dark={dark} onTheme={theme} reminders={reminders} openEntry={openEntry}
        records={{ ...workspace, tasks, notes }} onCreate={createFromHeader} loading={loading} />
      <main className="dashboard-content life-content">
        {active === 'dashboard' && <SiteUpdateNotice>Your workspace now brings together tasks, calendars, goals, and documents.</SiteUpdateNotice>}
        <Feedback loading={loading} error={error} retry={() => refresh()} />
        {!loading && <>
          {active === 'dashboard' && <Dashboard today={today} name={user.name || ''} tasks={tasks} {...workspace} agenda={agenda} reminders={reminders} navigate={navigate} addTask={() => addTask()} openEntry={openEntry} />}
          {active === 'calendar' && <Calendar today={today} agenda={agenda} openEntry={openEntry} onSchedule={scheduleOnDate} />}
          {active === 'meetings' && <Meetings meetings={workspace.meetings} today={today} edit={edit} />}
          {active === 'goals' && (goalWorkspace ? <Goals goals={goalWorkspace.goals} tasks={goalWorkspace.tasks} edit={edit}
            addTask={addTask} openTask={addTask} onLock={lockGoals} onPasswordSettings={openGoalPasswordSettings} /> :
            <GoalGate onUnlock={unlockGoals} onPasswordSettings={openGoalPasswordSettings} />)}
          {active === 'expenses' && <>
            <PageTitle title="Expense Tracker" />
            <div className="life-card"><Empty icon={Wallet} title="Our team is working on that." /></div>
          </>}
          {active === 'documents' && <Documents {...workspace} edit={edit} active={dialog} close={close} reportError={reportError} />}
          {active === 'assistant' && <Assistant today={today} tasks={tasks} agenda={agenda} documents={workspace.documents} addTask={addTask} edit={edit} navigate={navigate} />}
          {active === 'tasks' && <>
            <PageTitle title="Tasks" subtitle="Manage your priorities, deadlines and recurring work." />
            <div className="life-segments life-list-filters">{taskViews.map((mode) => <button key={mode} aria-pressed={taskView === mode} onClick={() => setTaskView(mode)}>{mode}</button>)}</div>
            {taskView === taskViews[0] ? <AllTasks {...taskProps} /> : <StudyPlan {...taskProps} onSelectNav={() => setTaskView(taskViews[0])} />}
          </>}
          {active === 'notes' && <Notes notes={notes} activeNoteId={activeNoteId} setActiveNoteId={setActiveNoteId}
            onAddNote={addNote} onUpdateNote={updateNote} onDeleteNote={deleteNote} />}
          {active === 'settings' && <Settings darkMode={dark} toggleTheme={theme} />}
        </>}
      </main>
    </div>
    {dialog?.collection === 'tasks' && <AddTaskModal taskToEdit={dialog.item} goals={goalWorkspace?.goals || []} goalAccess={Boolean(goalWorkspace)}
      onClose={close} onSave={async (fields, id) => { await saveTask(fields, id); notify('Task saved'); }} />}
    {['events', 'meetings'].includes(dialog?.collection) && <ScheduleEditor
      key={dialog.collection + ':' + (dialog.calendarDate || taskKey(dialog.item) || 'new')}
      {...editorProps} collection={dialog.collection} calendarDate={dialog.calendarDate}
      dayEntries={dialog.calendarDate ? agenda.filter((entry) => onDay(entry, dialog.calendarDate)) : []} onOpenEntry={openEntry} />}
    {dialog?.collection === 'goals' && active === 'goals' && goalWorkspace && <GoalEditor {...editorProps} />}
    {dialog?.collection === 'goal-password' && active === 'goals' && <GoalPasswordEditor close={closeGoalPasswordSettings}
      onSave={async (grant, signal) => {
        await unlockGoals(grant, signal);
        if (!signal.aborted && goalGrant.current === grant) notify('Goals password saved');
      }} />}
    {['folders', 'documents'].includes(dialog?.collection) && <DocumentEditor {...editorProps} collection={dialog.collection} folders={workspace.folders} upload={upload} />}
    {toast && <div className={'life-toast ' + (toast.error ? 'life-error' : '')} role={toast.error ? 'alert' : 'status'}>{toast.error ? <CircleAlert size={18} /> : <Check size={18} />} {toast.text}<button className="life-icon-button" aria-label="Dismiss" onClick={() => setToast(null)}><X size={17} /></button></div>}
  </div>;
}

export default function App() {
  const { user, isLoading } = useAuth();
  const resetLink = new URLSearchParams(window.location.hash.slice(1)).has('reset');
  if (isLoading) return <div className="auth-loading-screen"><Feedback loading /></div>;
  return user && !resetLink ? <Workspace key={user.id || user._id} user={user} /> : <LoginPage />;
}
