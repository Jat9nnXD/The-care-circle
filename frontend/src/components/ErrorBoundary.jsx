import { Component } from "react";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    if (import.meta.env.DEV) {
      console.error("Care Circle UI error:", error);
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="login-shell" style={{ padding: 24 }}>
          <section className="panel stack" style={{ maxWidth: 480, margin: "0 auto" }}>
            <h1 className="page-heading">Something went wrong</h1>
            <p className="page-lead">
              Care Circle ran into an unexpected display error. Your saved care records are safe.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => window.location.reload()}
            >
              Reload Care Circle
            </button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
