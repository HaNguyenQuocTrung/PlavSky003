import { useState } from "react";
import { usePlavSkyAI } from "../context/PlavSkyAIContext";
import { useUiText } from "../context/SettingsContext";
import { createCodeHelpPayload, getExerciseHint, getStarterTemplate, loadDemoCodeEvaluator } from "../services/codeExercise";
import { PlavSkyAIChat } from "./PlavSkyAIChat";
import { useDemo } from "../context/DemoContext";
import { IS_AWS_MODE } from "../config/appMode";
import { workspaceMutations } from "../repositories/workspaceMutations";

const languageOptions = ["html", "css", "javascript", "python", "logic"];

function sanitizePreviewHtml(value) {
  return String(value || "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<\/?script\b[^>]*>/gi, "")
    .replace(/<(iframe|frame|frameset|object|embed|applet|portal)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<(iframe|frame|object|embed|applet|portal)\b[^>]*\/?>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s+(href|src|action|formaction|xlink:href)\s*=\s*(?:"\s*(?:javascript|vbscript):[^"]*"|'\s*(?:javascript|vbscript):[^']*'|(?:javascript|vbscript):[^\s>]*)/gi, "")
    .replace(/<base\b[^>]*>/gi, "")
    .replace(/<meta\b[^>]*http-equiv\s*=\s*(?:"?refresh"?|'refresh')[^>]*>/gi, "");
}

function createPreviewDocument(html, css) {
  const safeCss = String(css || "").replace(/<\/style/gi, "");
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data: blob: https:; font-src data: https:; connect-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'"><style>body{font:16px system-ui;padding:16px}${safeCss}</style></head><body>${sanitizePreviewHtml(html)}</body></html>`;
}

export function CodeExerciseWorkspace({ exerciseId, prompt, initialCode, language: initialLanguage = "javascript", onComplete, onCheckResult, context = {} }) {
  const t = useUiText();
  const { state } = useDemo();
  const [language, setLanguage] = useState(context.language || initialLanguage);
  const [code, setCode] = useState(initialCode || getStarterTemplate(language));
  const [html, setHtml] = useState(language === "html" ? initialCode || getStarterTemplate("html") : getStarterTemplate("html"));
  const [css, setCss] = useState(language === "css" && initialCode ? initialCode : getStarterTemplate("css"));
  const [checked, setChecked] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [completionError, setCompletionError] = useState("");
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState([]);
  const { sendMessage, typing } = usePlavSkyAI(context);
  const allPassed = result.length > 0 && result.every((item) => item.passed);
  const alreadyCompleted = completed || (state.practiceCompletions || []).includes(exerciseId) || (state.history || []).some((item) => item.exerciseId === exerciseId || String(item.id || "").includes(exerciseId));
  const practiceDays = [...new Set((state.history || []).filter((item) => item.type === "PRACTICE_COMPLETED").map((item) => new Date(item.date).toDateString()))].map((day) => new Date(day).getTime()).sort((a, b) => b - a);
  let derivedStreak = state.practiceStreak || 0;
  if (!derivedStreak && practiceDays.length) {
    const today = new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    if (Math.floor((todayStart - practiceDays[0]) / 86400000) <= 1) {
      derivedStreak = 1;
      for (let index = 1; index < practiceDays.length; index += 1) {
        if (Math.round((practiceDays[index - 1] - practiceDays[index]) / 86400000) !== 1) break;
        derivedStreak += 1;
      }
    }
  }
  const chooseLanguage = (next) => {
    setLanguage(next);
    setCode(getStarterTemplate(next));
    setChecked(false);
    setResult([]);
    setCompleted(false);
    onCheckResult?.(false);
  };
  const runChecks = async () => {
    if (checking) return;
    setChecking(true);
    setCompletionError("");
    const payload = { exerciseId, language, code: language === "html" ? html : language === "css" ? css : code, html, css };
    try {
      const checks = IS_AWS_MODE
        ? await workspaceMutations.checkCodeExercise(payload)
        : (await loadDemoCodeEvaluator()).evaluateCodeExercise(payload);
      setResult(checks);
      setChecked(true);
      onCheckResult?.(checks.length > 0 && checks.every((item) => item.passed));
    } catch (error) {
      setCompletionError(error.message || "Could not run exercise checks.");
    } finally {
      setChecking(false);
    }
  };
  const askPlavSkyAI = () => {
    const currentCode = language === "html" || language === "css" ? `HTML:\n${html}\n\nCSS:\n${css}` : code;
    const message = createCodeHelpPayload({ prompt, code: currentCode, language, results: result });
    const failingOutput = result.filter((item) => !item.passed).map((item) => `${item.label}: ${item.message}`).join("\n").slice(0, 1200);
    if (sendMessage(message, { ...context, topic: prompt, exerciseId, language, code: currentCode.slice(0, 2400), failingOutput })) setHelpOpen(true);
  };
  const complete = async () => {
    if (!allPassed || completed) return;
    const saved = await onComplete?.({ exerciseId, language, code: language === "html" ? html : language === "css" ? css : code, html, css, testsPassed: result.length });
    if (saved?.error) setCompletionError(saved.error);
    else { setCompletionError(""); setCompleted(true); }
  };
  return <section className="code-exercise" aria-busy={checking} aria-label={t("Code exercise workspace", "Không gian thực hành lập trình")}>
    <header className="code-exercise__header"><div><span className="eyebrow">{t("CODE LAB", "PHÒNG THỰC HÀNH CODE")}</span><h3>{t("Build, test, improve", "Viết code, kiểm thử, cải thiện")}</h3><p>{prompt}</p></div>
      <label>{t("Language", "Ngôn ngữ")} <select value={language} onChange={(event) => chooseLanguage(event.target.value)}>{languageOptions.map((item) => <option value={item} key={item}>{item.toUpperCase()}</option>)}</select></label>
    </header>
    {language === "html" || language === "css" ? <div className="code-exercise__split">
      <label>{t("HTML", "HTML")}<textarea spellCheck="false" aria-label="HTML code" value={html} onChange={(event) => { setHtml(event.target.value); setChecked(false); setResult([]); onCheckResult?.(false); }} /></label>
      <label>{t("CSS", "CSS")}<textarea spellCheck="false" aria-label="CSS code" value={css} onChange={(event) => { setCss(event.target.value); setChecked(false); setResult([]); onCheckResult?.(false); }} /></label>
      <div className="code-exercise__preview"><b>{t("Live preview", "Xem trước trực tiếp")}</b><iframe title={t("HTML and CSS preview", "Bản xem trước HTML và CSS")} sandbox="" referrerPolicy="no-referrer" srcDoc={createPreviewDocument(html, css)} /></div>
    </div> : <label className="code-exercise__editor">{t("Your code", "Mã nguồn của bạn")}<textarea spellCheck="false" value={code} onChange={(event) => { setCode(event.target.value); setChecked(false); setResult([]); onCheckResult?.(false); }} /></label>}
    <div className="code-exercise__actions"><button type="button" onClick={runChecks} disabled={checking}>{checking ? t("Checking…", "Đang kiểm tra…") : t("Run checks", "Chạy kiểm thử")}</button><button type="button" className="secondary" onClick={() => setHintOpen((open) => !open)} aria-expanded={hintOpen}>{t("Hint", "Gợi ý")}</button><button type="button" className="secondary" onClick={askPlavSkyAI} disabled={typing}>{t("Ask PlavSky AI about my code", "Hỏi PlavSky AI về mã nguồn")}</button></div>
    {!checked && completionError && <p className="code-exercise__error" role="alert" aria-live="assertive">{completionError}</p>}
    {hintOpen && <p className="code-exercise__hint" role="note">{t(...getExerciseHint(language))}</p>}
    {checked && <div className="code-exercise__results" role="status" aria-live="polite"><h4>{t("Test results", "Kết quả kiểm thử")} · {result.filter((item) => item.passed).length}/{result.length}</h4>{result.map((item) => <div className={`code-exercise__test ${item.passed ? "is-passed" : "is-failed"}`} key={item.id}><b>{item.passed ? "✓" : "!"} {t(item.label, item.labelVi)}</b><span>{item.passed ? t("Passed", "Đạt") : t(item.message, item.messageVi)}</span></div>)}{completionError && <p className="code-exercise__error" role="alert" aria-live="assertive">{completionError}</p>}{allPassed && <><button type="button" onClick={complete} disabled={alreadyCompleted}>{alreadyCompleted ? t("Completion saved", "Đã lưu hoàn thành") : t("Complete exercise · +10 XP", "Hoàn thành bài tập · +10 XP")}</button>{alreadyCompleted && <p className="code-exercise__badge"><span aria-hidden="true">✦</span> {t("Practice Starter badge earned", "Đã nhận huy hiệu Khởi đầu luyện tập")}</p>}{derivedStreak >= 3 && <p className="code-exercise__badge">✦ {t(`${derivedStreak}-day practice streak`, `Chuỗi luyện tập ${derivedStreak} ngày`)}</p>}</>}</div>}
    {helpOpen && <div className="code-exercise__plavsky-ai"><PlavSkyAIChat compact context={{ ...context, topic: prompt, exerciseId }} onClose={() => setHelpOpen(false)} /></div>}
  </section>;
}
