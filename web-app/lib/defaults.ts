export interface FlowAuthConfig {
  at: string;
  bl: string;
  sid: string;
  authIndex: string;
  cookies: string;
  projectId: string;
  captchaToken: string;
  rc: Record<string, unknown>;
}

export const DEFAULT_RC_CONFIG = {
  origin: 'https://flow.google.com',
  app_name: 'FlowUi',
  source_path: '/flow/{auth_index}',
  batchexecute_path: '/_/FlowUi/data/batchexecute',
  rpcids: {
    image_generate: 'REPLACE_WITH_REAL_RPC_ID',
    image_upload: 'REPLACE_WITH_REAL_RPC_ID',
    image_upscale: 'REPLACE_WITH_REAL_RPC_ID',
    video_text: 'YhhmEf',
    video_start_image: 'eb1hJf',
    video_start_end_image: 'REPLACE_WITH_REAL_RPC_ID',
    video_reference_images: 'REPLACE_WITH_REAL_RPC_ID',
    video_poll: 'REPLACE_WITH_REAL_RPC_ID',
    get_media: 'REPLACE_WITH_REAL_RPC_ID',
    video_upscale: 'REPLACE_WITH_REAL_RPC_ID',
    video_edit: 'REPLACE_WITH_REAL_RPC_ID',
    entity_create: 'REPLACE_WITH_REAL_RPC_ID',
    audio_generate: 'REPLACE_WITH_REAL_RPC_ID',
    get_credits: 'REPLACE_WITH_REAL_RPC_ID',
    project_create: 'REPLACE_WITH_REAL_RPC_ID',
  },
  video_aspects: {
    landscape: 1,
    portrait: 2,
  },
  image_aspects: {
    '1:1': 1,
    '16:9': 2,
    '9:16': 3,
    '4:3': 4,
    '3:4': 5,
  },
  image_upscale_levels: { '2K': 1, '4K': 2 },
  video_upscale_res: { '1080p': 1, '4K': 2 },
};

export const VIDEO_MODELS = [
  { value: 'veo_3_1_t2v_lite', label: 'Veo 3.1 T2V Lite' },
  { value: 'veo_3_1_t2v_lite_low_priority', label: 'Veo 3.1 T2V Lite (0-credit / low priority)' },
  { value: 'veo_3_1_t2v_fast', label: 'Veo 3.1 T2V Fast' },
  { value: 'veo_3_1_t2v_quality', label: 'Veo 3.1 T2V Quality' },
  { value: 'veo_3_1_i2v_lite', label: 'Veo 3.1 I2V Lite' },
];

export const IMAGE_MODELS = [
  { value: 'gemini_v4_img_flow', label: 'Gemini V4 Image Flow' },
  { value: 'imagen_3_5', label: 'Imagen 3.5' },
];
