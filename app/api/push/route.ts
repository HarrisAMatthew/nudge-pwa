import { NextResponse } from 'next/server';
import * as webpush from 'web-push';

export async function POST(req: Request) {
  try {
    webpush.setVapidDetails(
      'mailto:harrisamatthew07@gmail.com', // Apple rejects .local domains
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
      process.env.VAPID_PRIVATE_KEY!
    );

    const { subscription, title, body } = await req.json();

    // Wait 3 seconds on the server so locking your iPhone doesn't cancel it
    await new Promise((resolve) => setTimeout(resolve, 3000));

    await webpush.sendNotification(
      subscription,
      JSON.stringify({ title, body, url: '/' })
    );

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}