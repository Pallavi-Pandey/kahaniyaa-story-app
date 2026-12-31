import { useState } from 'react';
import { ArrowLeft, Check, Copy, Trash2 } from 'lucide-react';
import Narration from './Narration';
import { errorMessage } from '../services/api';
import { capitalize, languageOf, paragraphsOf, readSaved, readingMinutes, save } from '../lib/story';

const SIZES = ['text-lg', 'text-xl', 'text-2xl', 'text-3xl'];

// Without onDelete, this is one of the built-in stories
const StoryDisplay = ({ story, onDelete }) => {
  const [size, setSize] = useState(() => {
    const saved = readSaved('kahaniyaa.textSize', 1);
    return SIZES[saved] ? saved : 1;
  });
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const changeSize = (next) => {
    setSize(next);
    save('kahaniyaa.textSize', next);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${story.title}\n\n${story.content}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Your browser didn't allow copying. Select the text and copy it instead.");
    }
  };

  const remove = async () => {
    setDeleting(true);
    setError('');
    try {
      await onDelete(story.id);
    } catch (err) {
      setError(errorMessage(err));
      setDeleting(false);
      setConfirming(false);
    }
  };

  return (
    <article className="mx-auto max-w-2xl">
      <a href="#/" className="mb-6 inline-flex items-center gap-1 rounded py-2 text-primary-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {onDelete ? 'All stories' : 'Back'}
      </a>

      <h1 lang={story.language} className="mb-3 text-3xl font-bold leading-snug sm:text-4xl">{story.title}</h1>
      <p className="mb-6 text-gray-600">
        {!onDelete && <><span lang={story.language}>{story.origin || 'Example'}</span> · </>}{languageOf(story.language).name} · {capitalize(story.tone)} · {readingMinutes(story)} min read
      </p>

      {story.audio ? (
        <audio controls preload="none" src={story.audio} className="mb-6 w-full" aria-label={`Listen to ${story.title}`} />
      ) : (
        <Narration story={story} />
      )}

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <button className="btn-outline h-11 w-11" aria-label="Smaller text" disabled={size === 0} onClick={() => changeSize(size - 1)}>
          A−
        </button>
        <button className="btn-outline h-11 w-11 text-lg" aria-label="Larger text" disabled={size === SIZES.length - 1} onClick={() => changeSize(size + 1)}>
          A+
        </button>
        <button className="btn-outline h-11 px-4" onClick={copy}>
          {copied ? <Check className="mr-2 h-4 w-4" aria-hidden="true" /> : <Copy className="mr-2 h-4 w-4" aria-hidden="true" />}
          <span aria-live="polite">{copied ? 'Copied' : 'Copy story'}</span>
        </button>
        {onDelete && (confirming ? (
          <span className="flex flex-wrap items-center gap-2 sm:ml-auto">
            <span className="text-sm">Delete for good?</span>
            <button className="btn h-11 bg-red-700 px-4 text-white hover:bg-red-800" disabled={deleting} onClick={remove}>
              {deleting ? 'Deleting…' : 'Delete'}
            </button>
            <button className="btn-outline h-11 px-4" autoFocus disabled={deleting} onClick={() => setConfirming(false)}>Keep</button>
          </span>
        ) : (
          <button className="btn-outline h-11 px-4 text-red-700 sm:ml-auto" onClick={() => setConfirming(true)}>
            <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
            Delete
          </button>
        ))}
      </div>

      {error && <p role="alert" className="alert mb-6">{error}</p>}

      {onDelete && story.language === 'ta' && (
        <p className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          The AI still makes mistakes in Tamil. Read the story through before you share it.
        </p>
      )}

      <div lang={story.language} className={`space-y-5 leading-relaxed ${SIZES[size]}`}>
        {paragraphsOf(story).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
      </div>

      {!onDelete && (
        <a href="#/new" className="btn-primary mt-10 h-12 px-5 text-base">Write your own story</a>
      )}
    </article>
  );
};

export default StoryDisplay;
