'use client';

import { useState, useEffect } from 'react';

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

export default function Home() {
  const [sub, setSub] = useState<PushSubscription | null>(null);
  const [status, setStatus] = useState('Not subscribed');

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').then(async (reg) => {
        const existing = await reg.pushManager.getSubscription();
        if (existing) {
          setSub(existing);
          setStatus('Subscribed');
        }
      });
    }
  }, []);

  async function subscribe() {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      setStatus('Permission denied');
      return;
    }

    const reg = await navigator.serviceWorker.ready;
    const subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(
        process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!
      ),
    });

    setSub(subscription);
    setStatus('Subscribed');
  }

  async function sendTest() {
    if (!sub) return;
    setStatus('Sending (lock your screen now)...');
    const res = await fetch('/api/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: sub,
        title: 'Nudge AI',
        body: 'Push notifications are live on this device.',
      }),
    });
    const data = await res.json();
    setStatus(data.ok ? 'Sent!' : `Error: ${data.error}`);
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-950 text-white p-6">
      <h1 className="text-2xl font-bold">Nudge AI — Push Test</h1>
      <p className="text-slate-400">Status: {status}</p>
      {!sub ? (
        <button
          onClick={subscribe}
          className="rounded-lg bg-blue-600 px-5 py-2.5 font-medium hover:bg-blue-500"
        >
          Enable Notifications
        </button>
      ) : (
        <button
          onClick={sendTest}
          className="rounded-lg bg-emerald-600 px-5 py-2.5 font-medium hover:bg-emerald-500"
        >
          Send Test Notification (3s delay)
        </button>
      )}
    </main>
  );
}