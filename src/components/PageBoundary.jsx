import { Component, Suspense } from "react";
import { Loader2 } from "lucide-react";

export const PageLoader = () => (
  <div role="status" className="flex min-h-[60vh] items-center justify-center">
    <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden="true" />
    <span className="sr-only">Carregando…</span>
  </div>
);

// Se o arquivo de uma tela não baixar (internet caiu ou saiu versão nova),
// a pessoa vê um botão em vez de uma tela branca.
class LoadError extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(previous) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="font-semibold">Não foi possível carregar esta tela.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground"
        >
          Tentar novamente
        </button>
      </div>
    );
  }
}

const PageBoundary = ({ children, resetKey }) => (
  <LoadError resetKey={resetKey}>
    <Suspense fallback={<PageLoader />}>{children}</Suspense>
  </LoadError>
);

export default PageBoundary;
