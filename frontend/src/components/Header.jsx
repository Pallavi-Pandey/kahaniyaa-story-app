import { BookOpen, Plus } from 'lucide-react';

const Header = ({ showCreate }) => (
  <header className="bg-primary-800 text-white">
    <div className="mx-auto flex min-h-[4.5rem] max-w-5xl items-center justify-between px-4">
      <a href="#/" className="flex items-center gap-2 rounded font-display text-2xl font-bold">
        <BookOpen className="h-7 w-7" aria-hidden="true" />
        Kahaniyaa
      </a>
      {showCreate && (
        <a href="#/new" className="btn bg-white px-4 py-3 text-primary-800 hover:bg-primary-50">
          <Plus className="mr-1 h-5 w-5" aria-hidden="true" />
          New story
        </a>
      )}
    </div>
  </header>
);

export default Header;
