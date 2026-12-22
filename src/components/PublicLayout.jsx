import { Link } from "../hooks/useRoute.jsx";
import { useSession } from "../state/session.jsx";
import { Brand } from "./Brand.jsx";
import { ThemeButton } from "./ThemeButton.jsx";

const REPO_URL = "https://github.com/AJKSLEGION123/studytrack-mvp";

export function PublicLayout({ children }) {
  const { user } = useSession();
  return (
    <div className="public">
      <header className="public-header">
        <Brand href="/about" />
        <div className="public-actions">
          <ThemeButton />
          <Link href={user ? "/app" : "/login"} className="btn btn-secondary">
            {user ? "Мои дедлайны" : "Войти"}
          </Link>
        </div>
      </header>
      <main>{children}</main>
      <footer className="public-footer">
        <span>StudyTrack, учебный проект IT STEP</span>
        <Link href="/privacy">Какие данные хранятся</Link>
        <a href={REPO_URL} target="_blank" rel="noreferrer">
          Исходный код
        </a>
      </footer>
    </div>
  );
}
