'use client';

import { useEffect, useRef, useState } from 'react';
import { DEFAULT_RC_CONFIG, IMAGE_MODELS, VIDEO_MODELS } from '@/lib/defaults';

const STORAGE_KEY = 'flow_studio_config_v1';

interface StoredConfig {
  at: string;
  bl: string;
  sid: string;
  authIndex: string;
  projectId: string;
  captchaToken: string;
  cookies: string;
  rcText: string;
}

interface PollItem {
  mediaId: string;
  status: string;
  done: boolean;
  error?: string;
  errorMessage?: string;
  bytes?: number;
  media?: {
    workflowId?: string;
    videoUrl?: string;
    thumbUrl?: string;
    status?: string;
    bytes?: number;
  };
}

const INITIAL_CONFIG: StoredConfig = {
  at: '',
  bl: '',
  sid: '',
  authIndex: '0',
  projectId: '',
  captchaToken: '',
  cookies: '',
  rcText: JSON.stringify(DEFAULT_RC_CONFIG, null, 2),
};

export default function Home() {
  const [config, setConfig] = useState<StoredConfig>(INITIAL_CONFIG);
  const [showConfig, setShowConfig] = useState(true);
  const [tab, setTab] = useState<'video' | 'image'>('video');

  // Account status
  const [creditsResult, setCreditsResult] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Video state
  const [videoMode, setVideoMode] = useState<'t2v' | 'i2v' | 'first_last'>('t2v');
  const [videoModel, setVideoModel] = useState(VIDEO_MODELS[0].value);
  const [videoAspect, setVideoAspect] = useState<'landscape' | 'portrait'>('landscape');
  const [videoPrompt, setVideoPrompt] = useState('');
  const [videoSeed, setVideoSeed] = useState('');
  const [startMediaId, setStartMediaId] = useState('');
  const [endMediaId, setEndMediaId] = useState('');
  const [videoLoading, setVideoLoading] = useState(false);
  const [polling, setPolling] = useState(false);
  const [pollItems, setPollItems] = useState<PollItem[]>([]);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Image state
  const [imageModel, setImageModel] = useState(IMAGE_MODELS[0].value);
  const [imageAspect, setImageAspect] = useState('16:9');
  const [imagePrompt, setImagePrompt] = useState('');
  const [imageSeed, setImageSeed] = useState('');
  const [imageLoading, setImageLoading] = useState(false);
  const [imageResult, setImageResult] = useState<{
    mediaId?: string;
    url?: string;
    width?: number;
    height?: number;
    seed?: number;
  } | null>(null);

  // Shared logs / error
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rawLog, setRawLog] = useState<unknown>(null);

  function updateConfig(updater: StoredConfig | ((prev: StoredConfig) => StoredConfig)) {
    setConfig((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          setConfig({ ...INITIAL_CONFIG, ...JSON.parse(saved) });
        }
      } catch {
        // ignore invalid storage
      }
    }, 0);
    return () => {
      clearTimeout(timer);
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, []);

  function parseAuthPayload() {
    let rc: Record<string, unknown>;
    try {
      rc = JSON.parse(config.rcText);
    } catch {
      throw new Error('JSON trong ô Remote Config (rc) không hợp lệ.');
    }
    return {
      at: config.at,
      bl: config.bl,
      sid: config.sid,
      authIndex: config.authIndex || '0',
      projectId: config.projectId,
      captchaToken: config.captchaToken,
      cookies: config.cookies,
      rc,
    };
  }

  async function handleCheckCredits() {
    setErrorMsg(null);
    setCreditsResult(null);
    setAuthLoading(true);
    try {
      const res = await fetch('/api/flow/credits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ auth: parseAuthPayload() }),
      });
      const json = await res.json();
      setRawLog(json);
      if (!json.ok) throw new Error(json.error);
      setCreditsResult(
        `Credits: ${json.data.credits ?? 'N/A'} | Tier: ${json.data.tier ?? json.data.tierCode ?? 'N/A'}`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleCreateProject() {
    setErrorMsg(null);
    setAuthLoading(true);
    try {
      const res = await fetch('/api/flow/create-project', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          auth: parseAuthPayload(),
          displayName: `Flow Studio ${new Date().toLocaleTimeString()}`,
        }),
      });
      const json = await res.json();
      setRawLog(json);
      if (!json.ok) throw new Error(json.error);
      if (json.data?.projectId) {
        updateConfig((c) => ({ ...c, projectId: json.data.projectId }));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setAuthLoading(false);
    }
  }

  function stopPolling() {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    setPolling(false);
  }

  async function pollOnce(mediaIds: string[]) {
    try {
      const res = await fetch('/api/flow/poll-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ auth: parseAuthPayload(), mediaIds }),
      });
      const json = await res.json();
      setRawLog(json);
      if (!json.ok) throw new Error(json.error);
      const items: PollItem[] = json.data ?? [];
      setPollItems(items);
      if (items.length > 0 && items.every((i) => i.done || i.error)) {
        stopPolling();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      stopPolling();
    }
  }

  async function handleGenerateVideo(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    stopPolling();
    setPollItems([]);
    setVideoLoading(true);

    try {
      const res = await fetch('/api/flow/generate-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          auth: parseAuthPayload(),
          mode: videoMode,
          modelApiKey: videoModel,
          aspect: videoAspect,
          prompt: videoPrompt,
          seed: videoSeed || undefined,
          startMediaId: startMediaId || undefined,
          endMediaId: endMediaId || undefined,
        }),
      });
      const json = await res.json();
      setRawLog(json);
      if (!json.ok) throw new Error(json.error);

      const mediaIds: string[] = json.data?.mediaIds ?? [];
      if (mediaIds.length > 0) {
        setPolling(true);
        await pollOnce(mediaIds);
        pollTimerRef.current = setInterval(() => {
          void pollOnce(mediaIds);
        }, 5000);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setVideoLoading(false);
    }
  }

  async function handleGenerateImage(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setImageResult(null);
    setImageLoading(true);

    try {
      const res = await fetch('/api/flow/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          auth: parseAuthPayload(),
          modelApiKey: imageModel,
          aspect: imageAspect,
          prompt: imagePrompt,
          seed: imageSeed || undefined,
        }),
      });
      const json = await res.json();
      setRawLog(json);
      if (!json.ok) throw new Error(json.error);
      setImageResult(json.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setImageLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800 bg-zinc-900/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">
              Flow Studio <span className="text-xs font-normal text-zinc-400">Google Flow API</span>
            </h1>
            <p className="text-xs text-zinc-400">
              Nhập token thủ công từ phiên đăng nhập flow.google.com để tạo video &amp; ảnh
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowConfig((v) => !v)}
            className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium hover:bg-zinc-700"
          >
            {showConfig ? 'Ẩn cấu hình Auth' : 'Hiện cấu hình Auth'}
          </button>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-12">
        {/* Auth & Config Panel */}
        {showConfig && (
          <section className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 lg:col-span-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-200">1. Thông tin xác thực (Manual)</h2>
              <button
                type="button"
                onClick={handleCheckCredits}
                disabled={authLoading}
                className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {authLoading ? 'Đang kiểm tra...' : 'Check Credits'}
              </button>
            </div>

            {creditsResult && (
              <div className="rounded-lg border border-emerald-800 bg-emerald-950/60 px-3 py-2 text-xs text-emerald-300">
                {creditsResult}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs">
                <span className="mb-1 block text-zinc-400">at (SNlM0e) *</span>
                <input
                  type="text"
                  value={config.at}
                  onChange={(e) => updateConfig({ ...config, at: e.target.value })}
                  placeholder="AM-J..."
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                />
              </label>
              <label className="block text-xs">
                <span className="mb-1 block text-zinc-400">bl (cfb2h)</span>
                <input
                  type="text"
                  value={config.bl}
                  onChange={(e) => updateConfig({ ...config, bl: e.target.value })}
                  placeholder="boq_labs..."
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                />
              </label>
              <label className="block text-xs">
                <span className="mb-1 block text-zinc-400">sid (FdrFJe)</span>
                <input
                  type="text"
                  value={config.sid}
                  onChange={(e) => updateConfig({ ...config, sid: e.target.value })}
                  placeholder="-1234567890"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                />
              </label>
              <label className="block text-xs">
                <span className="mb-1 block text-zinc-400">authIndex (/u/N/)</span>
                <input
                  type="text"
                  value={config.authIndex}
                  onChange={(e) => updateConfig({ ...config, authIndex: e.target.value })}
                  placeholder="0"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                />
              </label>
            </div>

            <div className="flex items-end gap-2">
              <label className="block flex-1 text-xs">
                <span className="mb-1 block text-zinc-400">Project ID</span>
                <input
                  type="text"
                  value={config.projectId}
                  onChange={(e) => updateConfig({ ...config, projectId: e.target.value })}
                  placeholder="UUID project trên flow.google.com"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                />
              </label>
              <button
                type="button"
                onClick={handleCreateProject}
                disabled={authLoading}
                className="rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-xs hover:bg-zinc-700 disabled:opacity-50"
              >
                Tạo Project
              </button>
            </div>

            <label className="block text-xs">
              <span className="mb-1 block text-zinc-400">reCAPTCHA Token (grecaptcha.enterprise.execute)</span>
              <textarea
                rows={2}
                value={config.captchaToken}
                onChange={(e) => updateConfig({ ...config, captchaToken: e.target.value })}
                placeholder="03AFcWeA..."
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs focus:border-blue-500 focus:outline-none"
              />
            </label>

            <label className="block text-xs">
              <span className="mb-1 block text-zinc-400">Google Cookies (từ DevTools Network)</span>
              <textarea
                rows={2}
                value={config.cookies}
                onChange={(e) => updateConfig({ ...config, cookies: e.target.value })}
                placeholder="SID=...; HSID=...; SSID=..."
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs focus:border-blue-500 focus:outline-none"
              />
            </label>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="text-zinc-400">Remote Config (rc JSON — chứa RPC IDs)</span>
                <button
                  type="button"
                  onClick={() =>
                    updateConfig({ ...config, rcText: JSON.stringify(DEFAULT_RC_CONFIG, null, 2) })
                  }
                  className="text-blue-400 hover:underline"
                >
                  Reset mặc định
                </button>
              </div>
              <textarea
                rows={8}
                value={config.rcText}
                onChange={(e) => updateConfig({ ...config, rcText: e.target.value })}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-[11px] leading-relaxed focus:border-blue-500 focus:outline-none"
              />
            </div>
          </section>
        )}

        {/* Studio Panel */}
        <section className={`space-y-5 ${showConfig ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
          <div className="flex gap-2 border-b border-zinc-800 pb-2">
            <button
              type="button"
              onClick={() => setTab('video')}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium ${
                tab === 'video'
                  ? 'bg-blue-600 text-white'
                  : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Tạo Video (Veo)
            </button>
            <button
              type="button"
              onClick={() => setTab('image')}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium ${
                tab === 'image'
                  ? 'bg-blue-600 text-white'
                  : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Tạo Ảnh
            </button>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-red-800 bg-red-950/60 px-4 py-3 text-xs text-red-300">
              <strong>Lỗi:</strong> {errorMsg}
            </div>
          )}

          {tab === 'video' ? (
            <form
              onSubmit={handleGenerateVideo}
              className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4"
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-xs">
                  <span className="mb-1 block text-zinc-400">Chế độ</span>
                  <select
                    value={videoMode}
                    onChange={(e) => setVideoMode(e.target.value as 't2v' | 'i2v' | 'first_last')}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs"
                  >
                    <option value="t2v">Text to Video (t2v)</option>
                    <option value="i2v">Image to Video (i2v)</option>
                    <option value="first_last">First + Last Frame</option>
                  </select>
                </label>

                <label className="block text-xs">
                  <span className="mb-1 block text-zinc-400">Tỉ lệ khung hình</span>
                  <select
                    value={videoAspect}
                    onChange={(e) => setVideoAspect(e.target.value as 'landscape' | 'portrait')}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs"
                  >
                    <option value="landscape">Landscape (Ngang)</option>
                    <option value="portrait">Portrait (Dọc)</option>
                  </select>
                </label>

                <label className="block text-xs">
                  <span className="mb-1 block text-zinc-400">Seed (tuỳ chọn)</span>
                  <input
                    type="number"
                    value={videoSeed}
                    onChange={(e) => setVideoSeed(e.target.value)}
                    placeholder="Random"
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="mb-1 block text-zinc-400">Chọn nhanh Model</span>
                  <select
                    value={VIDEO_MODELS.some((m) => m.value === videoModel) ? videoModel : ''}
                    onChange={(e) => e.target.value && setVideoModel(e.target.value)}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs"
                  >
                    {VIDEO_MODELS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                    <option value="">-- Nhập tay bên cạnh --</option>
                  </select>
                </label>

                <label className="block text-xs">
                  <span className="mb-1 block text-zinc-400">Model API Key</span>
                  <input
                    type="text"
                    value={videoModel}
                    onChange={(e) => setVideoModel(e.target.value)}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs"
                  />
                </label>
              </div>

              {(videoMode === 'i2v' || videoMode === 'first_last') && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs">
                    <span className="mb-1 block text-zinc-400">Start Media ID *</span>
                    <input
                      type="text"
                      value={startMediaId}
                      onChange={(e) => setStartMediaId(e.target.value)}
                      placeholder="Media ID ảnh đầu"
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs"
                    />
                  </label>
                  {videoMode === 'first_last' && (
                    <label className="block text-xs">
                      <span className="mb-1 block text-zinc-400">End Media ID *</span>
                      <input
                        type="text"
                        value={endMediaId}
                        onChange={(e) => setEndMediaId(e.target.value)}
                        placeholder="Media ID ảnh cuối"
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs"
                      />
                    </label>
                  )}
                </div>
              )}

              <label className="block text-xs">
                <span className="mb-1 block text-zinc-400">Prompt mô tả video *</span>
                <textarea
                  rows={3}
                  value={videoPrompt}
                  onChange={(e) => setVideoPrompt(e.target.value)}
                  placeholder="A cinematic drone shot over a mountain lake at golden hour..."
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </label>

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={videoLoading}
                  className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  {videoLoading ? 'Đang gửi...' : 'Tạo Video'}
                </button>
                {polling && (
                  <button
                    type="button"
                    onClick={stopPolling}
                    className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs hover:bg-zinc-700"
                  >
                    Dừng polling
                  </button>
                )}
              </div>

              {pollItems.length > 0 && (
                <div className="space-y-3 border-t border-zinc-800 pt-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Kết quả Video {polling ? '(Đang xử lý...)' : ''}
                  </h3>
                  {pollItems.map((item) => (
                    <div
                      key={item.mediaId}
                      className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-zinc-300">{item.mediaId}</span>
                        <span
                          className={`rounded px-2 py-0.5 font-medium ${
                            item.error
                              ? 'bg-red-900/60 text-red-300'
                              : item.done
                                ? 'bg-emerald-900/60 text-emerald-300'
                                : 'bg-amber-900/60 text-amber-300'
                          }`}
                        >
                          {item.error ? `Lỗi: ${item.errorMessage || item.error}` : item.status}
                        </span>
                      </div>
                      {item.media?.videoUrl && (
                        <div className="space-y-2">
                          <video
                            src={item.media.videoUrl}
                            poster={item.media.thumbUrl}
                            controls
                            className="max-h-80 w-full rounded-lg bg-black"
                          />
                          <a
                            href={item.media.videoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block text-blue-400 hover:underline"
                          >
                            Mở / Tải video (.mp4)
                          </a>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </form>
          ) : (
            <form
              onSubmit={handleGenerateImage}
              className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4"
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-xs">
                  <span className="mb-1 block text-zinc-400">Chọn nhanh Model</span>
                  <select
                    value={IMAGE_MODELS.some((m) => m.value === imageModel) ? imageModel : ''}
                    onChange={(e) => e.target.value && setImageModel(e.target.value)}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs"
                  >
                    {IMAGE_MODELS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                    <option value="">-- Nhập tay bên cạnh --</option>
                  </select>
                </label>

                <label className="block text-xs">
                  <span className="mb-1 block text-zinc-400">Model API Key</span>
                  <input
                    type="text"
                    value={imageModel}
                    onChange={(e) => setImageModel(e.target.value)}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs"
                  />
                </label>

                <label className="block text-xs">
                  <span className="mb-1 block text-zinc-400">Tỉ lệ</span>
                  <select
                    value={imageAspect}
                    onChange={(e) => setImageAspect(e.target.value)}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs"
                  >
                    <option value="16:9">16:9</option>
                    <option value="9:16">9:16</option>
                    <option value="1:1">1:1</option>
                    <option value="4:3">4:3</option>
                    <option value="3:4">3:4</option>
                  </select>
                </label>
              </div>

              <label className="block text-xs">
                <span className="mb-1 block text-zinc-400">Seed (tuỳ chọn)</span>
                <input
                  type="number"
                  value={imageSeed}
                  onChange={(e) => setImageSeed(e.target.value)}
                  placeholder="Random"
                  className="w-48 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs"
                />
              </label>

              <label className="block text-xs">
                <span className="mb-1 block text-zinc-400">Prompt mô tả ảnh *</span>
                <textarea
                  rows={3}
                  value={imagePrompt}
                  onChange={(e) => setImagePrompt(e.target.value)}
                  placeholder="A futuristic neon street in Tokyo at night, cinematic lighting..."
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </label>

              <button
                type="submit"
                disabled={imageLoading}
                className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
              >
                {imageLoading ? 'Đang tạo ảnh...' : 'Tạo Ảnh'}
              </button>

              {imageResult?.url && (
                <div className="space-y-2 border-t border-zinc-800 pt-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageResult.url}
                    alt="Generated result"
                    className="max-h-96 rounded-lg border border-zinc-800"
                  />
                  <div className="flex items-center gap-4 text-xs text-zinc-400">
                    <span>Media ID: {imageResult.mediaId}</span>
                    <a
                      href={imageResult.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-400 hover:underline"
                    >
                      Mở / Tải ảnh gốc
                    </a>
                  </div>
                </div>
              )}
            </form>
          )}

          {rawLog !== null && (
            <details className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3 text-xs">
              <summary className="cursor-pointer font-medium text-zinc-400 hover:text-zinc-200">
                Raw API Response (Debug)
              </summary>
              <pre className="mt-2 max-h-60 overflow-auto rounded bg-zinc-950 p-2 font-mono text-[11px] text-zinc-300">
                {JSON.stringify(rawLog, null, 2)}
              </pre>
            </details>
          )}
        </section>
      </main>
    </div>
  );
}
