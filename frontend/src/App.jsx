import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { AlertCircle, BookOpen } from 'lucide-react';
import AccountForm from './components/AccountForm';
import Header from './components/Header';
import Landing from './components/Landing';
import StoryCreator from './components/StoryCreator';
import StoryDisplay from './components/StoryDisplay';
import StoryLibrary from './components/StoryLibrary';
import LoadingSpinner from './components/LoadingSpinner';
import ErrorBoundary from './components/ErrorBoundary';
import { errorMessage, getHealth, storyAPI } from './services/api';
import { getSession, setSession, subscribe } from './lib/session';
import { DRAFT, save } from './lib/story';
import { EXAMPLES } from './lib/examples';
import { FAMOUS } from './lib/famous';

const currentPath = () => window.location.hash.replace(/^#/, '') || '/';

function App() {
  const [path, setPath] = useState(currentPath);
  const [stories, setStories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [needsSetup, setNeedsSetup] = useState(false);
  const [usage, setUsage] = useState(null);
  const session = useSyncExternalStore(subscribe, getSession);
  const token = session?.token;

  useEffect(() => {
    const onChange = () => {
      setPath(currentPath());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  const loadStories = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      // Without a pass there are no stories yet, but this still shows whether the server is up
      const [list, nextUsage] = await Promise.all([getSession() ? storyAPI.list() : [], storyAPI.usage()]);
      setStories(list);
      setUsage(nextUsage);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadUsage = useCallback(() => {
    storyAPI.usage().then(setUsage).catch(() => {});
  }, []);

  useEffect(() => {
    loadStories();
  }, [loadStories, token]);

  useEffect(() => {
    getHealth()
      .then((health) => setNeedsSetup(health.services?.story?.configured === false))
      .catch(() => {}); // loadStories already reports an unreachable server
  }, []);

  const handleCreated = (story) => {
    setStories((prev) => [story, ...prev.filter((s) => s.id !== story.id)]);
    loadUsage();
    // Leave people where they are if they went to read something else meanwhile
    if (currentPath() === '/new') window.location.hash = `/story/${story.id}`;
  };

  const handleDelete = async (id) => {
    await storyAPI.remove(id);
    setStories((prev) => prev.filter((story) => story.id !== id));
    window.location.hash = '/';
  };

  const logOut = () => {
    save(DRAFT, {}); // Someone else may use this device next
    setSession(null);
    window.location.hash = '/';
  };

  const storyId = path.startsWith('/story/') ? path.slice('/story/'.length) : null;
  const story = storyId && stories.find((s) => s.id === storyId);
  const example = storyId && [...EXAMPLES, ...FAMOUS].find((s) => s.id === storyId);

  // People without stories get the landing page; a new visitor doesn't have to wait for the server
  const landing = path === '/' && (!token || (!loading && !error && stories.length === 0));

  let page;
  if (path === '/new') {
    page = null; // StoryCreator is rendered below, so that it keeps working when hidden
  } else if (path === '/login' || path === '/signup') {
    page = <AccountForm key={path} signUp={path === '/signup'} hasTrialStories={!session?.user && stories.length > 0} />;
  } else if (example) {
    page = <StoryDisplay key={example.id} story={example} />;
  } else if (landing) {
    page = <Landing signedIn={Boolean(session?.user)} usage={usage} />;
  } else if (loading) {
    page = <LoadingSpinner className="py-24" text="Loading your stories…" />;
  } else if (error) {
    page = (
      <Message icon={AlertCircle} title="Your stories couldn't be loaded" text={error}>
        <button onClick={loadStories} className="btn-primary px-5 py-3">Try again</button>
      </Message>
    );
  } else if (story) {
    page = <StoryDisplay key={story.id} story={story} onDelete={handleDelete} />;
  } else if (storyId) {
    page = (
      <Message icon={BookOpen} title="This story isn't here" text="It may have been deleted.">
        <a href="#/" className="btn-primary px-5 py-3">See all stories</a>
      </Message>
    );
  } else {
    page = (
      <>
        {!session?.user && (
          <p className="mb-6 rounded-lg border border-primary-300 bg-primary-50 p-4">
            These stories are only on this device. <a href="#/signup" className="font-medium text-primary-800 underline">Sign up for free</a> to keep them.
          </p>
        )}
        <StoryLibrary stories={stories} />
      </>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-gray-50">
        <Header showCreate={path !== '/new' && !landing} user={session?.user} onLogOut={logOut} />
        <main className={landing ? '' : 'mx-auto max-w-5xl px-4 py-8'}>
          {needsSetup && (
            <p className={`border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 ${landing ? '' : 'mb-6 rounded-lg'}`}>
              <strong>One setup step left:</strong> new stories need a free API key. Create one at{' '}
              <a className="underline" href="https://console.groq.com/keys" target="_blank" rel="noreferrer">
                console.groq.com/keys
              </a>
              , add it to <code>.env</code> as <code>LLM_API_KEY</code>, then restart the app.
            </p>
          )}
          <ErrorBoundary key={path}>{page}</ErrorBoundary>
          <div hidden={path !== '/new'}>
            <StoryCreator
              key={session?.user?.id || 'visitor'}
              onStoryCreated={handleCreated}
              usage={usage}
              onUsageChange={loadUsage}
            />
          </div>
        </main>
      </div>
    </ErrorBoundary>
  );
}

const Message = ({ icon: Icon, title, text, children }) => (
  <div className="mx-auto max-w-md py-12 text-center">
    <Icon className="mx-auto mb-5 h-14 w-14 text-primary-300" aria-hidden="true" />
    <h1 className="mb-2 text-2xl font-semibold">{title}</h1>
    <p className="mb-6 text-gray-600">{text}</p>
    {children}
  </div>
);

export default App;
