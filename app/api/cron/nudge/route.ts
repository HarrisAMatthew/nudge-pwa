import { NextResponse } from 'next/server';
import * as webpush from 'web-push';
import { supabaseAdmin } from '@/lib/supabase';
import { getLocalHour, getHourScore, shouldNudgeTask, isQuietHours } from '@/lib/algorithm';
import { generateNudgeMessage } from '@/lib/ai';


export async function GET(req: Request) {
  // 1. Verify secret from Authorization header (used by cron-job.org)
  const authHeader = req.headers.get('authorization');
  const expected = `Bearer ${process.env.CRON_SECRET}`;

  if (!process.env.CRON_SECRET || authHeader !== expected) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  webpush.setVapidDetails(
    'mailto:harrisamatthew07@gmail.com',
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  );

  const now = new Date();
  const timeZone = process.env.USER_TIMEZONE || 'America/New_York';
  const currentHour = getLocalHour(timeZone);

  const { data: settings } = await supabaseAdmin
    .from('user_settings')
    .select('*')
    .eq('id', 1)
    .single();

  if (
    settings &&
    isQuietHours(
      currentHour,
      settings.quiet_hours_enabled,
      settings.quiet_start_hour,
      settings.quiet_end_hour
    )
  ) {
    return NextResponse.json({
      currentHour,
      nudged: 0,
      note: 'Skipped: Quiet hours active',
    });
  }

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
  const results: Array<{
    task: string;
    sent: boolean;
    reason: string;
    deliveries?: Array<{ host: string; ok: boolean; error?: string }>;
  }> = [];

  // 3. Evaluate each task
  for (const task of tasks) {
    const decision = shouldNudgeTask(task, hourScore, now);

    if (!decision.send) {
      results.push({ task: task.title, sent: false, reason: decision.reason });
      continue;
    }

    const body = await generateNudgeMessage(task.title, decision.hoursUntilDue, task.description, task.priority);
    const payload = JSON.stringify({
      title: `Nudge: ${task.title}`,
      body,
      url: '/',
    });

    // 4. Send to all registered devices and record Apple/Google's response
    const deliveries = await Promise.all(
      subs.map(async (sub) => {
        const host = new URL(sub.endpoint).host;
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload
          );
          return { host, ok: true };
        } catch (err: unknown) {
          const e = err as { statusCode?: number; body?: string; message?: string };
          if (e.statusCode === 404 || e.statusCode === 410) {
            await supabaseAdmin
              .from('push_subscriptions')
              .delete()
              .eq('id', sub.id);
          }
          return {
            host,
            ok: false,
            error: `${e.statusCode || ''} ${e.body || e.message || 'Unknown error'}`.trim(),
          };
        }
      })
    );

    results.push({
      task: task.title,
      sent: true,
      reason: decision.reason,
      deliveries,
    });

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
  })}

  