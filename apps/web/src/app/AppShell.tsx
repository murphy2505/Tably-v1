import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { NAV, filterByRole } from "./nav";
import ToastHost from "../ui/ToastHost";

export default function AppShell() {
  const [expanded, setExpanded] = useState(false);
  const location = useLocation();
  const nav = filterByRole(NAV);
  const navigate = useNavigate();
  const hasGlobalBar = !location.pathname.startsWith("/pos");

  // Allow external triggers (e.g., POS bottombar) to open/close/toggle the rail
  useEffect(() => {
    const open = () => setExpanded(true);
    const close = () => setExpanded(false);
    const toggle = () => setExpanded((v) => !v);
    window.addEventListener("app:rail-open", open);
    window.addEventListener("app:rail-close", close);
    window.addEventListener("app:rail-toggle", toggle);
    return () => {
      window.removeEventListener("app:rail-open", open);
      window.removeEventListener("app:rail-close", close);
      window.removeEventListener("app:rail-toggle", toggle);
    };
  }, []);

  return (
    <div className={`app-shell ${expanded ? "rail-expanded" : "rail-collapsed"} ${hasGlobalBar ? "has-global-bar" : ""}`}>
      <ToastHost />
      {/* Left rail */}
      <aside className="rail" id="app-rail">
        <div className="rail-top">
          <div
            className="rail-hamburger-logo"
            role="button"
            tabIndex={0}
            onClick={() => setExpanded((v) => !v)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setExpanded((v) => !v);
              }
            }}
            aria-label={expanded ? "Menu inklappen" : "Menu uitklappen"}
            aria-expanded={expanded}
            aria-controls="app-rail"
          >
            <span className="rail-hamburger-icon" aria-hidden>
              {expanded ? (
                <X size={20} strokeWidth={1.75} />
              ) : (
                <Menu size={20} strokeWidth={1.75} />
              )}
            </span>
            <Link
              to="/pos"
              className="rail-logo-text"
              onClick={(e) => e.stopPropagation()}
            >
              Tably
            </Link>
          </div>
        </div>

        {expanded && (
          <nav className="rail-nav">
            {nav.map((item) => {
              const active =
                location.pathname === item.path ||
                location.pathname.startsWith(item.path + "/");

              return (
                <div key={item.path}>
                  <NavLink
                    to={item.path}
                    className={() => `rail-item ${active ? "rail-active" : ""}`}
                  >
                    <span className="rail-icon" aria-hidden>
                      <item.icon size={20} strokeWidth={1.75} />
                    </span>

                    {expanded && (
                      <span className="rail-label">{item.label}</span>
                    )}
                  </NavLink>

                  {expanded && item.children && location.pathname.startsWith(item.path) && (
                    <div className="rail-children">
                      {item.children.map((c) => (
                        <NavLink
                          key={c.path}
                          to={c.path}
                          className={({ isActive }) => `rail-child ${isActive ? "rail-active" : ""}`}
                        >
                          <span className="rail-icon" aria-hidden>
                            <c.icon size={18} strokeWidth={1.75} />
                          </span>
                          <span className="rail-label">{c.label}</span>
                        </NavLink>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        )}
      </aside>

      {/* Backdrop for overlay drawer */}
      {expanded && (
        <div
          className="rail-backdrop"
          onClick={() => setExpanded(false)}
          aria-hidden
        />
      )}

      {/* Main content */}
      <main className="app-main">
        <Outlet />
      </main>

      {/* Global Bottom Bar — visible outside POS only */}
      {hasGlobalBar && (
        <div className="global-bottombar">
          <button
            className="bar-btn menu-btn"
            onClick={() => {
              window.dispatchEvent(new Event("app:rail-toggle"));
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Menu size={16} strokeWidth={1.75} /> Menu
            </span>
          </button>

          <button
            className="bar-btn"
            onClick={() => navigate("/pos")}
          >
            POS
          </button>
        </div>
      )}
    </div>
  );
}
