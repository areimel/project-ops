import { Component, Fragment, type ErrorInfo, type ReactNode } from "react";
import { Button } from "../components/common/Button";
import { EmptyState } from "../components/common/EmptyState";

interface Props { pluginName: string; children?: ReactNode }
interface State { error: Error | null; attempt: number }

/** Catches a plugin component that throws while drawing. The plugin stays on; Reload draws it again. */
export class PluginBoundary extends Component<Props, State> {
  state: State = { error: null, attempt: 0 };

  static getDerivedStateFromError(error: Error): Partial<State> { return { error }; }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    const text = `${this.props.pluginName}: ${error.message || "unknown error"}`.replace(/[\r\n]+/g, " ").slice(0, 500);
    try { void window.app.invoke("log:write", "error", `Plugin component failed. ${text}`).catch(() => {}); } catch { /* no bridge */ }
  }

  render() {
    const { error, attempt } = this.state;
    if (error) {
      return (
        <EmptyState
          icon="bug" title={`${this.props.pluginName} stopped working`}
          body={`${error.message || "Something went wrong"}. Your saved data is not affected.`}
          action={<Button onClick={() => this.setState((s) => ({ error: null, attempt: s.attempt + 1 }))}>Reload</Button>}
        />
      );
    }
    return <Fragment key={attempt}>{this.props.children}</Fragment>;
  }
}
