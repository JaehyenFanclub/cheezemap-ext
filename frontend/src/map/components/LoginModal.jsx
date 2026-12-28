import { useEffect, useState } from "react";
import { apiRequest } from "../../api.js";
import { useApp } from "../AppContext.jsx";
import { useAuth } from "../AuthContext.jsx";
import Modal from "./Modal.jsx";

const LOGGING_IN = { ko: "로그인 중...", ja: "ログイン中...", en: "Logging in..." };
const PROVIDERS_FAILED = {
    ko: "소셜 로그인 정보를 불러오지 못했습니다.",
    ja: "ソーシャルログインを読み込めませんでした。",
    en: "Could not load social sign-in options."
};
// 서버는 한국어 문구로 응답하므로 알려진 문구는 화면 언어로 바꿔 보여준다.
const SERVER_ERRORS = {
    "이메일 또는 비밀번호가 올바르지 않습니다.": {
        ja: "メールアドレスまたはパスワードが正しくありません。", en: "Incorrect email or password."
    }
};
const TOO_MANY = {
    ko: n => `로그인 시도가 너무 많습니다. ${n}분 후 다시 시도해주세요.`,
    ja: n => `ログインの試行回数が多すぎます。${n}分後にもう一度お試しください。`,
    en: n => `Too many login attempts. Please try again in ${n} min.`
};

function translateLoginError(message, language) {
    const minutes = message.match(/^로그인 시도가 너무 많습니다\. (\d+)분 후/)?.[1];
    if (minutes) return (TOO_MANY[language] || TOO_MANY.ko)(minutes);
    return SERVER_ERRORS[message]?.[language] || message;
}

// 서버가 준 값 중 안전한 것만 쓴다: 영문/숫자 id, 이 사이트 안의 경로(/로 시작)만 링크로 만든다.
function toProvider(row) {
    const id = String(row?.id || "").toLowerCase().replace(/[^a-z0-9_-]/g, "");
    const name = String(row?.name || row?.id || "").trim();
    const url = String(row?.authorizationUrl || "").trim();
    return id && name && url.startsWith("/") && !url.startsWith("//") ? { id, name, url } : null;
}

export default function LoginModal() {
    const { language, t } = useApp();
    const { login, socialLoginError } = useAuth();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [providers, setProviders] = useState([]);
    const [providersFailed, setProvidersFailed] = useState(false);

    useEffect(() => {
        apiRequest("/user/auth/oauth2/providers")
            .then(rows => setProviders((Array.isArray(rows) ? rows : []).map(toProvider).filter(Boolean)))
            .catch(err => {
                console.error("OAuth 제공자 목록 조회 실패:", err);
                setProvidersFailed(true);
            });
    }, []);

    const handleSubmit = async event => {
        event.preventDefault();
        if (!email.trim() || !password) {
            setError(t("error.login"));
            return;
        }
        setError("");
        setSubmitting(true);
        try {
            await login(email.trim(), password);
            setEmail("");
            setPassword("");
        } catch (err) {
            console.error("로그인 API 오류:", err);
            setError(translateLoginError(err.message, language));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Modal name="login" className="auth-modal" labelledBy="loginModalTitle">
            <div className="modal-logo"><i className="ti ti-cheese"></i></div>
            <h2 id="loginModalTitle">{t("auth.loginTitle")}</h2>
            <p>{t("auth.loginDescription")}</p>

            <form onSubmit={handleSubmit}>
                <label>
                    <span>{t("auth.email")}</span>
                    <input type="email" name="email" placeholder="cheese@example.com" autoComplete="email" required
                        value={email} onChange={event => setEmail(event.target.value)} />
                </label>
                <label>
                    <span>{t("auth.password")}</span>
                    <input type="password" name="password" placeholder={t("auth.passwordPlaceholder")} autoComplete="current-password" required
                        value={password} onChange={event => setPassword(event.target.value)} />
                </label>
                <p className="form-error" aria-live="polite">{error}</p>
                <button type="submit" className="primary-button" disabled={submitting}>
                    {submitting ? LOGGING_IN[language] : t("auth.login")}
                </button>
            </form>

            <div className="social-login-divider" hidden={!providers.length}>
                <span>{t("auth.orContinueWith")}</span>
            </div>
            <div className="social-login-buttons" aria-live="polite" hidden={!providers.length}>
                {providers.map(provider => (
                    <a key={provider.id} href={provider.url} className={`social-login-button social-login-${provider.id}`} data-provider={provider.id}>
                        {provider.name}
                    </a>
                ))}
            </div>
            <p className="form-error" id="socialLoginError" aria-live="polite">{socialLoginError || (providersFailed ? PROVIDERS_FAILED[language] : "")}</p>

            <a href="/signup" className="text-button signup-page-link">{t("auth.goSignup")}</a>
        </Modal>
    );
}
