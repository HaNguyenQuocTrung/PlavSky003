import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSettings } from "../context/SettingsContext";
import { NOTIFICATION_CHANGE_EVENT, notificationRepository } from "../repositories/notificationRepository";
import { playNotificationChime, resumeNotificationAudio } from "../utils/notificationSound";

const copy = {
  en: { title: "Notifications", empty: "You're all caught up.", markAll: "Mark all as read", unread: "unread", mute: "Mute", unmute: "Unmute", assignment: "New assignment", submitted: "Assignment submitted", graded: "Assignment reviewed", connection: "Parent connection request", approved: "Connection approved", classroom: "Classroom activity", feedback: "New feedback", teacher: "New Teacher registered", completed: "Learning completed", loading: "Loading notifications…", failed: "Notifications could not be loaded.", retry: "Try again" },
  vi: { title: "Thông báo", empty: "Bạn đã xem hết thông báo.", markAll: "Đánh dấu tất cả đã đọc", unread: "chưa đọc", mute: "Tắt âm", unmute: "Bật âm", assignment: "Bài tập mới", submitted: "Bài tập đã nộp", graded: "Bài tập đã được chấm", connection: "Yêu cầu kết nối phụ huynh", approved: "Đã duyệt kết nối", classroom: "Hoạt động lớp học", feedback: "Phản hồi mới", teacher: "Giáo viên mới đăng ký", completed: "Hoàn thành học tập", loading: "Đang tải thông báo…", failed: "Không thể tải thông báo.", retry: "Thử lại" },
};
function relativeTime(value, language) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  const units = [[31536000, "year", "năm"], [2592000, "month", "tháng"], [86400, "day", "ngày"], [3600, "hour", "giờ"], [60, "minute", "phút"]];
  const [size, en, vi] = units.find(([amount]) => seconds >= amount) || [1, "minute", "phút"];
  const count = Math.max(1, Math.floor(seconds / size));
  if (language === "VI") return `${count} ${vi} trước`;
  return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(-count, en);
}

export function NotificationBell({ userEmail, role }) {
  const navigate = useNavigate();
  const { preferences } = useSettings();
  const language = preferences.language === "VI" ? "VI" : "EN";
  const text = copy[language.toLowerCase()];
  const rootRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(() => { try { return localStorage.getItem("plavsky-notification-sound") !== "off"; } catch { return true; } });
  const previousUnreadIds = useRef(null);
  const refresh = useCallback(async () => {
    if (!userEmail) return;
    setLoading(true); setError("");
    try {
      const [nextItems, count] = await Promise.all([
        notificationRepository.listByUser(userEmail),
        notificationRepository.getUnreadCount(userEmail),
      ]);
      setItems(nextItems);
      setUnread(count);
      const unreadIds = nextItems.filter((item) => !item.readAt).map((item) => item.id);
      if (previousUnreadIds.current && unreadIds.some((id) => !previousUnreadIds.current.has(id)) && soundEnabled) playNotificationChime();
      previousUnreadIds.current = new Set(unreadIds);
    } catch { setError(text.failed); }
    finally { setLoading(false); }
  }, [userEmail, soundEnabled, text.failed]);
  useEffect(() => {
    refresh();
    const handleChange = () => refresh();
    const handleStorage = (event) => { if (!event.key || event.key === "plavsky-notifications") refresh(); };
    document.addEventListener(NOTIFICATION_CHANGE_EVENT, handleChange);
    window.addEventListener("storage", handleStorage);
    return () => { document.removeEventListener(NOTIFICATION_CHANGE_EVENT, handleChange); window.removeEventListener("storage", handleStorage); };
  }, [refresh]);
  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => { if (!rootRef.current?.contains(event.target)) setOpen(false); };
    const onKey = (event) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onPointer); document.removeEventListener("keydown", onKey); };
  }, [open]);
  const markAll = async () => { try { await notificationRepository.markAllAsRead(userEmail); await refresh(); } catch { setError(text.failed); } };
  const toggleSound = () => { resumeNotificationAudio(); setSoundEnabled((enabled) => { const next = !enabled; try { localStorage.setItem("plavsky-notification-sound", next ? "on" : "off"); } catch {} return next; }); };
  const openNotification = async (item) => {
    try {
      if (!item.readAt) await notificationRepository.markAsRead(item.id, userEmail);
      await refresh();
      setOpen(false);
      navigate(item.route || "/dashboard", { state: { notificationTargetId: item.targetId || item.focusId || item.entityId || null, notificationEntityId: item.entityId || null, notificationFocusId: item.focusId || null, notificationAction: item.action || null, notificationNonce: Date.now() } });
    } catch { setError(text.failed); }
  };
  return <div className="notification-bell" ref={rootRef}>
    <button className="notification-bell-trigger" type="button" aria-label={`${text.title}${unread ? `, ${unread} ${text.unread}` : ""}`} aria-expanded={open} aria-haspopup="dialog" onClick={() => { resumeNotificationAudio(); setOpen((value) => !value); }}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
      {unread > 0 && <span className="notification-count" aria-label={`${unread} unread notifications`}>{unread > 99 ? "99+" : unread}</span>}
    </button>
    {open && <section className="notification-popover" role="dialog" aria-label={text.title}>
      <header className="notification-popover-header"><h2>{text.title}</h2><div className="notification-header-actions"><button type="button" className="notification-sound-toggle" aria-label={soundEnabled ? text.mute : text.unmute} onClick={toggleSound}>{soundEnabled ? "♫" : "♪"} {soundEnabled ? text.mute : text.unmute}</button>{unread > 0 && <button type="button" onClick={markAll}>{text.markAll}</button>}</div></header>
      <div className="notification-list">
        {loading ? <p className="notification-empty" role="status">{text.loading}</p> : error ? <div className="notification-empty" role="alert"><p>{error}</p><button type="button" onClick={refresh}>{text.retry}</button></div> : items.length === 0 ? <p className="notification-empty">{text.empty}</p> : items.map((item) => <button type="button" className={`notification-item ${item.readAt ? "is-read" : "is-unread"}`} key={item.id} onClick={() => openNotification(item)}>
          <span className="notification-unread-dot" aria-hidden="true" />
          <span className="notification-item-copy"><b>{item.title?.[language.toLowerCase()] || item.title?.en || text.title}</b><span>{item.body?.[language.toLowerCase()] || item.body?.en}</span><time dateTime={item.createdAt}>{relativeTime(item.createdAt, language)}</time></span>
        </button>)}
      </div>
    </section>}
  </div>;
}
