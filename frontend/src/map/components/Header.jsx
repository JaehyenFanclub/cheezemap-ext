import { useEffect, useRef } from "react";
import { useApp } from "../AppContext.jsx";
import { useAuth } from "../AuthContext.jsx";
import Avatar from "./Avatar.jsx";
import SearchBox from "./SearchBox.jsx";
import WeatherButton from "./WeatherButton.jsx";
import { MessageButton } from "./MessageModals.jsx";
import { LANGUAGES } from "../../i18n.js";

export default function Header({ menuOpen, onToggleSidebar, onHome, onSearch }) {
    const { language, setLanguage, t, darkMode, toggleDarkMode, openModal } = useApp();
    const { user, refreshUser, resetLocalSession } = useAuth();

    // 프로필을 누르면 최신 회원 정보로 마이페이지를 연다. 실패하면 로그인부터 다시.
    const openMyPage = async () => {
        try {
            await refreshUser();
            openModal("mypage");
        } catch (error) {
            console.error("마이페이지 조회 실패:", error);
            resetLocalSession();
            openModal("login");
        }
    };
    const actionsRef = useRef(null);

    // 모바일 메뉴 위쪽 여백을 헤더 버튼 묶음의 실제 높이에 맞춘다 (로그인 여부에 따라 높이가 다름).
    useEffect(() => {
        const actions = actionsRef.current;
        if (!actions || !window.ResizeObserver) return;
        const observer = new ResizeObserver(() => {
            if (actions.offsetHeight > 0) {
                document.documentElement.style.setProperty("--mobile-actions-height", `${actions.offsetHeight}px`);
            }
        });
        observer.observe(actions);
        return () => observer.disconnect();
    }, []);

    return (
        <header className="header">
            <button type="button" className="menu-button" aria-label={t(menuOpen ? "menu.close" : "menu.open")} aria-expanded={!!menuOpen} onClick={onToggleSidebar}>
                <i className={`ti ${menuOpen ? "ti-x" : "ti-menu-2"}`} aria-hidden="true"></i>
            </button>

            <a href="/" className="brand" aria-label="CHEESE MAP" onClick={event => { event.preventDefault(); onHome(); }}>
                <img src="/png/cheese-map-logo.png" className="brand-logo" alt="" />
                <span>
                    <strong>CHEESE MAP</strong>
                    <small>チーズマップ</small>
                </span>
            </a>

            <SearchBox onSearch={onSearch} />

            <div className="header-actions" ref={actionsRef}>
                <WeatherButton />

                <div className="header-language-switcher" role="group" aria-label="Language">
                    {LANGUAGES.map(([code, text]) => (
                        <button
                            key={code}
                            type="button"
                            className={`header-language-option${code === language ? " active" : ""}`}
                            data-header-language={code}
                            aria-pressed={code === language}
                            onClick={() => setLanguage(code)}
                        >
                            {text}
                        </button>
                    ))}
                </div>

                <button
                    type="button"
                    className="icon-button"
                    aria-label={t(darkMode ? "common.light" : "common.dark")}
                    title={t(darkMode ? "common.light" : "common.dark")}
                    onClick={toggleDarkMode}
                >
                    <i className={`ti ${darkMode ? "ti-sun" : "ti-moon"}`}></i>
                </button>

                <MessageButton />

                {user ? (
                    <button type="button" className="profile-button" aria-label={user.nickname} onClick={openMyPage}>
                        <Avatar photoUrl={user.photoUrl} className="profile-avatar" imageClassName="header-profile-avatar-image" />
                        <span className="profile-name">{user.nickname}</span>
                    </button>
                ) : (
                    <button type="button" className="login-button" onClick={() => openModal("login")}>
                        {t("auth.login")}
                    </button>
                )}
            </div>
        </header>
    );
}
