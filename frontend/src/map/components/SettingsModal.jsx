import { useEffect, useRef, useState } from "react";
import { apiRequest, getAuthToken } from "../../api.js";
import { useApp } from "../AppContext.jsx";
import { useAuth } from "../AuthContext.jsx";
import { STORAGE_KEYS, readStorage, writeStorage } from "../storage.js";
import Modal from "./Modal.jsx";

const DEFAULT_SETTINGS = { recommendVisible: true, recommendBasis: "gender" };

const TEXT = {
    ko: {
        title: "설정", description: "추천 표시와 저장 데이터를 관리할 수 있어요.",
        recommendSection: "추천", recommendVisible: "추천 장소 표시", recommendVisibleDesc: "지도 아래의 주변 추천 장소를 표시합니다.",
        dataSection: "데이터 관리",
        clearSearch: "최근 검색 기록 삭제", clearSearchDesc: "이 브라우저에 저장된 최근 검색어를 삭제합니다.",
        resetData: "저장 데이터 초기화", resetDataDesc: "좋아요, 즐겨찾기와 추천 설정을 초기화합니다.",
        cleared: "최근 검색 기록을 삭제했습니다.", noHistory: "삭제할 최근 검색 기록이 없습니다.",
        resetConfirm: "좋아요, 즐겨찾기와 추천 설정을 초기화할까요?", resetDone: "저장 데이터를 초기화했습니다.",
        deleteAccount: "회원 탈퇴", deleteAccountDesc: "계정과 서버에 저장된 회원 정보를 영구적으로 삭제합니다.",
        deleteAccountConfirm: "정말 회원 탈퇴할까요? 계정은 복구할 수 없습니다.", deleteAccountDone: "회원 탈퇴가 완료되었습니다.",
        loginRequired: "회원 탈퇴하려면 로그인이 필요합니다."
    },
    ja: {
        title: "設定", description: "おすすめ方法と保存データを管理できます。",
        recommendSection: "おすすめ", recommendVisible: "おすすめスポットを表示", recommendVisibleDesc: "地図下部の周辺おすすめスポットを表示します。",
        dataSection: "データ管理",
        clearSearch: "最近の検索履歴を削除", clearSearchDesc: "このブラウザに保存された検索履歴を削除します。",
        resetData: "保存データを初期化", resetDataDesc: "いいね・お気に入り・おすすめ設定を初期化します。",
        cleared: "最近の検索履歴を削除しました。", noHistory: "削除する検索履歴がありません。",
        resetConfirm: "いいね・お気に入り・おすすめ設定を初期化しますか？", resetDone: "保存データを初期化しました。",
        deleteAccount: "退会", deleteAccountDesc: "アカウントとサーバーに保存された会員情報を完全に削除します。",
        deleteAccountConfirm: "本当に退会しますか？アカウントは復元できません。", deleteAccountDone: "退会が完了しました。",
        loginRequired: "退会するにはログインが必要です。"
    },
    en: {
        title: "Settings", description: "Manage recommendations and saved data.",
        recommendSection: "Recommendations", recommendVisible: "Show recommended places", recommendVisibleDesc: "Show the nearby recommendations panel on the map.",
        dataSection: "Data",
        clearSearch: "Clear recent searches", clearSearchDesc: "Delete recent searches saved in this browser.",
        resetData: "Reset saved data", resetDataDesc: "Reset likes, favorites, and recommendation settings.",
        cleared: "Recent search history cleared.", noHistory: "There is no recent search history to delete.",
        resetConfirm: "Reset likes, favorites, and recommendation settings?", resetDone: "Saved data has been reset.",
        deleteAccount: "Delete account", deleteAccountDesc: "Permanently delete your account and member data stored on the server.",
        deleteAccountConfirm: "Delete your account? This cannot be undone.", deleteAccountDone: "Your account has been deleted.",
        loginRequired: "Log in before deleting your account."
    }
};

export const readSettings = () => ({ ...DEFAULT_SETTINGS, ...readStorage(STORAGE_KEYS.settings, {}) });

function ActionRow({ className = "", icon, title, desc, disabled, onClick }) {
    return (
        <button type="button" className={`settings-action-row ${className}`} disabled={disabled} onClick={onClick}>
            <span>
                <strong>{title}</strong>
                <small>{desc}</small>
            </span>
            <i className={`ti ${icon}`}></i>
        </button>
    );
}

