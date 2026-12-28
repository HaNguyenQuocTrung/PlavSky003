export function canAccessPlavSkyAI(role, placement = "standalone") {
  if (placement === "embedded" || placement === "compact") return role === "Student";
  return ["Student", "Teacher", "Parent"].includes(role);
}
