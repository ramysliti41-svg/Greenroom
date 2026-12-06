import React, {useEffect, useRef, useState} from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  HardDrive,
  Info,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import {PWAInstallButton} from '../components/PWAInstallButton';
import {useLibrary} from '../context/LibraryContext';
import {audiusApi} from '../services/audius';
import {getSpotifyRedirectUri} from '../services/spotifyImport';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export const SettingsPage: React.FC = () => {
  const {
    settings,
    storageStats,
    updateSettings,
    refreshStorageStats,
    clearCache,
    exportLibrary,
    importLibrary,
  } = useLibrary();

  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const [audiusBaseUrl, setAudiusBaseUrl] = useState(settings.audiusBaseUrl);
  const [audiusApiKey, setAudiusApiKey] = useState(settings.audiusApiKey);
  const [spotifyClientId, setSpotifyClientId] = useState(
    settings.spotifyClientId
  );
  const [status, setStatus] = useState<string | null>(null);
  const [testingHost, setTestingHost] = useState(false);

  useEffect(() => {
    void refreshStorageStats();
  }, [refreshStorageStats]);

  useEffect(() => {
    setAudiusBaseUrl(settings.audiusBaseUrl);
    setAudiusApiKey(settings.audiusApiKey);
    setSpotifyClientId(settings.spotifyClientId);
  }, [settings]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({
      audiusBaseUrl: audiusBaseUrl.trim() || 'https://api.audius.co/v1',
      audiusApiKey: audiusApiKey.trim(),
      spotifyClientId: spotifyClientId.trim(),
    });
    setStatus('Settings saved locally on this device.');
  };

  const handlePickFastestHost = async () => {
    setTestingHost(true);
    try {
      const hosts = await audiusApi.discoverHealthyHosts();
      if (hosts.length > 0) {
        const chosen = `${hosts[0].replace(/\/+$/, '')}/v1`;
        setAudiusBaseUrl(chosen);
        await updateSettings({audiusBaseUrl: chosen});
        setStatus(`Switched Audius Discovery endpoint to ${chosen}`);
      } else {
        setStatus('Using default https://api.audius.co/v1.');
      }
    } catch {
      setStatus('Could not query Audius host list; keeping current endpoint.');
    } finally {
      setTestingHost(false);
    }
  };

  const handleExport = async () => {
    const json = await exportLibrary();
    const blob = new Blob([json], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `greenroom-playlists-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus('Exported playlists and track metadata as JSON.');
  };

  const handleImportBackup = async (file: File) => {
    try {
      const raw = await file.text();
      const res = await importLibrary(raw);
      setStatus(
        `Imported ${res.playlistsAdded} playlists and ${res.tracksAdded} track records.`
      );
    } catch (err) {
      setStatus(
        err instanceof Error ? err.message : 'Failed to import backup JSON.'
      );
    }
  };

  const redirectUri = getSpotifyRedirectUri();

  return (
    <div className="px-4 md:px-8 pt-safe pt-4 pb-36 md:pb-28 max-w-4xl mx-auto w-full">
      <header className="mb-5">
        <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-[#F3F7F4]">
          Settings
        </h1>
      </header>

      {status && (
        <div className="mb-4 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-xs flex items-center gap-2.5">
          <Check size={16} className="shrink-0 text-emerald-400" />
          <span className="flex-1">{status}</span>
          <button
            type="button"
            onClick={() => setStatus(null)}
            className="font-semibold text-emerald-300 shrink-0"
          >
            OK
          </button>
        </div>
      )}

      <div className="mb-6">
        <PWAInstallButton variant="card" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* API Configuration */}
        <section>
          <h2 className="font-display text-base font-semibold text-[#F3F7F4] mb-3">
            API Configuration
          </h2>
          <form
            onSubmit={handleSaveConfig}
            className="p-4 rounded-2xl bg-[#121714] border border-white/[0.07] space-y-4"
          >
            <div>
              <label className="block text-xs text-[#98A69E] mb-1.5">
                Audius REST Endpoint
              </label>
              <div className="flex gap-2">
                <input
                  className="flex-1 min-h-[44px] rounded-xl bg-[#0A0D0B] border border-white/[0.08] px-3.5 text-sm outline-none focus:border-emerald-500"
                  value={audiusBaseUrl}
                  onChange={(e) => setAudiusBaseUrl(e.target.value)}
                  placeholder="https://api.audius.co/v1"
                />
                <button
                  type="button"
                  disabled={testingHost}
                  onClick={() => void handlePickFastestHost()}
                  title="Discover healthy Audius node"
                  aria-label="Discover healthy Audius node"
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-[#18201B] border border-white/[0.08] flex items-center justify-center text-[#D1DBD5]"
                >
                  <RefreshCw
                    size={16}
                    className={testingHost ? 'animate-spin' : ''}
                  />
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#98A69E] mb-1.5">
                Audius Public API Key (Optional)
              </label>
              <input
                className="w-full min-h-[44px] rounded-xl bg-[#0A0D0B] border border-white/[0.08] px-3.5 text-sm outline-none focus:border-emerald-500"
                value={audiusApiKey}
                onChange={(e) => setAudiusApiKey(e.target.value)}
                placeholder="Optional public read-only key"
              />
            </div>

            <div>
              <label className="block text-xs text-[#98A69E] mb-1.5">
                Spotify Public Client ID (Optional for PKCE URL Import)
              </label>
              <input
                className="w-full min-h-[44px] rounded-xl bg-[#0A0D0B] border border-white/[0.08] px-3.5 text-sm outline-none focus:border-emerald-500"
                value={spotifyClientId}
                onChange={(e) => setSpotifyClientId(e.target.value)}
                placeholder="Spotify App Client ID (no client secret)"
              />
              <div className="text-[11.5px] text-[#7D8C83] mt-2 leading-relaxed">
                Public PKCE Client IDs only — never put private secrets in the
                frontend. Register this Redirect URI in your Spotify app:
                <div className="mt-1 flex items-center gap-2">
                  <code className="flex-1 truncate px-2 py-1 rounded bg-[#0A0D0B] text-emerald-300 text-[11px]">
                    {redirectUri}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(redirectUri);
                      setStatus('Copied Spotify Redirect URI.');
                    }}
                    aria-label="Copy redirect URI"
                    className="min-w-[36px] min-h-[36px] rounded-lg bg-[#18201B] flex items-center justify-center text-[#98A69E] hover:text-white"
                  >
                    <Copy size={14} />
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-emerald-400 text-[#04140D] font-semibold text-sm hover:bg-emerald-300 transition-colors"
            >
              Save Configuration
            </button>
          </form>
        </section>

        <div className="space-y-6">
          {/* Storage Usage */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-semibold text-[#F3F7F4]">
                Storage Usage
              </h2>
              <HardDrive size={16} className="text-emerald-400" />
            </div>
            <div className="p-4 rounded-2xl bg-[#121714] border border-white/[0.07] space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-[#98A69E]">Offline audio stored</span>
                <strong className="font-mono-num">
                  {formatBytes(storageStats?.offlineAudioBytes || 0)}
                </strong>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-[#98A69E]">
                  Offline tracks / Local files
                </span>
                <strong className="font-mono-num">
                  {storageStats?.offlineTrackCount || 0} (
                  {storageStats?.localTrackCount || 0} local)
                </strong>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-[#98A69E]">Cached metadata records</span>
                <strong className="font-mono-num">
                  {storageStats?.cachedMetadataCount || 0}
                </strong>
              </div>
              {storageStats && storageStats.quotaBytes > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-[#98A69E]">Browser quota</span>
                  <strong className="font-mono-num">
                    {formatBytes(storageStats.usedBytes)} /{' '}
                    {formatBytes(storageStats.quotaBytes)}
                  </strong>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={async () => {
                    await clearCache(false);
                    setStatus(
                      'Cleared Audius metadata & cached downloads. Local files kept.'
                    );
                  }}
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#18201B] border border-white/[0.08] text-xs font-semibold text-[#D1DBD5] flex items-center justify-center gap-1.5"
                >
                  <Trash2 size={14} />
                  <span>Clear Stream Cache</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await clearCache(true);
                    setStatus('Cleared all cached tracks and local audio blobs.');
                  }}
                  className="min-h-[44px] px-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs font-semibold text-red-300"
                >
                  Clear All Audio
                </button>
              </div>
            </div>
          </section>

          {/* Playlist Data Backup */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-semibold text-[#F3F7F4]">
                Playlist Data Backup
              </h2>
              <Database size={16} className="text-emerald-400" />
            </div>
            <div className="p-4 rounded-2xl bg-[#121714] border border-white/[0.07] flex gap-2.5">
              <button
                type="button"
                onClick={() => void handleExport()}
                className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#18201B] border border-white/[0.08] text-xs font-semibold text-[#F3F7F4] flex items-center justify-center gap-2"
              >
                <Download size={15} />
                <span>Export JSON</span>
              </button>

              <input
                ref={backupInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImportBackup(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#18201B] border border-white/[0.08] text-xs font-semibold text-[#F3F7F4] flex items-center justify-center gap-2"
              >
                <Upload size={15} />
                <span>Import JSON</span>
              </button>
            </div>
          </section>

          {/* About & Credits */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-semibold text-[#F3F7F4]">
                About Greenroom
              </h2>
              <Info size={16} className="text-emerald-400" />
            </div>
            <div className="p-4 rounded-2xl bg-[#121714] border border-white/[0.07] text-xs text-[#98A69E] leading-relaxed space-y-2">
              <div className="text-sm font-semibold text-[#F3F7F4]">
                Greenroom PWA · Version 1.0.0
              </div>
              <p>
                Designed for iPhone Safari Add to Home Screen with local
                IndexedDB persistence, zero ads, and zero tracking.
              </p>
              <p>
                Streaming and discovery powered by the official{' '}
                <strong className="text-[#F3F7F4]">Audius API v1</strong>.
                Spotify playlist import uses read-only OAuth PKCE or
                user-exported CSV files.
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
