import { useState } from "react";
import { Navigate } from "react-router-dom";
import { Button, Card, Empty } from "../components/UI";
import { useDemo } from "../context/DemoContext";

function getCodeStatus(code) {
  if (code.status === "revoked") return "Revoked";
  if (new Date(`${code.expiresOn}T23:59:59`).getTime() < Date.now())
    return "Expired";
  if (code.usageCount >= code.maxUses) return "Exhausted";
  return "Active";
}

export default function AdminRegistrationCodes() {
  const { state, createTeacherRegistrationCode, revokeTeacherRegistrationCode } =
    useDemo();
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
  const createCode = (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    const result = createTeacherRegistrationCode({
      expiresOn,
      maxUses: Number(maxUses),
    });
    if (result.error) {
      setError(result.error);
      return;
    }
    setExpiresOn("");
    setMaxUses("1");
    setNotice("Registration code created.");
  };
  const copyCode = async (code) => {
    try {
      if (!navigator.clipboard?.writeText) {
        setCopied("Clipboard unavailable. Select the code to copy it manually.");
        return;
      }
      await navigator.clipboard.writeText(code);
      setCopied(`${code} copied.`);
    } catch {
      setCopied("Could not copy. Select the code to copy it manually.");
    }
  };

  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">ADMIN WORKSPACE</span>
          <h1>Teacher Registration Codes</h1>
          <p>
            Create and manage codes required for Teacher demo registration.
          </p>
        </div>
      </div>
      <Card className="registration-code-create">
        <h2>Create a registration code</h2>
        <p className="muted">
          Codes are stored in this browser only. They are not secure and do not
          provide production authorization.
        </p>
        <form onSubmit={createCode}>
          <label>
            Expiration date
            <input
              type="date"
              value={expiresOn}
              onChange={(event) => setExpiresOn(event.target.value)}
              required
            />
          </label>
          <label>
            Maximum uses
            <input
              type="number"
              min="1"
              step="1"
              value={maxUses}
              onChange={(event) => setMaxUses(event.target.value)}
              required
            />
          </label>
          <Button type="submit">Generate code</Button>
        </form>
        {error && <p className="form-error">{error}</p>}
        {notice && <p className="form-success">{notice}</p>}
      </Card>
      <section className="registration-code-list">
        <div className="section-head compact">
          <h2>Generated codes</h2>
        </div>
        {codes.length === 0 ? (
          <Card>
            <Empty title="No Teacher Registration Codes">
              Generate a code to allow Teacher demo registration.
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
                    {status}
                  </span>
                </div>
                <div className="registration-code-meta">
                  <span>
                    Created {new Date(code.createdAt).toLocaleDateString()}
                  </span>
                  <span>Expires {code.expiresOn}</span>
                  <span>
                    Uses {code.usageCount} of {code.maxUses}
                  </span>
                </div>
                <div className="registration-code-actions">
                  <Button
                    variant="secondary"
                    onClick={() => copyCode(code.code)}
                  >
                    Copy code
                  </Button>
                  {status === "Active" && (
                    <Button
                      variant="ghost"
                      onClick={() => {
                        const result = revokeTeacherRegistrationCode(code.id);
                        setNotice(result.error || "Registration code revoked.");
                        setError("");
                      }}
                    >
                      Revoke
                    </Button>
                  )}
                </div>
                {code.usages?.length > 0 && (
                  <details className="registration-code-usages">
                    <summary>View usage</summary>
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
        {copied && <p className="registration-code-copy" aria-live="polite">{copied}</p>}
      </section>
    </>
  );
}
