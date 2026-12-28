import { forwardRef } from "react";
import { useApp } from "../AppContext.jsx";

const MENU = [
    ["home", "ti-home", "menu.home"],
    ["favorite", "ti-cheese", "menu.favorite"],
    ["group", "ti-users-group", "menu.group"],
    ["schedule", "ti-sparkles", "menu.schedule"]
];

const CATEGORIES = [
    ["all", "ti-cheese", "category.all"],
    ["food", "ti-bowl-chopsticks", "category.food"],
    ["cafe", "ti-coffee", "category.cafe"],
    ["convenience", "ti-building-store", "category.convenience"],
    ["tour", "ti-camera", "category.tour"],
    ["transport", "ti-train", "category.transport"]
];

const Sidebar = forwardRef(function Sidebar(
    { open, panel, onPanel, category, onCategory, traffic, onTraffic, wheelchair, onWheelchair },
    ref
) {
    const { t, openModal } = useApp();

    return (
        <aside className={`sidebar${open ? " open" : ""}`} ref={ref}>
            <div className="sidebar-section menu-section">
                <nav className="side-menu" aria-label={t("menu.main")}>
                    {MENU.map(([key, icon, label]) => (
                        <button
                            key={key}
                            type="button"
                            data-panel={key}
                            className={`side-item${panel === key ? " active" : ""}`}
                            onClick={() => onPanel(key)}
                        >
                            <span className="side-icon"><i className={`ti ${icon}`}></i></span>
                            <span className="side-copy"><strong>{t(label)}</strong></span>
                        </button>
                    ))}
                </nav>
            </div>

            <div className="sidebar-section">
                <p className="section-title">{t("category.title")}</p>
                <div className="category-list">
                    {CATEGORIES.map(([key, icon, label]) => (
                        <button
                            key={key}
                            type="button"
                            className={`category-item${category === key ? " active" : ""}`}
                            onClick={() => onCategory(key)}
                        >
                            <span className="category-icon"><i className={`ti ${icon}`}></i></span>
                            <span>{t(label)}</span>
                        </button>
                    ))}
                </div>
            </div>

            <div className="sidebar-section">
                <p className="section-title">{t("layer.title")}</p>
                <label className="switch-row">
                    <span>{t("layer.traffic")}</span>
                    <input type="checkbox" checked={traffic} onChange={event => onTraffic(event.target.checked)} />
                    <span className="switch"></span>
                </label>
                <label className="switch-row">
                    <span>{t("layer.wheelchair")}</span>
                    <input type="checkbox" checked={wheelchair} onChange={event => onWheelchair(event.target.checked)} />
                    <span className="switch"></span>
                </label>
            </div>

            <div className="sidebar-footer">
                <button type="button" id="settingsButton" onClick={() => openModal("settings")}>
                    <i className="ti ti-settings"></i>
                    <span>{t("common.settings")}</span>
                </button>
            </div>
        </aside>
    );
});

export default Sidebar;
