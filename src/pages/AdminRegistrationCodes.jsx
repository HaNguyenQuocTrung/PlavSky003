import { useState } from "react";
import { Navigate } from "react-router-dom";
import { Button, Card, Empty } from "../components/UI";
import { useDemo } from "../context/DemoContext";
import { useUiText } from "../context/SettingsContext";

function getCodeStatus(code) {
  if (code.status === "revoked") return "Revoked";
  if (new Date(`${code.expiresOn}T23:59:59`).getTime() < Date.now())
    return "Expired";
  if (code.usageCount >= code.maxUses) return "Exhausted";
  return "Active";
}

export default function AdminRegistrationCodes() {
  const t = useUiText();
  const {
    state,
    createTeacherRegistrationCode,
    revokeTeacherRegistrationCode,
  } = useDemo();
  const [expiresOn, setExpiresOn] = useState("");
  const [maxUses, setMaxUses] = useState("1");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState("");
  if ((state.profile.role || "Student") !== "Admin")
    return <Navigate to="/dashboard" replace />;
  const codes = Array.isArray(state.teacherRegistrationCodes)
    ? state.teacherRegistrationCodes
    : [];
  const createCode = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    const result = await createTeacherRegistrationCode({
      expiresOn,
      maxUses: Number(maxUses),
    });
    if (result.error) {
      setError(result.error);
      return;
    }
    setExpiresOn("");
    setMaxUses("1");
    setNotice(t("Registration code created.", "Đã tạo mã đăng ký."));
  };
  const copyCode = async (code) => {
    try {
      if (!navigator.clipboard?.writeText) {
        setCopied(
          t(
            "Clipboard unavailable. Select the code to copy it manually.",
            "Bộ nhớ tạm không khả dụng. Hãy chọn mã để sao chép thủ công.",
          ),
        );
        return;
      }
      await navigator.clipboard.writeText(code);
      setCopied(t(`${code} copied.`, `Đã sao chép ${code}.`));
    } catch {
      setCopied(
        t(
          "Could not copy. Select the code to copy it manually.",
          "Không thể sao chép. Hãy chọn mã để sao chép thủ công.",
        ),
      );
    }
  };

  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">
            {t("ADMIN WORKSPACE", "KHÔNG GIAN QUẢN TRỊ")}
          </span>
          <h1>{t("Teacher Registration Codes", "Mã đăng ký giáo viên")}</h1>
          <p>
            {t(
              "Create and manage codes required for Teacher demo registration.",
              "Tạo và quản lý mã cần thiết để đăng ký tài khoản giáo viên bản demo.",
            )}
          </p>
        </div>
      </div>
      <Card className="registration-code-create">
        <h2>{t("Create a registration code", "Tạo mã đăng ký")}</h2>
        <p className="muted">
          {t(
            "Codes are stored in this browser only. They are not secure and do not provide production authorization.",
            "Mã chỉ được lưu trong trình duyệt này. Chúng không an toàn và không cấp quyền cho môi trường thực tế.",
          )}
        </p>
        <form onSubmit={createCode}>
          <label>
            {t("Expiration date", "Ngày hết hạn")}
            <input
              type="date"
              value={expiresOn}
              onChange={(event) => setExpiresOn(event.target.value)}
              required
            />
          </label>
          <label>
            {t("Maximum uses", "Số lượt sử dụng tối đa")}
            <input
              type="number"
              min="1"
              step="1"
              value={maxUses}
              onChange={(event) => setMaxUses(event.target.value)}
              required
            />
          </label>
          <Button type="submit">{t("Generate code", "Tạo mã")}</Button>
        </form>
        {error && <p className="form-error">{error}</p>}
        {notice && <p className="form-success">{notice}</p>}
      </Card>
      <section className="registration-code-list">
        <div className="section-head compact">
          <h2>{t("Generated codes", "Mã đã tạo")}</h2>
        </div>
        {codes.length === 0 ? (
          <Card>
            <Empty
              title={t(
                "No Teacher Registration Codes",
                "Chưa có mã đăng ký giáo viên",
              )}
            >
              {t(
                "Generate a code to allow Teacher demo registration.",
                "Tạo mã để cho phép đăng ký tài khoản giáo viên bản demo.",
              )}
            </Empty>
          </Card>
        ) : (
          codes.map((code) => {
            const status = getCodeStatus(code);
            return (
              <Card className="registration-code-card" key={code.id}>
                <div className="registration-code-header">
                  <code>{code.code}</code>
                  <span className={`classroom-state ${status.toLowerCase()}`}>
                    {t(
                      status,
                      {
                        Active: "Đang hoạt động",
                        Revoked: "Đã thu hồi",
                        Expired: "Đã hết hạn",
                        Exhausted: "Đã hết lượt",
                      }[status],
                    )}
                  </span>
                </div>
                <div className="registration-code-meta">
                  <span>
                    {t("Created", "Đã tạo")}{" "}
                    {new Date(code.createdAt).toLocaleDateString()}
                  </span>
                  <span>
                    {t("Expires", "Hết hạn")} {code.expiresOn}
                  </span>
                  <span>
                    {t("Uses", "Đã dùng")} {code.usageCount}/{code.maxUses}
                  </span>
                </div>
                <div className="registration-code-actions">
                  <Button
                    variant="secondary"
                    onClick={() => copyCode(code.code)}
                  >
                    {t("Copy code", "Sao chép mã")}
                  </Button>
                  {status === "Active" && (
                    <Button
                      variant="ghost"
                      onClick={async () => {
                        const result = await revokeTeacherRegistrationCode(code.id);
                        setNotice(
                          result.error ||
                            t(
                              "Registration code revoked.",
                              "Đã thu hồi mã đăng ký.",
                            ),
                        );
                        setError("");
                      }}
                    >
                      {t("Revoke", "Thu hồi")}
                    </Button>
                  )}
                </div>
                {code.usages?.length > 0 && (
                  <details className="registration-code-usages">
                    <summary>{t("View usage", "Xem lượt sử dụng")}</summary>
                    {code.usages.map((usage) => (
                      <p key={`${code.id}:${usage.email}:${usage.usedAt}`}>
                        {usage.email} ·{" "}
                        {new Date(usage.usedAt).toLocaleString()}
                      </p>
                    ))}
                  </details>
                )}
              </Card>
            );
          })
        )}
        {copied && (
          <p className="registration-code-copy" aria-live="polite">
            {copied}
          </p>
        )}
      </section>
    </>
  );
}
