import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useLocation } from "react-router-dom";
import { useDemo } from "./DemoContext";

const STORAGE_KEY = "plavsky-ui-preferences";
const DEFAULT_PREFERENCES = {
  schemaVersion: 1,
  language: "EN",
  theme: "dark",
};
const SettingsContext = createContext(null);

export function validateSettingsPreferences(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (value.schemaVersion !== 1) return null;
  if (!["VI", "EN"].includes(value.language)) return null;
  if (!["dark", "light", "auto"].includes(value.theme)) return null;
  return {
    schemaVersion: 1,
    language: value.language,
    theme: value.theme,
  };
}

export function resolveTheme(theme, prefersDark) {
  if (theme === "auto") return prefersDark ? "dark" : "light";
  return theme === "light" ? "light" : "dark";
}

export function readSettingsPreferences(storage) {
  try {
    const raw = (storage ?? globalThis.localStorage)?.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    return validateSettingsPreferences(JSON.parse(raw)) || {
      ...DEFAULT_PREFERENCES,
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

const translations = {
  EN: {
    overview: "Overview", classrooms: "Classrooms", assignments: "Assignments",
    goals: "My Goals", learningPaths: "Learning paths", mejin: "Mejin AI Tutor",
    practice: "Practice", quizzes: "Quizzes", progress: "Progress", history: "History",
    accounts: "Accounts", connections: "Parent–Student Connections", questions: "Questions",
    feedback: "Feedback", registrationCodes: "Registration Codes", activity: "Activity History",
    questionBank: "Question Bank", analytics: "Analytics", studentConnections: "Student connections",
    learningOverview: "Learning overview", learningGoals: "Learning goals", profile: "Profile",
    settings: "Settings", logout: "Log out", demoWorkspace: "Demo workspace",
    settingsTitle: "Settings", settingsDescription: "Manage your interface preferences and demo account.",
    language: "Language", languageDescription: "Choose the interface language.",
    appearance: "Appearance", appearanceDescription: "Dark is the default studio appearance.",
    account: "Account", accountDescription: "Your current demo account identity.",
    accountId: "Account ID", studentId: "Student ID", changePassword: "Change Password",
    passwordDescription: "Preview password validation and confirmation.", currentPassword: "Current password",
    newPassword: "New password", confirmPassword: "Confirm new password", previewPassword: "Preview password change",
    twoStep: "2-Step Verification", twoStepDescription: "Preview an authenticator setup and backup codes.",
    previewDisabled: "Preview disabled", previewEnabled: "Preview enabled", session: "Active Session",
    sessionDescription: "Review this browser tab's demo session.", currentSession: "Current browser session",
    current: "Current", signOut: "Sign out", resetWorkspace: "Reset Demo Workspace",
    resetDescription: "Clear local demo accounts, learning records, classrooms, assignments, and goals.",
    resetButton: "Reset demo workspace", resetQuestion: "Reset all local demo workspace data?",
    resetExplanation: "This signs you out and clears demo records. Your language and appearance preferences will remain.",
    cancel: "Cancel", confirmReset: "Confirm reset", done: "Done", backupCodes: "Backup codes · preview only",
    previewSecret: "Simulated authenticator secret", previewOnly: "These values are cleared when Settings closes and cannot authenticate an account.",
    sessionNote: "Remote session listing and revocation are simulated. This browser demo does not manage server sessions.",
    previewSwitchNote: "This switch changes only this open settings preview.",
    previewPasswordButton: "Preview password change", sessionStarted: "Started",
    studentWorkspace: "LEARN", teacherWorkspace: "TEACHER WORKSPACE", parentWorkspace: "PARENT WORKSPACE", adminWorkspace: "ADMIN WORKSPACE",
    demoAccount: "demo account", keepMoving: "Keep moving forward.", continueNode: "Continue your current node or open a curriculum section.",
    browsePaths: "Browse paths", totalXp: "TOTAL XP", lessonsComplete: "LESSONS COMPLETE", quizzesPassed: "QUIZZES PASSED", currentPath: "CURRENT PATH",
    pickUp: "PICK UP WHERE YOU LEFT OFF", viewCurriculum: "View curriculum", completed: "Completed", readyContinue: "Ready to continue", upNext: "Up next", continue: "CONTINUE", start: "START",
    nodesComplete: "nodes complete", yourCurriculum: "YOUR CURRICULUM", learningPaths: "Learning paths", browseAll: "Browse all", recentActivity: "Recent activity", openHistory: "Open history", noActivity: "No activity recorded yet", completeLesson: "Complete a lesson to add the first entry.",
    welcome: "Welcome", manageClassrooms: "Manage classrooms", teacherIntro: "Create classes, review requests, and invite Students.", classroomManagement: "Classroom management", students: "Students", classPerformance: "Class performance",
    parentConnections: "Parent connections", parentConnectionsDescription: "Approve a Parent before sharing your learning overview. Your Student ID is required to send a request.",
    noParentConnectionRequests: "No Parent connection requests", parentConnectionRequestsHelp: "Requests will appear here when a Parent enters your Student ID. Your learning data remains private unless you approve.",
    parentAccount: "Parent account", approveParentOverview: "Approve to share your learning overview with this Parent.", approve: "Approve", reject: "Reject",
    parentCanViewOverview: "This Parent can view your learning overview.", disconnectParent: "Disconnect Parent", rejectedParentConnection: "You rejected this connection request.",
    pending: "Pending", approved: "Approved", rejected: "Rejected", parentConnectionResponseUnavailable: "This connection response is not available.",
    parentConnectionNoLongerPending: "This request is no longer pending.", alreadyConnectedToAnotherParent: "You are already connected to another Parent.",
    parentNoConnections: "No approved Student connections", parentNoConnectionsHelp: "Submit a connection request using the Student ID. Once the Student approves, their learning overview will appear here.",
    parentIntro: "Monitor learning progress and support each connected Student.", connectedStudents: "Connected Students", connectStudent: "Connect with a Student", connectStudentHelp: "Enter the Student ID shared by the learner. Learning details stay private until approval.", sendRequest: "Send request", viewingStudent: "Viewing Student", learningProgress: "Learning Progress", quizResults: "Quiz Results", practiceActivity: "Practice Activity", recentLearningActivities: "Recent Learning Activities",
    adminManagement: "ADMIN MANAGEMENT", managementOverview: "Management overview.", managementDescription: "Current account, question, and feedback records in this demo.",
    feedbackButton: "Feedback", feedbackEyebrow: "HELP US IMPROVE", shareFeedback: "Share feedback", closeFeedback: "Close feedback form", feedbackLocal: "Saved locally in this browser. Sign-in is not required.",
    category: "Category", chooseCategory: "Choose a category", subject: "Subject", description: "Description", submitFeedback: "Submit feedback", saving: "Saving…",
    feedbackRequired: "Choose a category and complete the subject and description.", feedbackThanks: "Thank you. Your feedback has been saved in this browser.",
    bugReport: "Bug Report", featureRequest: "Feature Request", uiImprovement: "UI/UX Improvement", contentIssue: "Content Issue", other: "Other",
    goalDeadlinePast: "The deadline cannot be in the past.",
    demoPreview: "Demo Preview (client-side simulation)", closeSettings: "Close settings",
    demoAccountFallback: "Demo account", noEmail: "No email available", notAssigned: "Not assigned",
    browserSession: "Browser session", preferenceStorageError: "Your preference is active for this visit, but browser storage could not save it.",
    passwordEnterCurrent: "Enter the current password to preview this flow.", passwordLength: "Use at least 12 characters for the new password.",
    passwordComplexity: "Include at least one uppercase letter, one lowercase letter, and one number.",
    passwordMismatch: "The new password and confirmation do not match.", passwordPreviewDone: "Demo preview complete. No password was changed or saved.",
    languageGroup: "Language", appearanceGroup: "Appearance", themeDark: "Dark", themeLight: "Light", themeAuto: "Auto",
  },
  VI: {
    overview: "Tổng quan", classrooms: "Lớp học", assignments: "Bài tập",
    goals: "Mục tiêu của tôi", learningPaths: "Lộ trình học", mejin: "Gia sư AI Mejin",
    practice: "Luyện tập", quizzes: "Bài kiểm tra", progress: "Tiến độ", history: "Lịch sử",
    accounts: "Tài khoản", connections: "Kết nối Phụ huynh–Học sinh", questions: "Câu hỏi",
    feedback: "Phản hồi", registrationCodes: "Mã đăng ký", activity: "Lịch sử hoạt động",
    questionBank: "Ngân hàng câu hỏi", analytics: "Phân tích", studentConnections: "Kết nối học sinh",
    learningOverview: "Tổng quan học tập", learningGoals: "Mục tiêu học tập", profile: "Hồ sơ",
    settings: "Cài đặt", logout: "Đăng xuất", demoWorkspace: "Không gian bản demo",
    settingsTitle: "Cài đặt", settingsDescription: "Quản lý tùy chọn giao diện và tài khoản bản demo.",
    language: "Ngôn ngữ", languageDescription: "Chọn ngôn ngữ giao diện.",
    appearance: "Giao diện", appearanceDescription: "Giao diện tối là mặc định của không gian làm việc.",
    account: "Tài khoản", accountDescription: "Thông tin tài khoản bản demo hiện tại.",
    accountId: "Mã tài khoản", studentId: "Mã học sinh", changePassword: "Đổi mật khẩu",
    passwordDescription: "Xem trước quy trình kiểm tra và xác nhận mật khẩu.", currentPassword: "Mật khẩu hiện tại",
    newPassword: "Mật khẩu mới", confirmPassword: "Xác nhận mật khẩu mới", previewPassword: "Xem trước thao tác đổi mật khẩu",
    twoStep: "Xác minh 2 bước", twoStepDescription: "Xem trước thiết lập ứng dụng xác thực và mã dự phòng.",
    previewDisabled: "Bản xem trước đã tắt", previewEnabled: "Bản xem trước đã bật", session: "Phiên hoạt động",
    sessionDescription: "Thông tin phiên demo của tab trình duyệt này.", currentSession: "Phiên trình duyệt hiện tại",
    current: "Hiện tại", signOut: "Đăng xuất", resetWorkspace: "Đặt lại không gian demo",
    resetDescription: "Xóa tài khoản demo, dữ liệu học tập, lớp học, bài tập và mục tiêu trên thiết bị này.",
    resetButton: "Đặt lại không gian demo", resetQuestion: "Đặt lại toàn bộ dữ liệu không gian demo trên thiết bị này?",
    resetExplanation: "Thao tác sẽ đăng xuất và xóa dữ liệu demo. Tùy chọn ngôn ngữ và giao diện vẫn được giữ.",
    cancel: "Hủy", confirmReset: "Xác nhận đặt lại", done: "Hoàn tất", backupCodes: "Mã dự phòng · chỉ xem trước",
    previewSecret: "Mã bí mật ứng dụng xác thực mô phỏng", previewOnly: "Các giá trị này sẽ bị xóa khi đóng Cài đặt và không thể xác thực tài khoản.",
    sessionNote: "Danh sách và thao tác thu hồi phiên từ xa chỉ là mô phỏng. Bản demo này không quản lý phiên máy chủ.",
    previewSwitchNote: "Công tắc này chỉ thay đổi bản xem trước đang mở.",
    previewPasswordButton: "Xem trước thao tác đổi mật khẩu", sessionStarted: "Bắt đầu lúc",
    studentWorkspace: "HỌC TẬP", teacherWorkspace: "KHÔNG GIAN GIÁO VIÊN", parentWorkspace: "KHÔNG GIAN PHỤ HUYNH", adminWorkspace: "KHÔNG GIAN QUẢN TRỊ",
    demoAccount: "tài khoản demo", keepMoving: "Tiếp tục tiến về phía trước.", continueNode: "Tiếp tục bài học hiện tại hoặc mở một lộ trình.",
    browsePaths: "Xem lộ trình", totalXp: "TỔNG XP", lessonsComplete: "BÀI HỌC HOÀN THÀNH", quizzesPassed: "BÀI KIỂM TRA ĐẠT", currentPath: "LỘ TRÌNH HIỆN TẠI",
    pickUp: "TIẾP TỤC NƠI BẠN ĐANG HỌC", viewCurriculum: "Xem nội dung học", completed: "Đã hoàn thành", readyContinue: "Sẵn sàng tiếp tục", upNext: "Tiếp theo", continue: "TIẾP TỤC", start: "BẮT ĐẦU",
    nodesComplete: "bài đã hoàn thành", yourCurriculum: "LỘ TRÌNH CỦA BẠN", learningPaths: "Lộ trình học", browseAll: "Xem tất cả", recentActivity: "Hoạt động gần đây", openHistory: "Mở lịch sử", noActivity: "Chưa có hoạt động", completeLesson: "Hoàn thành một bài học để thêm hoạt động đầu tiên.",
    welcome: "Chào mừng", manageClassrooms: "Quản lý lớp học", teacherIntro: "Tạo lớp, xem yêu cầu và mời học sinh.", classroomManagement: "Quản lý lớp học", students: "Học sinh", classPerformance: "Hiệu quả lớp học",
    parentConnections: "Kết nối phụ huynh", parentConnectionsDescription: "Phê duyệt yêu cầu kết nối của phụ huynh trước khi chia sẻ tổng quan học tập. Phụ huynh cần mã học sinh của bạn để gửi yêu cầu.",
    noParentConnectionRequests: "Chưa có yêu cầu kết nối từ phụ huynh", parentConnectionRequestsHelp: "Yêu cầu sẽ xuất hiện khi phụ huynh nhập mã học sinh của bạn. Dữ liệu học tập vẫn được giữ riêng tư cho đến khi bạn phê duyệt.",
    parentAccount: "Tài khoản phụ huynh", approveParentOverview: "Phê duyệt để chia sẻ tổng quan học tập với phụ huynh này.", approve: "Phê duyệt", reject: "Từ chối",
    parentCanViewOverview: "Phụ huynh này có thể xem tổng quan học tập của bạn.", disconnectParent: "Ngắt kết nối phụ huynh", rejectedParentConnection: "Bạn đã từ chối yêu cầu kết nối này.",
    pending: "Đang chờ", approved: "Đã phê duyệt", rejected: "Đã từ chối", parentConnectionResponseUnavailable: "Không thể phản hồi yêu cầu kết nối này.",
    parentConnectionNoLongerPending: "Yêu cầu này không còn ở trạng thái chờ.", alreadyConnectedToAnotherParent: "Bạn đã kết nối với một phụ huynh khác.",
    parentIntro: "Theo dõi tiến độ và hỗ trợ từng học sinh đã kết nối.", connectedStudents: "Học sinh đã kết nối", connectStudent: "Kết nối với học sinh", connectStudentHelp: "Nhập mã học sinh do người học chia sẻ. Thông tin học tập được giữ riêng tư cho đến khi được phê duyệt.", sendRequest: "Gửi yêu cầu", viewingStudent: "Đang xem học sinh", learningProgress: "Tiến độ học tập", quizResults: "Kết quả kiểm tra", practiceActivity: "Hoạt động luyện tập", recentLearningActivities: "Hoạt động học gần đây",
    parentNoConnections: "Chưa có kết nối học sinh được phê duyệt", parentNoConnectionsHelp: "Gửi yêu cầu kết nối bằng mã học sinh. Khi học sinh phê duyệt, tổng quan học tập của các em sẽ hiển thị tại đây.",
    adminManagement: "QUẢN TRỊ HỆ THỐNG", managementOverview: "Tổng quan quản lý.", managementDescription: "Thông tin tài khoản, câu hỏi và phản hồi trong bản demo này.",
    feedbackButton: "Phản hồi", feedbackEyebrow: "GIÚP CHÚNG TÔI CẢI THIỆN", shareFeedback: "Gửi phản hồi", closeFeedback: "Đóng biểu mẫu phản hồi", feedbackLocal: "Được lưu trong trình duyệt này. Không cần đăng nhập.",
    category: "Danh mục", chooseCategory: "Chọn danh mục", subject: "Tiêu đề", description: "Mô tả", submitFeedback: "Gửi phản hồi", saving: "Đang lưu…",
    feedbackRequired: "Hãy chọn danh mục và nhập tiêu đề cùng mô tả.", feedbackThanks: "Cảm ơn bạn. Phản hồi đã được lưu trong trình duyệt này.",
    bugReport: "Báo lỗi", featureRequest: "Yêu cầu tính năng", uiImprovement: "Cải thiện giao diện/trải nghiệm", contentIssue: "Lỗi nội dung", other: "Khác",
    goalDeadlinePast: "Hạn chót không được nằm trong quá khứ.",
    demoPreview: "Bản xem trước (mô phỏng trên thiết bị)", closeSettings: "Đóng cài đặt",
    demoAccountFallback: "Tài khoản demo", noEmail: "Chưa có email", notAssigned: "Chưa được cấp",
    browserSession: "Phiên trình duyệt", preferenceStorageError: "Tùy chọn đang có hiệu lực trong lần truy cập này nhưng không thể lưu vào bộ nhớ trình duyệt.",
    passwordEnterCurrent: "Nhập mật khẩu hiện tại để xem trước quy trình này.", passwordLength: "Mật khẩu mới cần có ít nhất 12 ký tự.",
    passwordComplexity: "Bao gồm ít nhất một chữ hoa, một chữ thường và một chữ số.",
    passwordMismatch: "Mật khẩu mới và phần xác nhận không khớp.", passwordPreviewDone: "Đã hoàn tất bản xem trước. Mật khẩu không được thay đổi hoặc lưu lại.",
    languageGroup: "Ngôn ngữ", appearanceGroup: "Giao diện", themeDark: "Tối", themeLight: "Sáng", themeAuto: "Tự động",
  },
};

export function SettingsProvider({ children }) {
  const { state } = useDemo();
  const { pathname } = useLocation();
  const publicRoute = ["/", "/about", "/contact", "/login", "/register", "/forgot-password", "/admin-bootstrap"].includes(pathname);
  const authenticated = !publicRoute && state.authenticated === true && ["Student", "Teacher", "Parent", "Admin"].includes(state.profile?.role);
  const [preferences, setPreferences] = useState(readSettingsPreferences);
  const [storageError, setStorageError] = useState(false);

  const updatePreference = useCallback((key, value) => {
    setPreferences((current) => {
      const next = validateSettingsPreferences({ ...current, [key]: value });
      if (!next) return current;
      return next;
    });
  }, []);

  useEffect(() => {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(preferences));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [preferences]);

  useEffect(() => {
    const applyTheme = () => {
      const prefersDark = globalThis.matchMedia?.("(prefers-color-scheme: dark)")?.matches ?? true;
      const resolved = authenticated ? resolveTheme(preferences.theme, prefersDark) : "light";
      document.documentElement.dataset.theme = resolved;
      document.documentElement.style.colorScheme = resolved;
    };
    applyTheme();
    const media = globalThis.matchMedia?.("(prefers-color-scheme: dark)");
    media?.addEventListener?.("change", applyTheme);
    return () => media?.removeEventListener?.("change", applyTheme);
  }, [preferences.theme, authenticated]);

  useEffect(() => {
    const syncPreferences = (event) => {
      if (event.key !== STORAGE_KEY) return;
      if (!event.newValue) {
        setPreferences({ ...DEFAULT_PREFERENCES });
        return;
      }
      try {
        const parsed = validateSettingsPreferences(JSON.parse(event.newValue));
        if (parsed) setPreferences(parsed);
      } catch {
        setPreferences({ ...DEFAULT_PREFERENCES });
      }
    };
    globalThis.addEventListener?.("storage", syncPreferences);
    return () => globalThis.removeEventListener?.("storage", syncPreferences);
  }, []);

  const t = useCallback((key) => translations[preferences.language]?.[key] || translations.EN[key] || key, [preferences.language]);
  const value = useMemo(() => ({
    preferences,
    setLanguage: (language) => updatePreference("language", language),
    setTheme: (theme) => updatePreference("theme", theme),
    storageError,
    t,
  }), [preferences, updatePreference, storageError, t]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export const useSettings = () => {
  const value = useContext(SettingsContext);
  if (!value) throw new Error("useSettings must be used within SettingsProvider");
  return value;
};

export const useUiText = () => {
  const { preferences } = useSettings();
  return useCallback((english, vietnamese) =>
    preferences.language === "VI" ? vietnamese : english,
  [preferences.language]);
};
