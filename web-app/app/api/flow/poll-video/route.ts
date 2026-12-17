import { NextResponse } from 'next/server';
import { createFlowSdk, getErrorMessage } from '@/lib/sdk';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const sdk = createFlowSdk(body.auth ?? {});
    const mediaIds = Array.isArray(body.mediaIds) ? body.mediaIds : [];
    if (!mediaIds.length) throw new Error('mediaIds array is required.');

    const statuses = await sdk.pollVideo(mediaIds);
    const enriched = await Promise.all(
      statuses.map(async (item) => {
        if (item.done && !item.error) {
          try {
            const media = await sdk.getMedia(item.mediaId);
            return { ...item, media };
          } catch {
            return item;
          }
        }
        return item;
      })
    );

    return NextResponse.json({ ok: true, data: enriched });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: getErrorMessage(err) },
      { status: 400 }
    );
  }
}
