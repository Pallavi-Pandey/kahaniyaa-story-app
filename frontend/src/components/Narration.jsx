import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Square, Volume2 } from 'lucide-react';
import AudioPlayer from './AudioPlayer';
import LoadingSpinner from './LoadingSpinner';
import { errorMessage, getHealth, ttsAPI } from '../services/api';
import { languageOf, paragraphsOf } from '../lib/story';

const synth = window.speechSynthesis;

const EMOTIONS = { cheerful: 'happy', funny: 'happy', exciting: 'excited', adventurous: 'excited' };

// Browsers cut off long passages, so read a sentence or two at a time
const chunksOf = (story) =>
  [story.title, ...paragraphsOf(story)].flatMap((text) => text.match(/[^.!?।]+[.!?।]*["'”’]*\s*/g) || [text]);

const findVoice = (language) => {
  const voices = synth.getVoices().filter((v) => v.lang.toLowerCase().replace('_', '-').split('-')[0] === language);
  return voices.find((v) => v.lang.replace('_', '-') === languageOf(language).locale) || voices[0];
};

// Reads with the free voices built into the browser, or with Azure if the server has a key for it
const Narration = ({ story }) => {
  const [azureVoices, setAzureVoices] = useState([]);
  const [azureVoice, setAzureVoice] = useState('');
  const [deviceVoice, setDeviceVoice] = useState(null);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState('idle'); // idle, loading, playing, paused
  const [audio, setAudio] = useState(null);
  const [error, setError] = useState('');
  const run = useRef(0); // Changes whenever reading stops, so that old callbacks are ignored

  useEffect(() => {
    let active = true;
    const update = () => setDeviceVoice(findVoice(story.language) || null);
    const load = async () => {
      try {
        const health = await getHealth();
        if (health.services?.tts?.configured) {
          const voices = await ttsAPI.voices(story.language);
          if (active) {
            setAzureVoices(voices);
            setAzureVoice(voices[0]?.id || '');
          }
        }
      } catch {
        // Use the device voice
      }
      if (active) setReady(true);
    };
    load();
    if (synth) {
      update();
      synth.addEventListener?.('voiceschanged', update);
    }
    return () => {
      active = false;
      run.current += 1;
      synth?.removeEventListener?.('voiceschanged', update);
      synth?.cancel();
    };
  }, [story.language]);

  const stop = () => {
    run.current += 1;
    synth?.cancel();
    setStatus('idle');
  };

  const readAloud = () => {
    if (!deviceVoice) {
      setError(`This device has no ${languageOf(story.language).name} voice. You can add one in its text-to-speech settings.`);
      return;
    }
    synth.cancel();
    const id = (run.current += 1);
    const chunks = chunksOf(story);
    const next = (index) => {
      if (run.current !== id) return;
      if (index === chunks.length) {
        setStatus('idle');
        return;
      }
      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      utterance.voice = deviceVoice;
      utterance.lang = deviceVoice.lang;
      utterance.rate = 0.9;
      utterance.onend = () => next(index + 1);
      utterance.onerror = () => {
        if (run.current !== id) return;
        setStatus('idle');
        setError("The story couldn't be read aloud. Please try again.");
      };
      synth.speak(utterance);
    };
    setStatus('playing');
    next(0);
  };

  const listen = async () => {
    setError('');
    if (!azureVoice) {
      readAloud();
      return;
    }
    setStatus('loading');
    const id = run.current;
    try {
      const result = await ttsAPI.generate({
        text: `${story.title}.\n\n${story.content}`,
        language: story.language,
        voice_preset: azureVoice,
        emotion: EMOTIONS[story.tone] || 'neutral',
      });
      if (run.current === id) setAudio(result.audio_data);
    } catch (err) {
      if (run.current === id) setError(errorMessage(err));
    }
    if (run.current === id) setStatus('idle');
  };

  const togglePause = () => {
    if (status === 'playing') {
      synth.pause();
      setStatus('paused');
    } else {
      synth.resume();
      setStatus('playing');
    }
  };

  if (audio) return <AudioPlayer audioData={audio} title={story.title} />;

  const reading = status === 'playing' || status === 'paused';

  return (
    <section aria-label="Listen" className="mb-6">
      <div className="flex flex-wrap items-center gap-2">
        {reading ? (
          <>
            <button className="btn-primary h-12 px-5" onClick={togglePause}>
              {status === 'playing' ? <Pause className="mr-2 h-5 w-5" aria-hidden="true" /> : <Play className="mr-2 h-5 w-5" aria-hidden="true" />}
              {status === 'playing' ? 'Pause' : 'Continue'}
            </button>
            <button className="btn-outline h-12 px-5" onClick={stop}>
              <Square className="mr-2 h-4 w-4" aria-hidden="true" />
              Stop
            </button>
          </>
        ) : (
          <button className="btn-primary h-12 px-5" onClick={listen} disabled={!ready || status === 'loading'}>
            {status === 'loading' ? (
              <LoadingSpinner text="Recording the story…" />
            ) : (
              <>
                <Volume2 className="mr-2 h-5 w-5" aria-hidden="true" />
                Listen
              </>
            )}
          </button>
        )}
        {azureVoices.length > 1 && !reading && (
          <select
            className="input w-auto"
            aria-label="Voice"
            value={azureVoice}
            disabled={status === 'loading'}
            onChange={(e) => setAzureVoice(e.target.value)}
          >
            {azureVoices.map((voice) => (
              <option key={voice.id} value={voice.id}>{voice.name} ({voice.gender})</option>
            ))}
          </select>
        )}
      </div>
      {error && <p role="alert" className="alert mt-3">{error}</p>}
    </section>
  );
};

export default Narration;
