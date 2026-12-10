import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET() {
  const { data: events, error } = await supabaseAdmin
    .from('nudge_events')
    .select('action, hour_of_day, created_at');

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const hours = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    positives: 0,
    snoozes: 0,
    total: 0,
    rate: null as number | null,
  }));

  let totalCompleted = 0;

  for (const e of events || []) {
    const h = hours[e.hour_of_day];
    if (!h) continue;
    h.total += 1;
    if (e.action === 'started' || e.action === 'completed') {
      h.positives += 1;
      if (e.action === 'completed') totalCompleted += 1;
    } else {
      h.snoozes += 1;
    }
  }

  for (const h of hours) {
    if (h.total > 0) {
      h.rate = Math.round((h.positives / h.total) * 100);
    }
  }

  return NextResponse.json({
    totalEvents: events?.length || 0,
    totalCompleted,
    hours,
  });
}