export type NudgeEvent = {
  action: string;
  hour_of_day: number;
};

export type TaskRow = {
  id: string;
  title: string;
  description?: string | null;
  priority?: string; // 'low' | 'medium' | 'high'
  due_at: string;
  start_nudging_at?: string | null;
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

  // 4. Respect the AI-calculated start_nudging_at window
  const priority = task.priority || 'medium';
  const startAt = task.start_nudging_at ? new Date(task.start_nudging_at) : null;

  if (startAt && now < startAt) {
    return { send: false, reason: 'before_start_window', hoursUntilDue };
  }

  // Once inside the nudge window, calculate urgency from priority + progress toward due date
  let urgencyScore = 0.55;
  if (priority === 'high') urgencyScore = 0.85;
  else if (priority === 'medium') urgencyScore = 0.65;
  else urgencyScore = 0.5;

  // Boost urgency as the deadline gets close regardless of priority
  if (hoursUntilDue <= 3) urgencyScore = Math.max(urgencyScore, 0.9);
  else if (hoursUntilDue <= 8) urgencyScore = Math.max(urgencyScore, 0.75);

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

export function isQuietHours(
  currentHour: number,
  enabled: boolean,
  startHour: number,
  endHour: number
): boolean {
  if (!enabled) return false;
  if (startHour === endHour) return false;
  if (startHour < endHour) {
    // Daytime range (e.g., 9 to 17)
    return currentHour >= startHour && currentHour < endHour;
  }
  // Overnight range (e.g., 23 to 8)
  return currentHour >= startHour || currentHour < endHour;
}