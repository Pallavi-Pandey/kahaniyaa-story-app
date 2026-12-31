import { Download } from 'lucide-react';

const AudioPlayer = ({ audioData, title }) => {
  const src = `data:audio/mpeg;base64,${audioData}`;
  return (
    <div className="mb-6 flex items-center gap-2">
      <audio controls autoPlay src={src} className="min-w-0 flex-1" aria-label={`Narration of ${title}`} />
      <a href={src} download={`${title.replace(/[\\/:*?"<>|]/g, '')}.mp3`} className="btn-outline h-11 w-11" aria-label="Download audio">
        <Download className="h-5 w-5" aria-hidden="true" />
      </a>
    </div>
  );
};

export default AudioPlayer;
