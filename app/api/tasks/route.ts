import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { estimateLeadHours } from '@/lib/ai';

export async function GET() {
  const { data, error } = await supabaseAdmin
    .from('tasks')
    .select('*')
    .neq('status', 'completed')
    .order('due_at', { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(req: Request) {
  const { title, description, priority, due_at } = await req.json();
  const cleanPriority = priority || 'medium';
  const cleanDesc = description?.trim() || null;

  const leadHours = await estimateLeadHours(title, cleanDesc, cleanPriority);
  const dueDate = new Date(due_at);
  const startNudgingAt = new Date(dueDate.getTime() - leadHours * 60 * 60 * 1000);

  const { data, error } = await supabaseAdmin
    .from('tasks')
    .insert({
      title,
      description: cleanDesc,
      priority: cleanPriority,
      due_at,
      start_nudging_at: startNudgingAt.toISOString(),
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function PATCH(req: Request) {
  const { id, action, hour_of_day } = await req.json();
  const now = new Date();
  let updates: Record<string, unknown> = {};

  if (action === 'started') {
    updates = { status: 'started', snoozed_until: null };
  } else if (action === 'completed') {
    updates = { status: 'completed', snoozed_until: null };
  } else if (action === 'snoozed_30m') {
    const snooze = new Date(now.getTime() + 30 * 60 * 1000);
    updates = { snoozed_until: snooze.toISOString() };
  } else if (action === 'snoozed_tonight') {
    const tonight = new Date(now);
    tonight.setHours(20, 0, 0, 0);
    if (tonight <= now) tonight.setDate(tonight.getDate() + 1);
    updates = { snoozed_until: tonight.toISOString() };
  }

  const { error: taskError } = await supabaseAdmin
    .from('tasks')
    .update(updates)
    .eq('id', id);

  if (taskError) {
    return NextResponse.json({ error: taskError.message }, { status: 500 });
  }

  await supabaseAdmin.from('nudge_events').insert({
    task_id: id,
    action,
    hour_of_day: typeof hour_of_day === 'number' ? hour_of_day : now.getHours(),
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const { id } = await req.json();
  const { error } = await supabaseAdmin.from('tasks').delete().eq('id', id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}