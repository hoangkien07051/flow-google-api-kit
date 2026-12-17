import { NextResponse } from 'next/server';
import { createFlowSdk, getErrorMessage } from '@/lib/sdk';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const auth = body.auth ?? {};
    const sdk = createFlowSdk(auth);

    const prompt = String(body.prompt ?? '').trim();
    const projectId = String(body.projectId ?? auth.projectId ?? '').trim();
    const captchaToken = String(body.captchaToken ?? auth.captchaToken ?? '').trim();
    const modelApiKey = String(body.modelApiKey ?? '').trim();
    const mode = body.mode ?? 't2v';
    const aspect = body.aspect ?? 'landscape';

    if (!prompt) throw new Error('Prompt is required.');
    if (!projectId) throw new Error('Project ID is required.');
    if (!captchaToken) throw new Error('reCAPTCHA token is required.');
    if (!modelApiKey) throw new Error('Model API key is required.');

    const data = await sdk.generateVideo({
      mode,
      modelApiKey,
      prompt,
      aspect,
      projectId,
      captchaToken,
      startMediaId: body.startMediaId || undefined,
      endMediaId: body.endMediaId || undefined,
      seed: body.seed ? Number(body.seed) : undefined,
    });

    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: getErrorMessage(err) },
      { status: 400 }
    );
  }
}
