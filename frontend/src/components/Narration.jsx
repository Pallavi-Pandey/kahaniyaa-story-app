import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Square, Volume2 } from 'lucide-react';
import AudioPlayer from './AudioPlayer';
import LoadingSpinner from './LoadingSpinner';
import { authAPI, errorMessage, getHealth, ttsAPI } from '../services/api';
import { performanceOf, recordingOf } from '../lib/delivery';
import { languageOf } from '../lib/story';

const synth = window.speechSynthesis;

// Voices with these names sound much more human than the basic ones
const isNatural = (v) => /natural|neural|premium|enhanced/i.test(`${v.name} ${v.voiceURI}`);

// The voices for a language, best first
const findVoices = (language) => {
  const local = (v) => v.lang.replace('_', '-') === languageOf(language).locale;
  return synth
    .getVoices()
    .filter((v) => v.lang.toLowerCase().replace('_', '-').split('-')[0] === language)
    .sort((a, b) => isNatural(b) - isNatural(a) || local(b) - local(a));
};

// Sometimes the browser reads with an English voice instead of the one we chose. That voice skips
// Hindi and Tamil words and only says the punctuation, so it finishes much too soon.
// Working voices read about 12 characters a second.
const skippedWords = (text, ms) => text.trim().length >= 15 && text.trim().length / (ms / 1000) > 22;

// Reads with the free voices built into the browser, or with Azure if the server has a key for it
const Narration = ({ story }) => {
  const [azureVoices, setAzureVoices] = useState([]);
  const [azureVoice, setAzureVoice] = useState('');
  const [deviceVoices, setDeviceVoices] = useState([]);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState('idle'); // idle, loading, playing, paused
  const [audio, setAudio] = useState(null);
  const [error, setError] = useState('');
  const run = useRef(0); // Changes whenever reading stops, so that old callbacks are ignored
  const paused = useRef(false);
  const waiting = useRef(null); // The next sentence, if we paused in the silence before it

  useEffect(() => {
    let active = true;
    const update = () => setDeviceVoices(findVoices(story.language));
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
    synth?.resume(); // Otherwise a paused browser stays silent the next time
    setStatus('idle');
  };

  const readAloud = () => {
    if (!deviceVoices.length) {
      setError(`This device has no ${languageOf(story.language).name} voice. You can add one in its text-to-speech settings.`);
      return;
    }
    synth.cancel();
    const id = (run.current += 1);
    paused.current = false;
    waiting.current = null;
    const parts = performanceOf(story);
    let voiceIndex = 0;
    const next = (index) => {
      if (run.current !== id) return;
      if (index === parts.length) {
        setStatus('idle');
        return;
      }
      if (paused.current) {
        waiting.current = () => next(index);
        return;
      }
      const { text, rate, pitch, pause } = parts[index];
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = deviceVoices[voiceIndex];
      utterance.lang = deviceVoices[voiceIndex].lang;
      utterance.rate = rate;
      utterance.pitch = pitch;
      let startedAt;
      utterance.onstart = () => {
        startedAt = performance.now();
      };
      utterance.onend = () => {
        if (run.current !== id) return;
        if (story.language === 'en' || !startedAt || !skippedWords(text, performance.now() - startedAt)) {
          setTimeout(() => next(index + 1), pause);
          return;
        }
        voiceIndex += 1;
        if (voiceIndex < deviceVoices.length) {
          next(index); // Read this part again with another voice
          return;
        }
        setStatus('idle');
        setError(`The ${languageOf(story.language).name} voice isn't working right now. Close and reopen your browser, then try again.`);
      };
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
      await authAPI.ensureSession(); // The examples can be opened without one
      const result = await ttsAPI.generate({
        language: story.language,
        voice_preset: azureVoice,
        emotion: story.tone,
        parts: recordingOf(story),
      });
      if (run.current === id) setAudio(result.audio_data);
    } catch (err) {
      if (run.current !== id) return;
      if (deviceVoices.length) {
        readAloud(); // For example when the free recordings have run out
        return;
      }
      setError(errorMessage(err));
    }
    if (run.current === id) setStatus('idle');
  };

  const togglePause = () => {
    if (status === 'playing') {
      paused.current = true;
      synth.pause();
      setStatus('paused');
    } else {
      paused.current = false;
      synth.resume();
      setStatus('playing');
      const continueReading = waiting.current;
      waiting.current = null;
      continueReading?.();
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
