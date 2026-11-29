import { NextResponse } from 'next/server';
import * as webpush from 'web-push';
import { supabaseAdmin } from '@/lib/supabase';
import { getLocalHour, getHourScore, shouldNudgeTask } from '@/lib/algorithm';
import { generateNudgeMessage } from '@/lib/ai';

export async function GET(req: Request) {
  // 1. Verify secret from Authorization header (used by cron-job.org)
  const authHeader = req.headers.get('authorization');
  const expected = `Bearer ${process.env.CRON_SECRET}`;

  if (!process.env.CRON_SECRET || authHeader !== expected) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  webpush.setVapidDetails(
    'mailto:admin@nudge-app.local',
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  );

  const now = new Date();
  const timeZone = process.env.USER_TIMEZONE || 'America/New_York';
  const currentHour = getLocalHour(timeZone);

  // 2. Load active tasks, past behavior, and device subscriptions
  const [{ data: tasks }, { data: events }, { data: subs }] = await Promise.all([
    supabaseAdmin.from('tasks').select('*').neq('status', 'completed'),
    supabaseAdmin.from('nudge_events').select('action, hour_of_day'),
    supabaseAdmin.from('push_subscriptions').select('*'),
  ]);

  if (!tasks || !subs || subs.length === 0) {
    return NextResponse.json({
      checked: tasks?.length || 0,
      nudged: 0,
      note: 'No active tasks or no subscribed devices',
    });
  }

  const hourScore = getHourScore(events || [], currentHour);
  const results: Array<{ task: string; sent: boolean; reason: string }> = [];

  // 3. Evaluate each task
  for (const task of tasks) {
    const decision = shouldNudgeTask(task, hourScore, now);
    results.push({ task: task.title, sent: decision.send, reason: decision.reason });

    if (!decision.send) continue;

    const body = await generateNudgeMessage(task.title, decision.hoursUntilDue);
    const payload = JSON.stringify({
      title: `Nudge: ${task.title}`,
      body,
      url: '/',
    });

    // 4. Send to all registered devices (PC + iPhone)
    await Promise.all(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload
          );
        } catch (err: unknown) {
          const statusCode = (err as { statusCode?: number })?.statusCode;
          // Remove dead/unsubscribed devices automatically
          if (statusCode === 404 || statusCode === 410) {
            await supabaseAdmin
              .from('push_subscriptions')
              .delete()
              .eq('id', sub.id);
          }
        }
      })
    );

    // 5. Mark task as nudged to start cooldown
    await supabaseAdmin
      .from('tasks')
      .update({ last_nudged_at: now.toISOString() })
      .eq('id', task.id);
  }

  return NextResponse.json({
    currentHour,
    hourScore: Number(hourScore.toFixed(2)),
    checked: tasks.length,
    nudged: results.filter((r) => r.sent).length,
    results,
  });
}