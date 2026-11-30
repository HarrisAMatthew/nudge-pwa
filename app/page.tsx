'use client';

import { useState, useEffect } from 'react';

type Task = {
  id: string;
  title: string;
  description: string | null;
  priority: 'low' | 'medium' | 'high';
  due_at: string;
  status: string;
  snoozed_until: string | null;
};

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

const priorityStyles: Record<string, string> = {
  high: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
  medium: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  low: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
};

const priorityLabels: Record<string, string> = {
  high: 'High Priority',
  medium: 'Medium',
  low: 'Quick Task',
};

export default function Home() {
  const [subscribed, setSubscribed] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [dueAt, setDueAt] = useState('');
  const [error, setError] = useState<string | null>(null);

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

  useEffect(() => {
    loadTasks();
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

    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || null,
          priority,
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
      setDueAt('');
      loadTasks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error adding task');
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

  async function deleteTask(id: string) {
    await fetch('/api/tasks', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    loadTasks();
  }

  return (
    <div className="min-h-screen w-full bg-slate-950 text-white">
      <main className="max-w-xl mx-auto p-4 sm:p-6">
        <div className="flex items-center justify-between mb-6">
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

        {error && (
          <div className="mb-4 rounded-lg bg-red-500/15 border border-red-500/40 px-3 py-2 text-xs text-red-300">
            Error: {error}
          </div>
        )}

        <form onSubmit={addTask} className="flex flex-col gap-3 mb-8 bg-slate-900 p-4 rounded-xl">
          <input
            type="text"
            placeholder="What are you putting off?"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded-lg bg-slate-800 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"
            required
          />
          <textarea
            placeholder="Optional details for AI (e.g., 'Need to outline 3 sections in Google Docs')"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            className="rounded-lg bg-slate-800 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 resize-none"
          />
          <div className="flex gap-2">
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high')}
              className="rounded-lg bg-slate-800 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="low">Low Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="high">High Priority</option>
            </select>
            <input
              type="datetime-local"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
              className="flex-1 min-w-0 rounded-lg bg-slate-800 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium hover:bg-blue-500"
            >
              Add
            </button>
          </div>
        </form>

        <div className="flex flex-col gap-3">
          {tasks.length === 0 && !error && (
            <p className="text-slate-500 text-sm text-center py-8">
              No active tasks. Add one above.
            </p>
          )}
          {tasks.map((task) => {
            const isOverdue = new Date(task.due_at) < new Date();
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
                    </div>
                    {task.description && (
                      <p className="text-xs text-slate-300">{task.description}</p>
                    )}
                    <p className={`text-xs ${isOverdue ? 'text-red-400' : 'text-slate-400'}`}>
                      {isOverdue ? 'Overdue: ' : 'Due: '}
                      {new Date(task.due_at).toLocaleString()}
                      {task.status === 'started' && ' • In Progress'}
                      {task.snoozed_until &&
                        ` • Snoozed until ${new Date(task.snoozed_until).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}`}
                    </p>
                  </div>
                  <button
                    onClick={() => deleteTask(task.id)}
                    className="text-xs text-slate-500 hover:text-red-400"
                  >
                    ✕
                  </button>
                </div>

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
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}