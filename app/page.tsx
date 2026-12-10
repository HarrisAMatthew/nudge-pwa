'use client';

import { useState, useEffect } from 'react';

type Subtask = {
  id: string;
  text: string;
  done: boolean;
};

type Task = {
  id: string;
  title: string;
  description: string | null;
  priority: 'low' | 'medium' | 'high';
  recurrence: 'none' | 'daily' | 'weekly';
  subtasks: Subtask[];
  due_at: string;
  status: string;
  snoozed_until: string | null;
};

type UserSettings = {
  quiet_hours_enabled: boolean;
  quiet_start_hour: number;
  quiet_end_hour: number;
};

type HourStat = {
  hour: number;
  positives: number;
  snoozes: number;
  total: number;
  rate: number | null;
};

type StatsData = {
  totalEvents: number;
  totalCompleted: number;
  hours: HourStat[];
};

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

function formatHour(hour: number) {
  if (hour === 0) return '12 AM';
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return '12 PM';
  return `${hour - 12} PM`;
}

function toLocalDatetimeInput(isoString: string) {
  const d = new Date(isoString);
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 16);
}

const priorityStyles: Record<string, string> = {
  high: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
  medium: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  low: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
};

const priorityLabels: Record<string, string> = {
  high: 'High Priority',
  medium: 'Medium',
  low: 'Low Priority',
};

