import { useState } from 'react';
import { Search } from 'lucide-react';
import { formatDate, languageOf, readingMinutes } from '../lib/story';

const StoryLibrary = ({ stories }) => {
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const shown = stories.filter((s) => `${s.title} ${s.content}`.toLowerCase().includes(needle));

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">Your stories</h1>
        {stories.length > 5 && (
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-3.5 h-5 w-5 text-gray-500" aria-hidden="true" />
            <input
              type="search"
              className="input pl-10"
              placeholder="Search stories"
              aria-label="Search stories"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        )}
      </div>

      {shown.length === 0 && <p className="py-12 text-center text-gray-600">No stories match “{query.trim()}”.</p>}

      <ul className="grid gap-4 sm:grid-cols-2">
        {shown.map((story) => (
          <li key={story.id}>
            <a
              href={`#/story/${story.id}`}
              className="flex h-full flex-col rounded-lg border border-gray-200 bg-white p-5 transition-colors hover:border-primary-500"
            >
              <h2 lang={story.language} className="mb-2 text-xl font-semibold">{story.title}</h2>
              <p lang={story.language} className="mb-4 line-clamp-3 leading-relaxed text-gray-700">{story.content}</p>
              <p className="mt-auto text-sm text-gray-600">
                {languageOf(story.language).name} · {readingMinutes(story)} min read · {formatDate(story.created_at)}
              </p>
            </a>
          </li>
        ))}
      </ul>
    </>
  );
};

export default StoryLibrary;
