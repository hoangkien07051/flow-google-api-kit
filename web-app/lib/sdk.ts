import type { FlowAuthConfig } from './defaults';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { FlowSDK } = require('./flow-sdk.js') as {
  FlowSDK: new (opts: {
    at: string;
    bl: string;
    sid: string;
    authIndex: string;
    rc: Record<string, unknown>;
    cookies: string;
  }) => {
    generateVideo: (p: Record<string, unknown>) => Promise<{
      credits?: number;
      mediaIds: string[];
      workflowIds: string[];
    }>;
    generateImage: (p: Record<string, unknown>) => Promise<{
      mediaId?: string;
      workflowId?: string;
      url?: string;
      width?: number;
      height?: number;
      seed?: number;
    }>;
    pollVideo: (mediaIds: string[]) => Promise<
      Array<{
        mediaId: string;
        status: string;
        done: boolean;
        error?: string;
        errorMessage?: string;
        bytes?: number;
      }>
    >;
    getMedia: (mediaId: string) => Promise<{
      workflowId?: string;
      videoUrl?: string;
      thumbUrl?: string;
      status?: string;
      bytes?: number;
    }>;
    getCredits: () => Promise<{
      credits?: number;
      tierCode?: number;
      tier?: string;
    }>;
    createProject: (displayName: string) => Promise<string>;
  };
};

export function createFlowSdk(auth: Partial<FlowAuthConfig>) {
  if (!auth.at?.trim()) {
    throw new Error('Missing "at" token (WIZ_global_data.SNlM0e).');
  }
  if (!auth.rc || typeof auth.rc !== 'object') {
    throw new Error('Missing or invalid "rc" config object.');
  }

  return new FlowSDK({
    at: auth.at.trim(),
    bl: auth.bl?.trim() ?? '',
    sid: auth.sid?.trim() ?? '',
    authIndex: auth.authIndex?.trim() || '0',
    rc: auth.rc,
    cookies: auth.cookies?.trim() ?? '',
  });
}

export function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}
