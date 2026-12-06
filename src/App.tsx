import React, {useEffect, useState} from 'react';
import {BottomNav, DesktopSidebar} from './components/BottomNav';
import {FullPlayerModal} from './components/FullPlayerModal';
import {MiniPlayer} from './components/MiniPlayer';
import {PlaylistPickerModal} from './components/PlaylistPickerModal';
import {SpotifyImportModal} from './components/SpotifyImportModal';
import {LibraryProvider} from './context/LibraryContext';
import {PlayerProvider} from './context/PlayerContext';
import {HomePage} from './pages/HomePage';
import {LibraryPage} from './pages/LibraryPage';
import {SearchPage} from './pages/SearchPage';
import {SettingsPage} from './pages/SettingsPage';
import {handleSpotifyRedirectOnLoad} from './services/spotifyImport';
import {NavTab, Track} from './types/music';

const GreenroomShell: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(
    null
  );
  const [playerExpanded, setPlayerExpanded] = useState(false);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);
  const [spotifyModalOpen, setSpotifyModalOpen] = useState(false);
  const [spotifyReturnUrl, setSpotifyReturnUrl] = useState('');

  useEffect(() => {
    void handleSpotifyRedirectOnLoad().then((res) => {
      if (res.connected) {
        setSpotifyReturnUrl(res.returnPlaylistUrl || '');
        setSpotifyModalOpen(true);
      }
    });
  }, []);

  return (
    <div className="min-h-dvh flex flex-col md:flex-row bg-[radial-gradient(circle_at_50%_-10%,rgba(16,185,129,0.12),transparent_45%),#080A09] text-[#F3F7F4]">
      <DesktopSidebar
        activeTab={activeTab}
        onSelect={setActiveTab}
        onOpenSpotifyImport={() => setSpotifyModalOpen(true)}
      />

      <main className="flex-1 min-w-0 min-h-dvh overflow-y-auto">
        {activeTab === 'home' && (
          <HomePage
            onAddToPlaylist={(t) => setPickerTrack(t)}
            onOpenSpotifyImport={() => setSpotifyModalOpen(true)}
          />
        )}

        {activeTab === 'search' && (
          <SearchPage onAddToPlaylist={(t) => setPickerTrack(t)} />
        )}

        {activeTab === 'library' && (
          <LibraryPage
            selectedPlaylistId={selectedPlaylistId}
            onSelectPlaylist={setSelectedPlaylistId}
            onAddToPlaylist={(t) => setPickerTrack(t)}
            onOpenSpotifyImport={() => setSpotifyModalOpen(true)}
          />
        )}

        {activeTab === 'settings' && <SettingsPage />}
      </main>

      {/* Fixed mobile bottom chrome / desktop bottom player bar */}
      <div className="fixed bottom-0 left-0 right-0 md:left-60 z-30 pointer-events-none">
        <div className="pointer-events-auto">
          <MiniPlayer onExpand={() => setPlayerExpanded(true)} />
          <BottomNav activeTab={activeTab} onSelect={setActiveTab} />
        </div>
      </div>

      {playerExpanded && (
        <FullPlayerModal
          onClose={() => setPlayerExpanded(false)}
          onAddToPlaylist={(t) => setPickerTrack(t)}
        />
      )}

      {pickerTrack && (
        <PlaylistPickerModal
          track={pickerTrack}
          onClose={() => setPickerTrack(null)}
        />
      )}

      {spotifyModalOpen && (
        <SpotifyImportModal
          initialPlaylistUrl={spotifyReturnUrl}
          onClose={() => setSpotifyModalOpen(false)}
          onImported={(playlistId) => {
            setSpotifyModalOpen(false);
            setSelectedPlaylistId(playlistId);
            setActiveTab('library');
          }}
        />
      )}
    </div>
  );
};

export const App: React.FC = () => (
  <LibraryProvider>
    <PlayerProvider>
      <GreenroomShell />
    </PlayerProvider>
  </LibraryProvider>
);

export default App;
