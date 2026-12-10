# Nudge AI

**Nudge AI** is a cross-platform anti-procrastination Progressive Web App (PWA) that sends smart, AI-tailored push notifications to both **iPhone** and **PC**. Instead of sending generic alarms at fixed times, it combines a behavioral timing algorithm with Google Gemini to figure out *when* you are most likely to actually take action—and gives you a tiny, low-friction first step to get started.

---

## Features

* **Cross-Platform Web Push Notifications:** Installs directly to the iPhone Home Screen (via Safari) and runs natively on desktop browsers (Chrome/Edge) with real background system notifications—no App Store or Mac required.
* **Behavioral Timing Algorithm:** Logs every **Start**, **Done**, and **Snooze** click by hour of the day to build a personal hourly follow-through score, weighing your real habits alongside deadline urgency and task priority.
* **AI-Calculated Lead Times:** Reads each task's title, priority (`Low`, `Medium`, `High`), and optional description (e.g., *"RSVP 3 days before the event"*) at creation time to automatically calculate when reminders should begin (`start_nudging_at`).
* **AI-Tailored Nudge Messages:** Generates short, context-aware starter prompts tailored to the task and its details rather than generic due-date alerts.
* **AI Subtask Breakdown:** One-click **Break it down** button that turns intimidating tasks into 3–5 checkable micro-steps saved right under the task card.
* **24-Hour Productivity Heatmap:** Visualizes your action rate (Start/Done vs. Snooze) across all 24 hours of the day alongside total completed tasks and reaction counts.
* **Quiet Hours & Settings:** Configurable sleep/unavailable schedule (supports overnight ranges like 11 PM – 8 AM) that automatically pauses notifications.
* **Full Task Management:**
  * Automatic sorting by due date with overdue highlighting.
  * Inline task editing (automatically recalculates AI lead times).
  * Quick snooze actions (**Snooze 30m** and **Snooze Tonight**).
  * **Recurring Tasks** (`Daily` / `Weekly`) that auto-clone with reset subtasks and preserved lead-time offsets when marked done.
  * Collapsible **Completed Archive** with one-click reopen.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js (App Router), TypeScript, Tailwind CSS |
| **Database** | Supabase (PostgreSQL with Row Level Security) |
| **AI** | Google Gemini API (`@google/genai` — `gemini-3.5-flash-lite`) |
| **Push Notifications** | Web Push Protocol (`web-push` with VAPID keys) + Service Worker |
| **Hosting & Scheduler** | Vercel + `cron-job.org` (pings `/api/cron/nudge` every 10 minutes) |

---

## How It Works

1. **Task Creation:** When you add or edit a task, `/api/tasks` calls Gemini to estimate how many hours before the deadline you should start being reminded, storing `start_nudging_at` in Supabase.
2. **Scheduled Evaluation:** Every 10 minutes, `cron-job.org` sends an authenticated `GET` request to `/api/cron/nudge`.
3. **Decision Engine:** The server checks Quiet Hours, active snoozes, cooldowns, and `start_nudging_at`, then scores each eligible task using a weighted combination of deadline urgency and your historical follow-through rate for the current hour.
4. **Delivery & Learning:** For tasks that pass the threshold, Gemini generates a concise starter prompt and `web-push` delivers it to all synced devices. Your reaction (**Start**, **Done**, or **Snooze**) is logged to `nudge_events` to continuously refine future timing.

---

# Nudge AI

**Nudge AI** is a cross-platform anti-procrastination Progressive Web App (PWA) that sends smart, AI-tailored push notifications to both **iPhone** and **PC**. Instead of firing generic alarms at fixed times, it combines a behavioral timing algorithm with Google Gemini to figure out *when* you are most likely to actually take action—and gives you a tiny, low-friction first step to get started.

---

## Features

* **Cross-Platform Web Push Notifications:** Installs directly to the iPhone Home Screen (via Safari) and runs natively on desktop browsers (Chrome/Edge) with real background system notifications—no App Store or Mac required.
* **Behavioral Timing Algorithm:** Logs every **Start**, **Done**, and **Snooze** click by hour of the day to build a personal hourly follow-through score, weighing your real habits alongside deadline urgency and task priority.
* **AI-Calculated Lead Times:** Reads each task's title, priority (`Low`, `Medium`, `High`), and optional description (e.g., *"RSVP 3 days before the event"*) at creation time to automatically calculate when reminders should begin (`start_nudging_at`).
* **AI-Tailored Nudge Messages:** Generates short, context-aware starter prompts tailored to the task and its details rather than generic due-date alerts.
* **AI Subtask Breakdown:** One-click **Break it down** button that turns intimidating tasks into 3–5 checkable micro-steps saved right under the task card.
* **24-Hour Productivity Heatmap:** Visualizes your action rate (Start/Done vs. Snooze) across all 24 hours of the day alongside total completed tasks and reaction counts.
* **Quiet Hours & Settings:** Configurable sleep/unavailable schedule (supports overnight ranges like 11 PM – 8 AM) that automatically pauses notifications.
* **Full Task Management:**
  * Automatic sorting by due date with overdue highlighting.
  * Inline task editing (automatically recalculates AI lead times).
  * Quick snooze actions (**Snooze 30m** and **Snooze Tonight**).
  * **Recurring Tasks** (`Daily` / `Weekly`) that auto-clone with reset subtasks and preserved lead-time offsets when marked done.
  * Collapsible **Completed Archive** with one-click reopen.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js (App Router), TypeScript, Tailwind CSS |
| **Database** | Supabase (PostgreSQL with Row Level Security) |
| **AI** | Google Gemini API (`@google/genai` — `gemini-3.5-flash-lite`) |
| **Push Notifications** | Web Push Protocol (`web-push` with VAPID keys) + Service Worker |
| **Hosting & Scheduler** | Vercel + `cron-job.org` (pings `/api/cron/nudge` every 10 minutes) |

---

## How It Works

1. **Task Creation:** When you add or edit a task, `/api/tasks` calls Gemini to estimate how many hours before the deadline you should start being reminded, storing `start_nudging_at` in Supabase.
2. **Scheduled Evaluation:** Every 10 minutes, `cron-job.org` sends an authenticated `GET` request to `/api/cron/nudge`.
3. **Decision Engine:** The server checks Quiet Hours, active snoozes, cooldowns, and `start_nudging_at`, then scores each eligible task using a weighted combination of deadline urgency and your historical follow-through rate for the current hour.
4. **Delivery & Learning:** For tasks that pass the threshold, Gemini generates a concise starter prompt and `web-push` delivers it to all synced devices. Your reaction (**Start**, **Done**, or **Snooze**) is logged to `nudge_events` to continuously refine future timing.

---

## Environment Variables

Create a `.env.local` file in the project root (and mirror these in Vercel):

```env
# Web Push (VAPID)
NEXT_PUBLIC_VAPID_PUBLIC_KEY=your_vapid_public_key
VAPID_PRIVATE_KEY=your_vapid_private_key

# Supabase
NEXT_PUBLIC_SUPABASE_URL=[https://your-project-id.supabase.co](https://your-project-id.supabase.co)
SUPABASE_SECRET_KEY=sb_secret_your_secret_key

# Gemini AI
GEMINI_API_KEY=your_gemini_api_key

# Scheduler & Timezone
CRON_SECRET=your_random_cron_secret
USER_TIMEZONE=America/New_York