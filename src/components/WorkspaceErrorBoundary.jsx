import { Component } from "react";
import { useUiText } from "../context/SettingsContext";

class Boundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(previousProps) {
    if (this.state.failed && previousProps.resetKey !== this.props.resetKey) {
      this.setState({ failed: false });
    }
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="workspace-error" role="alert">
        <span className="eyebrow">{this.props.eyebrow}</span>
        <h2>{this.props.title}</h2>
        <p>{this.props.description}</p>
        <button type="button" className="button primary" onClick={() => window.location.reload()}>
          {this.props.action}
        </button>
      </section>
    );
  }
}

export function WorkspaceErrorBoundary({ children, resetKey }) {
  const t = useUiText();
  return (
    <Boundary
      resetKey={resetKey}
      eyebrow={t("WORKSPACE RECOVERY", "KHÔI PHỤC KHÔNG GIAN LÀM VIỆC")}
      title={t("This section could not load", "Không thể tải mục này")}
      description={t("An unexpected error interrupted this section. Reload it to continue.", "Đã xảy ra lỗi ngoài dự kiến. Hãy tải lại mục này để tiếp tục.")}
      action={t("Reload section", "Tải lại mục")}
    >
      {children}
    </Boundary>
  );
}