export default function Home() {
  const [tab, setTab] = useState<'tasks' | 'stats' | 'settings'>('tasks');
  const [subscribed, setSubscribed] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Add Task Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [recurrence, setRecurrence] = useState<'none' | 'daily' | 'weekly'>('none');
  const [dueAt, setDueAt] = useState('');
  const [adding, setAdding] = useState(false);

  // Edit Task State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editPriority, setEditPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [editRecurrence, setEditRecurrence] = useState<'none' | 'daily' | 'weekly'>('none');
  const [editDueAt, setEditDueAt] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Subtasks & Completed Archive State
  const [breakingDownId, setBreakingDownId] = useState<string | null>(null);
  const [showCompleted, setShowCompleted] = useState(false);

  // Settings State
  const [settings, setSettings] = useState<UserSettings>({
    quiet_hours_enabled: false,
    quiet_start_hour: 23,
    quiet_end_hour: 8,
  });
  const [settingsSaved, setSettingsSaved] = useState(false);

  // Stats State
  const [stats, setStats] = useState<StatsData | null>(null);

  async function saveSubscriptionToDB(sub: PushSubscription) {
    await fetch('/api/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sub.toJSON()),
    });
  }

  async function loadTasks() {
    try {
      const res = await fetch('/api/tasks');
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || `Failed to load tasks (${res.status})`);
        return;
      }
      setError(null);
      setTasks(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error loading tasks');
    }
  }

  async function loadSettings() {
    try {
      const res = await fetch('/api/settings');
      if (res.ok) setSettings(await res.json());
    } catch {
      // Ignore initial load error
    }
  }

  async function loadStats() {
    try {
      const res = await fetch('/api/stats');
      if (res.ok) setStats(await res.json());
    } catch {
      // Ignore stats load error
    }
  }

  useEffect(() => {
    loadTasks();
    loadSettings();
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').then(async (reg) => {
        const existing = await reg.pushManager.getSubscription();
        if (existing) {
          setSubscribed(true);
          await saveSubscriptionToDB(existing);
        }
      });
    }
  }, []);

  useEffect(() => {
    if (tab === 'stats') loadStats();
    if (tab === 'settings') loadSettings();
  }, [tab]);

  async function enableNotifications() {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return;

    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(
        process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!
      ),
    });

    await saveSubscriptionToDB(sub);
    setSubscribed(true);
  }

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !dueAt) return;
    setError(null);
    setAdding(true);

    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || null,
          priority,
          recurrence,
          due_at: new Date(dueAt).toISOString(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || `Failed to add task (${res.status})`);
        return;
      }

      setTitle('');
      setDescription('');
      setPriority('medium');
      setRecurrence('none');
      setDueAt('');
      loadTasks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error adding task');
    } finally {
      setAdding(false);
    }
  }

  function startEdit(task: Task) {
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditDesc(task.description || '');
    setEditPriority(task.priority || 'medium');
    setEditRecurrence(task.recurrence || 'none');
    setEditDueAt(toLocalDatetimeInput(task.due_at));
  }

  async function saveEdit(id: string) {
    if (!editTitle.trim() || !editDueAt) return;
    setSavingEdit(true);
    try {
      const res = await fetch('/api/tasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          action: 'edit',
          title: editTitle.trim(),
          description: editDesc.trim() || null,
          priority: editPriority,
          recurrence: editRecurrence,
          due_at: new Date(editDueAt).toISOString(),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Failed to save changes');
        return;
      }
      setEditingId(null);
      loadTasks();
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleAction(id: string, action: string) {
    const res = await fetch('/api/tasks', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id,
        action,
        hour_of_day: new Date().getHours(),
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || 'Failed to update task');
      return;
    }
    loadTasks();
  }

  async function breakDownTask(id: string) {
    setBreakingDownId(id);
    try {
      const res = await fetch('/api/tasks/breakdown', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Failed to generate subtasks');
        return;
      }
      loadTasks();
    } finally {
      setBreakingDownId(null);
    }
  }

  async function toggleSubtask(task: Task, subtaskId: string) {
    const updated = (task.subtasks || []).map((s) =>
      s.id === subtaskId ? { ...s, done: !s.done } : s
    );

    // Optimistic UI update
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, subtasks: updated } : t))
    );

    await fetch('/api/tasks', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: task.id,
        action: 'toggle_subtask',
        subtasks: updated,
      }),
    });
  }

  async function deleteTask(id: string) {
    await fetch('/api/tasks', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    loadTasks();
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSettingsSaved(false);
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    if (res.ok) {
      setSettings(await res.json());
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 2500);
    }
  }

  const activeTasks = tasks.filter((t) => t.status !== 'completed');
  const completedTasks = tasks.filter((t) => t.status === 'completed');

  return (
    <div className="min-h-screen w-full bg-slate-950 text-white">
      <main className="max-w-xl mx-auto p-4 sm:p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl font-bold">Nudge AI</h1>
          {!subscribed ? (
            <button
              onClick={enableNotifications}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium hover:bg-blue-500"
            >
              Enable Push
            </button>
          ) : (
            <span className="text-xs text-emerald-400 font-medium">● Push Synced</span>
          )}
        </div>

        {/* Navigation Tabs */}
        <div className="flex gap-2 mb-6 bg-slate-900 p-1 rounded-xl">
          {(['tasks', 'stats', 'settings'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 rounded-lg py-1.5 text-xs font-medium capitalize transition ${
                tab === t
                  ? 'bg-slate-800 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t === 'tasks'
                ? `Tasks (${activeTasks.length})`
                : t === 'stats'
                ? 'Heatmap'
                : 'Settings'}
            </button>
          ))}
        </div>

        {error && (
          <div className="mb-4 rounded-lg bg-red-500/15 border border-red-500/40 px-3 py-2 text-xs text-red-300">
            Error: {error}
          </div>
        )}

        {/* ==================== TASKS TAB ==================== */}
        {tab === 'tasks' && (
          <>
            <form
              onSubmit={addTask}
              className="flex flex-col gap-3 mb-8 bg-slate-900 p-4 rounded-xl"
            >
              <input
                type="text"
                placeholder="What are you putting off?"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="rounded-lg bg-slate-800 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
              <textarea
                placeholder="Optional details for AI (e.g., 'RSVP 3 days before event')"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                className="rounded-lg bg-slate-800 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 resize-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high')}
                  className="rounded-lg bg-slate-800 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="low">Low Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="high">High Priority</option>
                </select>
                <select
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value as 'none' | 'daily' | 'weekly')}
                  className="rounded-lg bg-slate-800 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="none">One-time</option>
                  <option value="daily">Repeats Daily</option>
                  <option value="weekly">Repeats Weekly</option>
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  type="datetime-local"
                  value={dueAt}
                  onChange={(e) => setDueAt(e.target.value)}
                  className="flex-1 min-w-0 rounded-lg bg-slate-800 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
                <button
                  type="submit"
                  disabled={adding}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium hover:bg-blue-500 disabled:opacity-50"
                >
                  {adding ? 'Adding...' : 'Add'}
                </button>
              </div>
            </form>

            {/* Active Tasks */}
            <div className="flex flex-col gap-3">
              {activeTasks.length === 0 && !error && (
                <p className="text-slate-500 text-sm text-center py-8">
                  No active tasks. Add one above.
                </p>
              )}
              {activeTasks.map((task) => {
                const isOverdue = new Date(task.due_at) < new Date();
                const isEditing = editingId === task.id;
                const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];

                if (isEditing) {
                  return (
                    <div
                      key={task.id}
                      className="rounded-xl bg-slate-900 p-4 flex flex-col gap-2.5 border border-blue-500/40"
                    >
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="rounded-lg bg-slate-800 px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <textarea
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        rows={2}
                        placeholder="Details..."
                        className="rounded-lg bg-slate-800 px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={editPriority}
                          onChange={(e) =>
                            setEditPriority(e.target.value as 'low' | 'medium' | 'high')
                          }
                          className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs outline-none"
                        >
                          <option value="low">Low Priority</option>
                          <option value="medium">Medium Priority</option>
                          <option value="high">High Priority</option>
                        </select>
                        <select
                          value={editRecurrence}
                          onChange={(e) =>
                            setEditRecurrence(e.target.value as 'none' | 'daily' | 'weekly')
                          }
                          className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs outline-none"
                        >
                          <option value="none">One-time</option>
                          <option value="daily">Repeats Daily</option>
                          <option value="weekly">Repeats Weekly</option>
                        </select>
                      </div>
                      <input
                        type="datetime-local"
                        value={editDueAt}
                        onChange={(e) => setEditDueAt(e.target.value)}
                        className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs outline-none"
                      />
                      <div className="flex gap-2 justify-end mt-1">
                        <button
                          onClick={() => setEditingId(null)}
                          className="rounded-md bg-slate-800 px-3 py-1 text-xs text-slate-300 hover:bg-slate-700"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => saveEdit(task.id)}
                          disabled={savingEdit}
                          className="rounded-md bg-blue-600 px-3 py-1 text-xs font-medium hover:bg-blue-500 disabled:opacity-50"
                        >
                          {savingEdit ? 'Saving...' : 'Save'}
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={task.id}
                    className={`rounded-xl bg-slate-900 p-4 flex flex-col gap-2.5 border ${
                      isOverdue ? 'border-red-500/40' : 'border-transparent'
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-medium">{task.title}</p>
                          <span
                            className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${
                              priorityStyles[task.priority || 'medium']
                            }`}
                          >
                            {priorityLabels[task.priority || 'medium']}
                          </span>
                          {task.recurrence && task.recurrence !== 'none' && (
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 capitalize">
                              ↻ {task.recurrence}
                            </span>
                          )}
                        </div>
                        {task.description && (
                          <p className="text-xs text-slate-300">{task.description}</p>
                        )}
                        <p className={`text-xs ${isOverdue ? 'text-red-400' : 'text-slate-400'}`}>
                          {isOverdue ? 'Overdue: ' : 'Due: '}
                          {new Date(task.due_at).toLocaleString()}
                          {task.status === 'started' && ' • In Progress'}
                          {task.snoozed_until &&
                            ` • Snoozed until ${new Date(task.snoozed_until).toLocaleTimeString(
                              [],
                              { hour: '2-digit', minute: '2-digit' }
                            )}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => startEdit(task)}
                          className="text-xs text-slate-400 hover:text-blue-400"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => deleteTask(task.id)}
                          className="text-xs text-slate-500 hover:text-red-400"
                        >
                          ✕
                        </button>
                      </div>
                    </div>

                    {/* Subtasks Checklist */}
                    {subtasks.length > 0 && (
                      <div className="flex flex-col gap-1.5 pl-1 py-1 border-l-2 border-slate-800">
                        {subtasks.map((s) => (
                          <label
                            key={s.id}
                            className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={s.done}
                              onChange={() => toggleSubtask(task, s.id)}
                              className="rounded accent-blue-500"
                            />
                            <span className={s.done ? 'line-through text-slate-500' : ''}>
                              {s.text}
                            </span>
                          </label>
                        ))}
                      </div>
                    )}

                    {/* Action Buttons */}
                    <div className="flex flex-wrap gap-2">
                      {task.status !== 'started' && (
                        <button
                          onClick={() => handleAction(task.id, 'started')}
                          className="rounded-md bg-blue-600/20 text-blue-400 px-2.5 py-1 text-xs hover:bg-blue-600/30"
                        >
                          Start
                        </button>
                      )}
                      <button
                        onClick={() => handleAction(task.id, 'completed')}
                        className="rounded-md bg-emerald-600/20 text-emerald-400 px-2.5 py-1 text-xs hover:bg-emerald-600/30"
                      >
                        Done
                      </button>
                      <button
                        onClick={() => handleAction(task.id, 'snoozed_30m')}
                        className="rounded-md bg-amber-600/20 text-amber-400 px-2.5 py-1 text-xs hover:bg-amber-600/30"
                      >
                        Snooze 30m
                      </button>
                      <button
                        onClick={() => handleAction(task.id, 'snoozed_tonight')}
                        className="rounded-md bg-purple-600/20 text-purple-400 px-2.5 py-1 text-xs hover:bg-purple-600/30"
                      >
                        Snooze Tonight
                      </button>
                      <button
                        onClick={() => breakDownTask(task.id)}
                        disabled={breakingDownId === task.id}
                        className="rounded-md bg-slate-800 text-slate-300 px-2.5 py-1 text-xs hover:bg-slate-700 disabled:opacity-50"
                      >
                        {breakingDownId === task.id
                          ? 'Breaking down...'
                          : subtasks.length > 0
                          ? '↻ Re-break'
                          : '✨ Break it down'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Completed Archive */}
            {completedTasks.length > 0 && (
              <div className="mt-8">
                <button
                  onClick={() => setShowCompleted(!showCompleted)}
                  className="text-xs font-medium text-slate-400 hover:text-slate-200 flex items-center gap-1.5 mb-3"
                >
                  <span>{showCompleted ? '▾' : '▸'}</span>
                  <span>Completed Archive ({completedTasks.length})</span>
                </button>
                {showCompleted && (
                  <div className="flex flex-col gap-2">
                    {completedTasks.map((task) => (
                      <div
                        key={task.id}
                        className="rounded-xl bg-slate-900/60 p-3 flex items-center justify-between gap-2 opacity-75"
                      >
                        <div>
                          <p className="text-sm line-through text-slate-400">{task.title}</p>
                          <p className="text-[11px] text-slate-500">
                            Due: {new Date(task.due_at).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleAction(task.id, 'reopen')}
                            className="text-xs text-blue-400 hover:underline"
                          >
                            Reopen
                          </button>
                          <button
                            onClick={() => deleteTask(task.id)}
                            className="text-xs text-slate-500 hover:text-red-400"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* ==================== HEATMAP / STATS TAB ==================== */}
        {tab === 'stats' && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-900 p-4">
                <p className="text-xs text-slate-400">Tasks Completed</p>
                <p className="text-2xl font-bold text-emerald-400 mt-1">
                  {stats?.totalCompleted ?? '—'}
                </p>
              </div>
              <div className="rounded-xl bg-slate-900 p-4">
                <p className="text-xs text-slate-400">Total Nudge Reactions</p>
                <p className="text-2xl font-bold text-blue-400 mt-1">
                  {stats?.totalEvents ?? '—'}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-900 p-4">
              <h2 className="text-sm font-semibold mb-1">24-Hour Action Heatmap</h2>
              <p className="text-xs text-slate-400 mb-4">
                Percentage of Start/Done clicks vs. Snoozes for each hour of the day.
              </p>

              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {(stats?.hours || []).map((h) => {
                  let bg = 'bg-slate-800/60 text-slate-500';
                  if (h.rate !== null) {
                    if (h.rate >= 70) bg = 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40';
                    else if (h.rate >= 40) bg = 'bg-amber-500/25 text-amber-300 border border-amber-500/40';
                    else bg = 'bg-rose-500/25 text-rose-300 border border-rose-500/40';
                  }

                  return (
                    <div
                      key={h.hour}
                      className={`rounded-lg p-2 flex flex-col items-center justify-center text-center ${bg}`}
                    >
                      <span className="text-[11px] font-medium">{formatHour(h.hour)}</span>
                      <span className="text-xs font-bold mt-0.5">
                        {h.rate !== null ? `${h.rate}%` : '—'}
                      </span>
                      <span className="text-[10px] opacity-70">{h.total}x</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ==================== SETTINGS TAB ==================== */}
        {tab === 'settings' && (
          <form onSubmit={saveSettings} className="rounded-xl bg-slate-900 p-4 flex flex-col gap-4">
            <div>
              <h2 className="text-sm font-semibold">Quiet Hours</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Pause all push notifications while you sleep or are unavailable.
              </p>
            </div>

            <label className="flex items-center justify-between cursor-pointer bg-slate-800/60 p-3 rounded-lg">
              <span className="text-sm">Enable Quiet Hours</span>
              <input
                type="checkbox"
                checked={settings.quiet_hours_enabled}
                onChange={(e) =>
                  setSettings({ ...settings, quiet_hours_enabled: e.target.checked })
                }
                className="h-4 w-4 accent-blue-600"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs text-slate-400">Start Time</label>
                <select
                  value={settings.quiet_start_hour}
                  onChange={(e) =>
                    setSettings({ ...settings, quiet_start_hour: Number(e.target.value) })
                  }
                  disabled={!settings.quiet_hours_enabled}
                  className="rounded-lg bg-slate-800 px-3 py-2 text-sm outline-none disabled:opacity-50"
                >
                  {Array.from({ length: 24 }, (_, i) => (
                    <option key={i} value={i}>
                      {formatHour(i)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs text-slate-400">End Time</label>
                <select
                  value={settings.quiet_end_hour}
                  onChange={(e) =>
                    setSettings({ ...settings, quiet_end_hour: Number(e.target.value) })
                  }
                  disabled={!settings.quiet_hours_enabled}
                  className="rounded-lg bg-slate-800 px-3 py-2 text-sm outline-none disabled:opacity-50"
                >
                  {Array.from({ length: 24 }, (_, i) => (
                    <option key={i} value={i}>
                      {formatHour(i)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              {settingsSaved ? (
                <span className="text-xs text-emerald-400">✓ Settings saved</span>
              ) : (
                <span />
              )}
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium hover:bg-blue-500"
              >
                Save Settings
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}