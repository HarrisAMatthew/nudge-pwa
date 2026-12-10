import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { estimateLeadHours } from '@/lib/ai';

export async function GET() {
  const { data, error } = await supabaseAdmin
    .from('tasks')
    .select('*')
    .order('due_at', { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(req: Request) {
  const { title, description, priority, due_at, recurrence } = await req.json();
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
      recurrence: recurrence || 'none',
      due_at,
      start_nudging_at: startNudgingAt.toISOString(),
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function PATCH(req: Request) {
  const body = await req.json();
  const { id, action, hour_of_day } = body;
  const now = new Date();

  // 1. Direct edit of task fields (recalculates start_nudging_at)
  if (action === 'edit') {
    const { title, description, priority, due_at, recurrence } = body;
    const cleanPriority = priority || 'medium';
    const cleanDesc = description?.trim() || null;

    const leadHours = await estimateLeadHours(title.trim(), cleanDesc, cleanPriority);
    const dueDate = new Date(due_at);
    const startNudgingAt = new Date(dueDate.getTime() - leadHours * 60 * 60 * 1000);

    const { error } = await supabaseAdmin
      .from('tasks')
      .update({
        title: title.trim(),
        description: cleanDesc,
        priority: cleanPriority,
        recurrence: recurrence || 'none',
        due_at,
        start_nudging_at: startNudgingAt.toISOString(),
      })
      .eq('id', id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  // 2. Toggle a subtask checkbox
  if (action === 'toggle_subtask') {
    const { subtasks } = body;
    const { error } = await supabaseAdmin
      .from('tasks')
      .update({ subtasks })
      .eq('id', id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  // 3. Reopen a completed task
  if (action === 'reopen') {
    const { error } = await supabaseAdmin
      .from('tasks')
      .update({ status: 'pending', snoozed_until: null })
      .eq('id', id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  // 4. Standard behavioral actions (started, completed, snoozed)
  let updates: Record<string, unknown> = {};
  if (action === 'started') {
    updates = { status: 'started', snoozed_until: null };
  } else if (action === 'completed') {
    updates = { status: 'completed', snoozed_until: null };
  } else if (action === 'snoozed_30m') {
    updates = { snoozed_until: new Date(now.getTime() + 30 * 60 * 1000).toISOString() };
  } else if (action === 'snoozed_tonight') {
    const tonight = new Date(now);
    tonight.setHours(20, 0, 0, 0);
    if (tonight <= now) tonight.setDate(tonight.getDate() + 1);
    updates = { snoozed_until: tonight.toISOString() };
  }

  const { data: updatedTask, error: taskError } = await supabaseAdmin
    .from('tasks')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (taskError) {
    return NextResponse.json({ error: taskError.message }, { status: 500 });
  }

  // Auto-clone recurring task when marked completed
  if (action === 'completed' && updatedTask && updatedTask.recurrence !== 'none') {
    const oldDue = new Date(updatedTask.due_at);
    const nextDue = new Date(oldDue);
    if (updatedTask.recurrence === 'daily') nextDue.setDate(nextDue.getDate() + 1);
    if (updatedTask.recurrence === 'weekly') nextDue.setDate(nextDue.getDate() + 7);

    // Preserve the same lead-time offset without needing an extra Gemini call
    const leadOffsetMs = updatedTask.start_nudging_at
      ? oldDue.getTime() - new Date(updatedTask.start_nudging_at).getTime()
      : 24 * 60 * 60 * 1000;
    const nextStartNudgingAt = new Date(nextDue.getTime() - leadOffsetMs);

    const resetSubtasks = Array.isArray(updatedTask.subtasks)
      ? updatedTask.subtasks.map((s: { id: string; text: string }) => ({ ...s, done: false }))
      : [];

    await supabaseAdmin.from('tasks').insert({
      title: updatedTask.title,
      description: updatedTask.description,
      priority: updatedTask.priority,
      recurrence: updatedTask.recurrence,
      subtasks: resetSubtasks,
      due_at: nextDue.toISOString(),
      start_nudging_at: nextStartNudgingAt.toISOString(),
    });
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