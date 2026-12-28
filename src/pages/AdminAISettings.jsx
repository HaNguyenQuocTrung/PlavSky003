import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { Button, Card } from "../components/UI";
import { useDemo } from "../context/DemoContext";
import { useUiText } from "../context/SettingsContext";
import { APP_DATA_MODE } from "../config/appMode";
import { apiClient } from "../services/apiClient";

const FALLBACK_MODELS = ["gemini-2.5-flash", "gemini-2.5-flash-lite"];
const DEFAULT_BUDGETS = { userDailyRequests: 100, userMonthlyRequests: 2000, globalDailyRequests: 10000, globalMonthlyRequests: 200000, userDailyTokens: 100000, userMonthlyTokens: 2000000, globalDailyTokens: 10000000, globalMonthlyTokens: 200000000 };
const EMPTY_CONFIG = { enabled: true, model: FALLBACK_MODELS[0], configured: false, allowlist: FALLBACK_MODELS, source: "environment", budgets: DEFAULT_BUDGETS };
const BUDGET_FIELDS = [
  ["userDailyRequests", "User daily requests", "Yêu cầu mỗi ngày / người dùng"],
  ["userMonthlyRequests", "User monthly requests", "Yêu cầu mỗi tháng / người dùng"],
  ["globalDailyRequests", "Global daily requests", "Yêu cầu toàn hệ thống / ngày"],
  ["globalMonthlyRequests", "Global monthly requests", "Yêu cầu toàn hệ thống / tháng"],
  ["userDailyTokens", "User daily tokens", "Token mỗi ngày / người dùng"],
  ["userMonthlyTokens", "User monthly tokens", "Token mỗi tháng / người dùng"],
  ["globalDailyTokens", "Global daily tokens", "Token toàn hệ thống / ngày"],
  ["globalMonthlyTokens", "Global monthly tokens", "Token toàn hệ thống / tháng"],
];

