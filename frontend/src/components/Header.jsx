import { BookOpen, LogOut, Plus } from 'lucide-react';

const Header = ({ showCreate, user, onLogOut }) => (
  <header className="bg-primary-800 text-white">
    <div className="mx-auto flex min-h-[4.5rem] max-w-5xl items-center justify-between gap-2 px-4">
      <a href="#/" className="flex items-center gap-2 rounded font-display text-xl font-bold sm:text-2xl">
        <BookOpen className="hidden h-7 w-7 sm:block" aria-hidden="true" />
        Kahaniyaa
      </a>
      <div className="flex items-center gap-1 sm:gap-3">
        {user ? (
          <>
            <span className="hidden max-w-[12rem] truncate text-sm sm:inline">{user.full_name}</span>
            <button onClick={onLogOut} className="btn h-11 px-3 text-white hover:bg-primary-700">
              <LogOut className="h-5 w-5 sm:mr-1" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Log out</span>
            </button>
          </>
        ) : (
          <a href="#/login" className="btn h-11 px-3 text-white hover:bg-primary-700">Log in</a>
        )}
        {showCreate && (
          <a href="#/new" className="btn h-11 whitespace-nowrap bg-white px-3 text-primary-800 hover:bg-primary-50 sm:px-4">
            <Plus className="mr-1 hidden h-5 w-5 sm:block" aria-hidden="true" />
            New story
          </a>
        )}
      </div>
    </div>
  </header>
);

export default Header;