export default function SettingsModal() {
    const { language, modal, closeModal, showToast } = useApp();
    const { user, setLikedPlaces, setFavoritePlaces, resetLocalSession } = useAuth();
    const text = TEXT[language] || TEXT.ko;
    const [settings, setSettings] = useState(readSettings);
    const [status, setStatus] = useState("");
    const [busy, setBusy] = useState(false);
    const statusTimer = useRef(null);

    // 열 때마다 저장된 값으로 다시 맞춘다.
    useEffect(() => {
        if (modal === "settings") setSettings(readSettings());
    }, [modal]);
    useEffect(() => () => clearTimeout(statusTimer.current), []);

    const showStatus = message => {
        setStatus(message);
        clearTimeout(statusTimer.current);
        statusTimer.current = setTimeout(() => setStatus(""), 2200);
    };

    const updateSettings = next => {
        writeStorage(STORAGE_KEYS.settings, next);
        setSettings(next);
    };

    const clearRecentSearches = () => {
        if (!readStorage(STORAGE_KEYS.recentSearches, []).length) {
            showStatus(text.noHistory);
            return;
        }
        localStorage.removeItem(STORAGE_KEYS.recentSearches);
        showStatus(text.cleared);
    };

    // 좋아요/즐겨찾기는 서버가 기준이라 서버 목록을 받아 하나씩 다시 눌러(토글) 해제한다.
    const resetSavedData = async () => {
        if (!window.confirm(text.resetConfirm)) return;
        setBusy(true);
        try {
            if (getAuthToken()) {
                const [liked, saved] = await Promise.all([
                    apiRequest("/api/places/me/likes", { auth: true }),
                    apiRequest("/api/places/me/saved", { auth: true })
                ]);
                const toggle = (rows, path) => (Array.isArray(rows) ? rows : [])
                    .map(place => apiRequest(`/api/places/${Number(place.placeId)}/${path}`, { method: "POST", auth: true }));
                await Promise.all([...toggle(liked, "like"), ...toggle(saved, "save")]);
            }
            localStorage.removeItem(STORAGE_KEYS.recentSearches);
            setLikedPlaces([]);
            setFavoritePlaces([]);
            updateSettings({ ...DEFAULT_SETTINGS });
            showStatus(text.resetDone);
        } catch (error) {
            console.error("저장 데이터 초기화 실패:", error);
            showStatus(error.message);
        } finally {
            setBusy(false);
        }
    };

    const deleteAccount = async () => {
        if (!getAuthToken() || !user) {
            showStatus(text.loginRequired);
            return;
        }
        if (!window.confirm(text.deleteAccountConfirm)) return;
        setBusy(true);
        try {
            await apiRequest("/user/delete", { method: "DELETE", auth: true });
            resetLocalSession();
            localStorage.removeItem(STORAGE_KEYS.groups);
            localStorage.removeItem(STORAGE_KEYS.recentSearches);
            closeModal();
            showToast(text.deleteAccountDone);
        } catch (error) {
            showStatus(error.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal id="settingsModal" name="settings" className="settings-modal" labelledBy="settingsModalTitle">
            <div className="settings-heading">
                <span className="settings-eyebrow">CHEESE MAP</span>
                <h2 id="settingsModalTitle">{text.title}</h2>
                <p>{text.description}</p>
            </div>

            <div className="settings-section">
                <div className="settings-section-title">
                    <i className="ti ti-sparkles"></i>
                    <span>{text.recommendSection}</span>
                </div>
                <label className="settings-toggle-row settings-toggle-row-compact settings-recommend-only">
                    <span>
                        <strong>{text.recommendVisible}</strong>
                        <small>{text.recommendVisibleDesc}</small>
                    </span>
                    <input type="checkbox" checked={settings.recommendVisible}
                        onChange={event => updateSettings({ ...settings, recommendVisible: event.target.checked })} />
                    <span className="settings-switch" aria-hidden="true"></span>
                </label>
            </div>

            <div className="settings-section">
                <div className="settings-section-title">
                    <i className="ti ti-database"></i>
                    <span>{text.dataSection}</span>
                </div>
                <ActionRow icon="ti-chevron-right" title={text.clearSearch} desc={text.clearSearchDesc} onClick={clearRecentSearches} />
                <ActionRow className="danger" icon="ti-trash" title={text.resetData} desc={text.resetDataDesc} disabled={busy} onClick={resetSavedData} />
                <ActionRow className="account-delete" icon="ti-user-x" title={text.deleteAccount} desc={text.deleteAccountDesc} disabled={busy} onClick={deleteAccount} />
            </div>

            <p className="settings-status" aria-live="polite">{status}</p>
        </Modal>
    );
}
