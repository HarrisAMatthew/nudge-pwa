import { NextResponse } from 'next/server';
import * as webpush from 'web-push';

export async function POST(req: Request) {
  webpush.setVapidDetails(
    'mailto:admin@nudge-app.local',
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  );

  const { subscription, title, body } = await req.json();

  await webpush.sendNotification(
    subscription,
    JSON.stringify({ title, body, url: '/' })
  );

  return NextResponse.json({ ok: true });
}