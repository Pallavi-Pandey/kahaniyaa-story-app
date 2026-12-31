import { useRef, useState } from 'react';
import ListenButtons from './ListenButtons';

// Plays a story that was recorded in advance
const Recording = ({ src }) => {
  const audio = useRef(null);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');

  const play = async () => {
    setError('');
    if (status === 'idle') setStatus('loading');
    try {
      if (audio.current.error) audio.current.load(); // Try again after a lost connection
      await audio.current.play();
    } catch (err) {
      if (err.name === 'AbortError') return; // Stopped before it began
      setStatus('idle');
      setError("The recording couldn't be played. Please try again.");
    }
  };

  const stop = () => {
    audio.current.pause();
    audio.current.currentTime = 0;
    setStatus('idle');
  };

  return (
    <section aria-label="Listen" className="mb-6">
      <audio
        ref={audio}
        src={src}
        preload="none"
        onPlaying={() => setStatus('playing')}
        onPause={() => setStatus((now) => (now === 'playing' ? 'paused' : now))}
        onEnded={() => setStatus('idle')}
      />
      <div className="flex flex-wrap items-center gap-2">
        <ListenButtons
          status={status}
          loadingText="Loading…"
          onListen={play}
          onTogglePause={() => (status === 'playing' ? audio.current.pause() : play())}
          onStop={stop}
        />
      </div>
      {error && <p role="alert" className="alert mt-3">{error}</p>}
    </section>
  );
};

export default Recording;
