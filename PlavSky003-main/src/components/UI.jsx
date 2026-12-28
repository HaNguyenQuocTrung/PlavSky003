import { Link } from "react-router-dom";
export function Button({
  children,
  variant = "primary",
  to,
  className = "",
  ...props
}) {
  const cn = `button ${variant} ${className}`;
  return to ? (
    <Link className={cn} to={to} {...props}>
      {children}
    </Link>
  ) : (
    <button className={cn} {...props}>
      {children}
    </button>
  );
}
export function Card({ children, className = "", ...props }) {
  return <section className={`card ${className}`} {...props}>{children}</section>;
}
export function ProgressBar({ value = 0, label }) {
  return (
    <div className="progress-wrap">
      {label && (
        <div className="progress-label">
          <span>{label}</span>
          <b>{value}%</b>
        </div>
      )}
      <div className="progress">
        <i style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}
export function Badge({ children }) {
  return <span className="badge">{children}</span>;
}
export function Empty({ title, children }) {
  return (
    <div className="empty">
      <span>✦</span>
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
