import { EmptyState } from "../components/EmptyState.jsx";
import { PublicLayout } from "../components/PublicLayout.jsx";
import { Link } from "../hooks/useRoute.jsx";
import { useTitle } from "../hooks/useTitle.js";

export function NotFoundPage() {
  useTitle("Страница не найдена");
  return (
    <PublicLayout>
      <div className="narrow">
        <EmptyState title="Такой страницы нет" text="Проверьте адрес или откройте список дедлайнов.">
          <Link href="/app" className="btn btn-primary">
            Открыть дедлайны
          </Link>
        </EmptyState>
      </div>
    </PublicLayout>
  );
}
