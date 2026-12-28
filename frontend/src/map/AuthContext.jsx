import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
    SESSION_EXPIRED_EVENT, apiRequest, clearSession, fetchMyPage, getAuthToken, isAuthTokenExpired, saveUser, setAuthToken
} from "../api.js";
import { useApp } from "./AppContext.jsx";
import { STORAGE_KEYS, readStorage, writeStorage } from "./storage.js";
import { placeKeysFromRows } from "./places.js";

const AuthContext = createContext(null);

// 소셜 계정은 추가 정보(profileComplete)를 다 넣어야 지도를 쓸 수 있다.
const needsProfileCompletion = user =>
    Boolean(user) && String(user.provider || "LOCAL").toUpperCase() !== "LOCAL" && user.profileComplete !== true;

const hasValidToken = () => Boolean(getAuthToken()) && !isAuthTokenExpired();

// localStorage에도 같이 저장하는 목록 상태 (좋아요/즐겨찾기 키 목록).
function useStoredList(key) {
    const [list, setList] = useState(() => readStorage(key, []));
    const update = useCallback(next => {
        setList(prev => {
            const value = typeof next === "function" ? next(prev) : next;
            writeStorage(key, value);
            return value;
        });
    }, [key]);
    return [list, update];
}

export function AuthProvider({ children }) {
    const { showToast, showToastAfterLoading, openModal, closeModal } = useApp();
    const [user, setUser] = useState(() => (hasValidToken() ? readStorage(STORAGE_KEYS.user, null) : null));
    const [likedPlaces, setLikedPlaces] = useStoredList(STORAGE_KEYS.likes);
    const [favoritePlaces, setFavoritePlaces] = useStoredList(STORAGE_KEYS.favorites);
    const [socialLoginError, setSocialLoginError] = useState("");
    const lastExpiredToast = useRef(0);

    // 좋아요/즐겨찾기 목록은 서버가 기준이다.
    const syncPreferences = useCallback(async () => {
        if (!getAuthToken()) return;
        const [likes, saved] = await Promise.allSettled([
            apiRequest("/api/places/me/likes", { auth: true }),
            apiRequest("/api/places/me/saved", { auth: true })
        ]);
        if (likes.status === "fulfilled") setLikedPlaces(placeKeysFromRows(likes.value));
        else console.warn("좋아요 목록 서버 동기화 실패:", likes.reason);
        if (saved.status === "fulfilled") setFavoritePlaces(placeKeysFromRows(saved.value));
        else console.warn("즐겨찾기 목록 서버 동기화 실패:", saved.reason);
    }, [setLikedPlaces, setFavoritePlaces]);

    const refreshUser = useCallback(async () => {
        const nextUser = await fetchMyPage();
        setUser(nextUser);
        saveUser(nextUser);
        await syncPreferences();
        return nextUser;
    }, [syncPreferences]);

    const resetLocalSession = useCallback(() => {
        clearSession();
        setUser(null);
        setLikedPlaces([]);
        setFavoritePlaces([]);
    }, [setLikedPlaces, setFavoritePlaces]);

    const login = useCallback(async (email, password) => {
        try {
            const data = await apiRequest("/user/auth/login", { method: "POST", body: { userEmail: email, password } });
            setAuthToken(data.token);
            await refreshUser();
            closeModal();
            showToast("toast.loginSuccess");
        } catch (error) {
            resetLocalSession();
            throw error;
        }
    }, [refreshUser, closeModal, showToast, resetLocalSession]);

    const logout = useCallback(async () => {
        try {
            if (hasValidToken()) await apiRequest("/user/auth/logout", { method: "POST", auth: true });
        } catch (error) {
            console.warn("로그아웃 API:", error);
        } finally {
            resetLocalSession();
            closeModal();
            showToast("toast.logoutSuccess");
        }
    }, [resetLocalSession, closeModal, showToast]);

    // 토큰이 만료/무효가 되면 화면도 로그아웃 상태로 바꾼다.
    useEffect(() => {
        const onExpired = () => {
            resetLocalSession();
            openModal(current => (current === "mypage" ? null : current));
            const now = Date.now();
            if (now - lastExpiredToast.current > 2500) {
                lastExpiredToast.current = now;
                showToast("toast.sessionExpired");
            }
        };
        window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
        return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
    }, [resetLocalSession, openModal, showToast]);

    // 로그인이 필요한 버튼에서 부른다. 로그인 안 했으면 안내 후 로그인 창을 연다.
    const requireLogin = useCallback((message = "toast.loginRequired") => {
        if (user) return true;
        showToast(message);
        openModal("login");
        return false;
    }, [user, showToast, openModal]);

    // 처음 열릴 때: 소셜 로그인 콜백(oauth_token 쿠키 / ?oauth_error) → 회원가입 후 로그인 요청(?login=1) → 저장된 로그인 복원
    const started = useRef(false);
    useEffect(() => {
        if (started.current) return;
        started.current = true;

        const params = new URLSearchParams(location.search);
        // 서버가 준 쿠키만 믿는다. URL의 토큰을 받으면 남이 만든 링크로 다른 계정에 로그인될 수 있다.
        const token = document.cookie.match(/(?:^|; )oauth_token=([^;]+)/)?.[1];
        document.cookie = "oauth_token=; Max-Age=0; path=/";
        const oauthError = params.get("oauth_error");
        const loginRequested = params.get("login") === "1" || sessionStorage.getItem("cheeseMapOpenLogin") === "1";
        ["token", "oauth_error", "login"].forEach(key => params.delete(key));
        sessionStorage.removeItem("cheeseMapOpenLogin");
        const query = params.toString();
        history.replaceState(history.state, document.title, `${location.pathname}${query ? `?${query}` : ""}${location.hash}`);

        const fail = message => {
            setSocialLoginError(message);
            openModal("login");
            showToastAfterLoading(message);
        };

        (async () => {
            if (oauthError) {
                let message = oauthError;
                try { message = decodeURIComponent(oauthError); } catch { /* 이미 디코딩된 값 */ }
                fail(message);
                return;
            }
            if (token) setAuthToken(token);

            if (!getAuthToken()) {
                resetLocalSession();
                if (loginRequested) openModal("login");
                return;
            }
            if (isAuthTokenExpired()) {
                window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
                clearSession();
                if (loginRequested) openModal("login");
                return;
            }
            try {
                const restored = await refreshUser();
                if (needsProfileCompletion(restored)) {
                    location.replace("/complete-profile");
                    return;
                }
                if (token) showToast("toast.loginSuccess");
            } catch (error) {
                console.warn("로그인 복원 실패:", error);
                resetLocalSession();
                if (token) fail(error.message || "소셜 로그인에 실패했습니다.");
            }
        })();
    }, [openModal, refreshUser, resetLocalSession, showToast, showToastAfterLoading]);

    const value = useMemo(() => ({
        user, login, logout, refreshUser, resetLocalSession, syncPreferences, requireLogin,
        likedPlaces, setLikedPlaces, favoritePlaces, setFavoritePlaces,
        socialLoginError, setSocialLoginError
    }), [
        user, login, logout, refreshUser, resetLocalSession, syncPreferences, requireLogin,
        likedPlaces, setLikedPlaces, favoritePlaces, setFavoritePlaces, socialLoginError
    ]);

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
