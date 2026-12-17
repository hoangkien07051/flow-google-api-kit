import { NextResponse } from 'next/server';
import { createFlowSdk, getErrorMessage } from '@/lib/sdk';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const sdk = createFlowSdk(body.auth ?? {});
    const data = await sdk.getCredits();
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: getErrorMessage(err) },
      { status: 400 }
    );
  }
}
