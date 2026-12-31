import { Image, PenLine, Users } from 'lucide-react';
import Scene from './Scene';
import StoryCard from './StoryCard';
import TalePicture from './TalePicture';
import { EXAMPLES } from '../lib/examples';
import { FAMOUS } from '../lib/famous';

const WAYS = [
  { icon: PenLine, title: 'An idea', text: 'One sentence is enough, like “A shy elephant enters a singing contest”.' },
  { icon: Image, title: 'A picture', text: 'A photo or a drawing. The story grows out of what is in it.' },
  { icon: Users, title: 'Characters', text: 'Say who is in it and what they are like. You can add the place and the problem too.' },
];

const Landing = ({ signedIn, usage }) => {
  const trialOver = usage?.guest && usage.remaining === 0;
  const offer = trialOver
    ? 'Your free trial is used up. Sign up for free to create more.'
    : `Your first ${usage?.limit ?? 3} stories are free, no account needed.`;

  const action = trialOver ? { href: '#/signup', label: 'Sign up to write more' } : { href: '#/new', label: 'Write your own story' };

  return (
    <>
      <section className="relative overflow-hidden bg-marigold text-ink lg:flex lg:min-h-[max(34rem,40vw)] lg:items-center">
        <div className="relative z-10 mx-auto w-full max-w-5xl px-4 pb-6 pt-10 lg:pb-44 lg:pt-10">
          <div className="max-w-xl lg:w-[43%]">
            <h1 className="mb-4 font-display text-4xl font-bold leading-tight lg:text-5xl">Turn one small idea into a story</h1>
            <p className="mb-7 text-lg">
              Kahaniyaa writes it for you in English, <span lang="hi">हिन्दी</span> or <span lang="ta">தமிழ்</span>. Read it together, or press Listen.
            </p>
            <a href={action.href} className="btn-primary h-12 px-6 text-base">
              <PenLine className="mr-2 h-5 w-5" aria-hidden="true" />
              {action.label}
            </a>
            {!signedIn && <p className="mt-4">{offer}</p>}
          </div>
        </div>
        <Scene align="xMaxYMax" className="block h-72 w-full sm:h-96 lg:absolute lg:inset-0 lg:h-full" />
      </section>

      <section aria-labelledby="examples" className="mx-auto max-w-5xl px-4 pb-16 pt-8">
        <h2 id="examples" className="mb-6 font-display text-2xl font-bold sm:text-3xl">Read an example</h2>
        <ul className="grid gap-5 md:grid-cols-3">
          {EXAMPLES.map((story) => (
            <li key={story.id}><StoryCard story={story} heading="h3" picture={<Scene viewBox={story.view} className="h-44 w-full" />} /></li>
          ))}
        </ul>

        <h2 id="famous" className="mb-2 mt-14 font-display text-2xl font-bold sm:text-3xl">Famous stories, retold</h2>
        <p className="mb-6 text-gray-600">Old favourites from the Panchatantra, Akbar and Birbal, Tenali Raman and more.</p>
        <ul aria-labelledby="famous" className="grid gap-5 md:grid-cols-3">
          {FAMOUS.map((story) => (
            <li key={story.id}><StoryCard story={story} heading="h3" picture={<TalePicture name={story.picture} className="h-44 w-full" />} /></li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="ways" className="bg-teal-700 text-white">
        <div className="mx-auto max-w-5xl px-4 py-16">
          <h2 id="ways" className="mb-8 font-display text-2xl font-bold sm:text-3xl">Start with what you have</h2>
          <ul className="grid gap-8 md:grid-cols-3">
            {WAYS.map(({ icon: Icon, title, text }) => (
              <li key={title}>
                <Icon className="mb-3 h-8 w-8 text-marigold" aria-hidden="true" />
                <h3 className="mb-1 text-xl font-semibold">{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ul>
          <p className="mt-8">Then choose the language, the length, the mood and who it is for.</p>
          <a href={action.href} className="btn mt-6 h-12 bg-marigold px-6 text-base text-ink hover:bg-white">{action.label}</a>
        </div>
      </section>

      <footer className="bg-ink text-white">
        <p className="mx-auto max-w-5xl px-4 py-8">
          New stories are written by AI and can contain mistakes. Read a story yourself before you share it with a child.
        </p>
      </footer>
    </>
  );
};

export default Landing;
