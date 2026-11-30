export type NudgeEvent = {
  action: string;
  hour_of_day: number;
};

export type TaskRow = {
  id: string;
  title: string;
  description?: string | null;
  effort?: string; // 'low' | 'medium' | 'high'
  due_at: string;
  status: string;
  snoozed_until: string | null;
  last_nudged_at: string | null;
};

// Returns the current local hour (0-23) for the configured timezone
export function getLocalHour(timeZone: string): number {
  const formatted = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    hour12: false,
  }).format(new Date());
  const hour = parseInt(formatted, 10);
  return hour === 24 ? 0 : hour;
}

// Scores an hour (0.0 to 1.0) based on past Start/Complete vs. Snooze clicks
export function getHourScore(events: NudgeEvent[], currentHour: number): number {
  const hourEvents = events.filter((e) => e.hour_of_day === currentHour);
  if (hourEvents.length === 0) return 0.5; // Neutral default until data builds up

  let positives = 0;
  for (const e of hourEvents) {
    if (e.action === 'started' || e.action === 'completed') {
      positives += 1;
    }
  }
  return positives / hourEvents.length;
}

// Decides whether a task should trigger a notification right now
export function shouldNudgeTask(
  task: TaskRow,
  hourScore: number,
  now: Date
): { send: boolean; reason: string; hoursUntilDue: number } {
  // 1. Respect active snoozes
  if (task.snoozed_until && new Date(task.snoozed_until) > now) {
    return { send: false, reason: 'snoozed', hoursUntilDue: 0 };
  }

  const hoursUntilDue =
    (new Date(task.due_at).getTime() - now.getTime()) / (1000 * 60 * 60);

  // 2. Enforce cooldown so we don't spam every 10 minutes
  const cooldownMinutes = hoursUntilDue <= 2 ? 30 : 120;
  if (task.last_nudged_at) {
    const minsSinceLast =
      (now.getTime() - new Date(task.last_nudged_at).getTime()) / (1000 * 60);
    if (minsSinceLast < cooldownMinutes) {
      return { send: false, reason: 'cooldown', hoursUntilDue };
    }
  }

  // 3. Always nudge if due within 1 hour (or overdue)
  if (hoursUntilDue <= 1) {
    return { send: true, reason: 'urgent_deadline', hoursUntilDue };
  }

  // 4. Urgency decay curve (0.1 to 1.0)
  // 4. Urgency decay curve scaled by task effort
  const effort = task.effort || 'medium';
  let urgencyScore = 0.1;

  if (effort === 'high') {
    // Deep work / big projects: nudge days in advance
    if (hoursUntilDue <= 12) urgencyScore = 0.9;
    else if (hoursUntilDue <= 48) urgencyScore = 0.75;
    else if (hoursUntilDue <= 120) urgencyScore = 0.55; // 5 days
    else if (hoursUntilDue <= 168) urgencyScore = 0.35; // 7 days
  } else if (effort === 'low') {
    // Quick errands: wait until closer to deadline
    if (hoursUntilDue <= 1.5) urgencyScore = 0.9;
    else if (hoursUntilDue <= 4) urgencyScore = 0.75;
    else if (hoursUntilDue <= 12) urgencyScore = 0.55;
    else if (hoursUntilDue <= 24) urgencyScore = 0.3;
  } else {
    // Medium (default)
    if (hoursUntilDue <= 3) urgencyScore = 0.9;
    else if (hoursUntilDue <= 8) urgencyScore = 0.75;
    else if (hoursUntilDue <= 24) urgencyScore = 0.55;
    else if (hoursUntilDue <= 72) urgencyScore = 0.3;
  }

  // 5. Weighted score: 65% urgency + 35% your personal action rate for this hour
  const combinedScore = urgencyScore * 0.65 + hourScore * 0.35;

  if (combinedScore >= 0.52) {
    return {
      send: true,
      reason: `score_${combinedScore.toFixed(2)}`,
      hoursUntilDue,
    };
  }

  return {
    send: false,
    reason: `low_score_${combinedScore.toFixed(2)}`,
    hoursUntilDue,
  };
}