export default function AdminAISettings() {
  const t = useUiText();
  const { state } = useDemo();
  const isAdmin = state.authenticated && state.profile.role === "Admin";
  const isAws = APP_DATA_MODE === "aws";
  const [config, setConfig] = useState(EMPTY_CONFIG);
  const [loading, setLoading] = useState(isAws);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [usage, setUsage] = useState(null);

  const load = useCallback(async () => {
    if (!isAws) { setLoading(false); return; }
    setLoading(true); setError("");
    try {
      const result = await apiClient.get("/api/v1/admin/ai-config");
      setConfig({ ...EMPTY_CONFIG, ...result.data });
      try { setUsage((await apiClient.get("/api/v1/admin/ai-usage")).data); }
      catch { setUsage(null); }
    } catch (requestError) {
      setError(requestError.message || t("Unable to load AI configuration.", "Không thể tải cấu hình AI."));
    } finally { setLoading(false); }
  }, [isAws, t]);

  useEffect(() => { if (isAdmin) load(); }, [isAdmin, load]);

  const save = async () => {
    setNotice(""); setError("");
    if (!isAws) {
      setNotice(t("Demo preview only. No backend settings were changed.", "Chỉ là bản xem trước Demo. Cấu hình máy chủ không thay đổi."));
      return;
    }
    setSaving(true);
    try {
      const result = await apiClient.put("/api/v1/admin/ai-config", { enabled: config.enabled, model: config.model, budgets: config.budgets });
      setConfig({ ...EMPTY_CONFIG, ...result.data });
      setNotice(t("AI configuration saved.", "Đã lưu cấu hình AI."));
    } catch (requestError) {
      setError(requestError.message || t("Unable to save AI configuration.", "Không thể lưu cấu hình AI."));
    } finally { setSaving(false); }
  };

  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  return (
    <main className="app-main admin-ai-settings">
      <header className="page-title">
        <div>
          <span className="eyebrow">{t("ADMIN MANAGEMENT", "QUẢN TRỊ HỆ THỐNG")}</span>
          <h1>{t("PlavSky AI configuration", "Cấu hình PlavSky AI")}</h1>
          <p>{t("Manage the shared AI service, inspect provider readiness, and choose an approved Gemini model. Secrets remain server-side.", "Quản lý dịch vụ AI dùng chung, kiểm tra trạng thái nhà cung cấp và chọn mô hình Gemini được phê duyệt. Khóa bí mật luôn nằm ở máy chủ.")}</p>
        </div>
      </header>

      {!isAws && <Card><p role="status">{t("Demo mode: settings below are a local preview and are not persisted or connected to Gemini.", "Chế độ Demo: cấu hình bên dưới chỉ là bản xem trước cục bộ, không được lưu và không kết nối Gemini.")}</p></Card>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}

      <Card className="admin-ai-card">
        <div className="admin-ai-status-heading">
          <div>
            <h2>{t("Provider readiness", "Mức độ sẵn sàng của nhà cung cấp")}</h2>
            <p className="muted">{t("Readiness reflects server-side credential presence only. The credential value is never returned.", "Trạng thái phản ánh việc máy chủ có thông tin xác thực hay không. Giá trị bí mật không bao giờ được trả về.")}</p>
          </div>
          <span className={`feedback-status ${config.configured ? "resolved" : "closed"}`}>
            {loading ? t("Checking…", "Đang kiểm tra…") : config.configured ? t("Configured", "Đã cấu hình") : t("Not configured", "Chưa cấu hình")}
          </span>
        </div>
        <div className="admin-ai-facts">
          <div><span>{t("Provider", "Nhà cung cấp")}</span><b>Google Gemini</b></div>
          <div><span>{t("Active model", "Mô hình hiện tại")}</span><b>{config.model}</b></div>
          <div><span>{t("Configuration source", "Nguồn cấu hình")}</span><b>{config.source === "dynamodb" ? "DynamoDB" : t("Environment default", "Mặc định môi trường")}</b></div>
        </div>
        {!loading && !error && !config.configured && <p className="form-error" role="status">{t("Gemini credentials are not configured on the backend. AI requests will fail closed with HTTP 503 until an operator configures the server secret.", "Máy chủ chưa được cấu hình thông tin xác thực Gemini. Yêu cầu AI sẽ bị từ chối an toàn với HTTP 503 cho đến khi quản trị vận hành cấu hình bí mật trên máy chủ.")}</p>}
      </Card>

      <Card className="admin-ai-card">
        <h2>{t("Service controls", "Điều khiển dịch vụ")}</h2>
        <label className="admin-ai-toggle">
          <span><b>{t("Enable PlavSky AI", "Bật PlavSky AI")}</b><small>{t("When disabled, both AI chat API aliases return a safe 503 response.", "Khi tắt, cả hai API trò chuyện AI sẽ trả về phản hồi 503 an toàn.")}</small></span>
          <input type="checkbox" checked={Boolean(config.enabled)} disabled={loading || saving} onChange={(event) => setConfig((current) => ({ ...current, enabled: event.target.checked }))} />
        </label>
        <label className="admin-ai-model">
          {t("Allowed Gemini model", "Mô hình Gemini được phép")}
          <select value={config.model} disabled={loading || saving} onChange={(event) => setConfig((current) => ({ ...current, model: event.target.value }))}>
            {(config.allowlist || FALLBACK_MODELS).map((model) => <option key={model} value={model}>{model}</option>)}
          </select>
        </label>
        <div className="admin-ai-actions">
          <Button type="button" onClick={save} disabled={loading || saving}>{saving ? t("Saving…", "Đang lưu…") : t("Save AI settings", "Lưu cấu hình AI")}</Button>
          <Button type="button" variant="secondary" onClick={load} disabled={loading || saving}>{t("Refresh status", "Làm mới trạng thái")}</Button>
        </div>
      </Card>
      <Card className="admin-ai-card">
        <h2>{t("Usage & budget observability", "Theo dõi mức sử dụng và ngân sách")}</h2>
        <p className="muted">{t("Atomic DynamoDB reservations include estimated input tokens and the bounded 1,200-token output allowance. Costs are estimates, not provider invoices.", "Bộ đếm DynamoDB nguyên tử gồm token đầu vào ước tính và hạn mức đầu ra 1.200 token. Chi phí chỉ là ước tính, không phải hóa đơn nhà cung cấp.")}</p>
        {usage ? <div className="admin-ai-facts">
          <div><span>{t("Global today / daily budget", "Toàn hệ thống hôm nay / ngân sách ngày")}</span><b>{usage.global.daily.requests.toLocaleString()} / {config.budgets.globalDailyRequests.toLocaleString()} {t("requests", "yêu cầu")} · {usage.global.daily.tokens.toLocaleString()} / {config.budgets.globalDailyTokens.toLocaleString()} {t("tokens", "token")}</b><small>${usage.global.daily.estimatedCostUsd?.toFixed(4) ?? "—"} USD</small></div>
          <div><span>{t("Global month / monthly budget", "Toàn hệ thống tháng này / ngân sách tháng")}</span><b>{usage.global.monthly.requests.toLocaleString()} / {config.budgets.globalMonthlyRequests.toLocaleString()} {t("requests", "yêu cầu")} · {usage.global.monthly.tokens.toLocaleString()} / {config.budgets.globalMonthlyTokens.toLocaleString()} {t("tokens", "token")}</b><small>${usage.global.monthly.estimatedCostUsd?.toFixed(4) ?? "—"} USD</small></div>
          <div><span>{t("Current Admin usage today", "Mức dùng Admin hôm nay")}</span><b>{usage.currentAdmin.daily.requests.toLocaleString()} · {usage.currentAdmin.daily.tokens.toLocaleString()} {t("tokens", "token")}</b></div>
          <div><span>{t("Current Admin usage this month", "Mức dùng Admin tháng này")}</span><b>{usage.currentAdmin.monthly.requests.toLocaleString()} · {usage.currentAdmin.monthly.tokens.toLocaleString()} {t("tokens", "token")}</b></div>
        </div> : <p className="muted">{t("Usage data is unavailable in this demo or has not been recorded yet.", "Dữ liệu sử dụng chưa có hoặc không khả dụng trong chế độ Demo.")}</p>}
        <p className="muted">{t("Burst guard: 12 requests per user per 60 seconds. Estimated blended rate:", "Giới hạn nhanh: 12 yêu cầu/người dùng/60 giây. Đơn giá ước tính:")} {usage?.estimatedUsdPerMillionTokens ?? 0.5} USD / 1M {t("tokens", "token")}.</p>
      </Card>
      <Card className="admin-ai-card">
        <h2>{t("Quota & budget caps", "Hạn mức quota và ngân sách")}</h2>
        <div className="admin-ai-budget-grid">
          {BUDGET_FIELDS.map(([key, en, vi]) => <label key={key} className="admin-ai-model">
            {t(en, vi)}
            <input type="number" min="1" step="1" value={config.budgets?.[key] ?? DEFAULT_BUDGETS[key]} disabled={loading || saving || !isAws} onChange={(event) => setConfig((current) => ({ ...current, budgets: { ...current.budgets, [key]: Number(event.target.value) } }))} />
          </label>)}
        </div>
        <p className="muted">{t("Daily and monthly limits are enforced atomically for each user and globally. Demo mode never persists these preview values.", "Giới hạn ngày/tháng được thực thi nguyên tử theo từng người dùng và toàn hệ thống. Demo không lưu các giá trị xem trước này.")}</p>
      </Card>
      <p className="muted admin-demo-note">{t("API keys cannot be viewed, edited, or downloaded here. Provider credentials are managed only through the protected server deployment environment.", "Không thể xem, chỉnh sửa hoặc tải khóa API tại đây. Thông tin xác thực nhà cung cấp chỉ được quản lý qua môi trường triển khai máy chủ được bảo vệ.")}</p>
    </main>
  );
}
