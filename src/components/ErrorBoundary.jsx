import { Component } from "react";
import { EmptyState } from "./EmptyState.jsx";

/** Если экран сломался, человек видит понятное сообщение, а не белую страницу. Данные при этом целы. */
export class ErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="narrow">
        <EmptyState title="Экран не открылся" text="Ваши задания целы. Обновите страницу, обычно этого достаточно.">
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            Обновить страницу
          </button>
        </EmptyState>
      </div>
    );
  }
}
