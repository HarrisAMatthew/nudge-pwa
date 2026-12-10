import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { generateSubtasks } from '@/lib/ai';

export async function POST(req: Request) {
  const { id } = await req.json();

  const { data: task, error: fetchError } = await supabaseAdmin
    .from('tasks')
    .select('title, description')
    .eq('id', id)
    .single();

  if (fetchError || !task) {
    return NextResponse.json({ error: 'Task not found' }, { status: 404 });
  }

  const steps = await generateSubtasks(task.title, task.description);
  const subtasks = steps.map((text, index) => ({
    id: `${Date.now()}-${index}`,
    text,
    done: false,
  }));

  const { data, error } = await supabaseAdmin
    .from('tasks')
    .update({ subtasks })
    .eq('id', id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}