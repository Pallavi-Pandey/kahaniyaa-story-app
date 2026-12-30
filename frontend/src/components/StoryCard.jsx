import { formatDate, languageOf, readingMinutes } from '../lib/story';

const StoryCard = ({ story, heading: Heading = 'h2', picture }) => (
  <a
    href={`#/story/${story.id}`}
    className="flex h-full flex-col overflow-hidden rounded-lg border border-gray-200 bg-white transition-colors hover:border-primary-500"
  >
    {picture}
    <div className="flex flex-1 flex-col p-5">
      <Heading lang={story.language} className="mb-2 text-xl font-semibold">{story.title}</Heading>
      <p lang={story.language} className="mb-4 line-clamp-3 leading-relaxed text-gray-700">{story.content}</p>
      <p className="mt-auto text-sm text-gray-600">
        {languageOf(story.language).name} · {readingMinutes(story)} min read
        {story.created_at && ` · ${formatDate(story.created_at)}`}
      </p>
    </div>
  </a>
);

export default StoryCard;
