import { Pause, Play, Square, Volume2 } from 'lucide-react';
import LoadingSpinner from './LoadingSpinner';

// The same buttons for every story, whether it is a recording or read by the browser.
// The status is idle, loading, playing or paused.
const ListenButtons = ({ status, disabled, loadingText = 'Recording the story…', onListen, onTogglePause, onStop }) => {
  if (status === 'playing' || status === 'paused') {
    const Icon = status === 'playing' ? Pause : Play;
    return (
      <>
        <button className="btn-primary h-12 px-5" onClick={onTogglePause}>
          <Icon className="mr-2 h-5 w-5" aria-hidden="true" />
          {status === 'playing' ? 'Pause' : 'Continue'}
        </button>
        <button className="btn-outline h-12 px-5" onClick={onStop}>
          <Square className="mr-2 h-4 w-4" aria-hidden="true" />
          Stop
        </button>
      </>
    );
  }
  return (
    <button className="btn-primary h-12 px-5" onClick={onListen} disabled={disabled || status === 'loading'}>
      {status === 'loading' ? (
        <LoadingSpinner text={loadingText} />
      ) : (
        <>
          <Volume2 className="mr-2 h-5 w-5" aria-hidden="true" />
          Listen
        </>
      )}
    </button>
  );
};

export default ListenButtons;
