// static/js/api.js 중 React 페이지가 쓰는 부분만 옮긴 것. 토큰/유저 키는 지도 페이지와 공유한다.
const TOKEN_KEY = "cheeseMapToken";
const USER_KEY = "cheeseMapUser";

export const getAuthToken = () => localStorage.getItem(TOKEN_KEY) || "";

export const setAuthToken = token => token && localStorage.setItem(TOKEN_KEY, token);

export function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
}

// 토큰이 만료/무효라서 세션을 지웠을 때 화면(로그인 상태)이 따라오도록 알린다.
export const SESSION_EXPIRED_EVENT = "cheese:session-expired";
function expireSession() {
    const hadToken = Boolean(getAuthToken());
    clearSession();
    if (hadToken) window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
}

export const saveUser = user => localStorage.setItem(USER_KEY, JSON.stringify(user));

function decodeJwtPayload(token) {
    const parts = String(token || "").trim().split(".");
    if (parts.length < 2) return null;
    try {
        const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
        const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
        const json = decodeURIComponent(
            Array.from(atob(padded))
                .map(char => `%${char.charCodeAt(0).toString(16).padStart(2, "0")}`)
                .join("")
        );
        return JSON.parse(json);
    } catch {
        return null;
    }
}

export function isAuthTokenExpired(token = getAuthToken()) {
    const payload = decodeJwtPayload(token);
    if (!payload) return true;
    const exp = Number(payload.exp);
    if (!Number.isFinite(exp)) return false;
    return exp * 1000 <= Date.now() + 5000;
}

const isAuthFailureMessage = message =>
    /유효하지 않은 토큰|이미 로그아웃된 토큰|토큰은 필수|세션이 만료|unauthorized|jwt|expired/i.test(String(message || ""));

function isUploadSizeExceededError(message, status) {
    if (Number(status) === 413) return true;
    const text = String(message || "").toLowerCase();
    return ["entity too large", "max upload", "maximum upload", "size exceed", "업로드 파일 크기가 제한", "사진 최대용량", "너무 커서"]
        .some(part => text.includes(part));
}

export async function apiRequest(path, { method = "GET", body = null, auth = false } = {}) {
    const headers = {};
    let requestBody = body;

    if (auth) {
        const token = getAuthToken();
        if (!token) throw new Error("로그인이 필요합니다.");
        if (isAuthTokenExpired(token)) {
            expireSession();
            throw new Error("세션이 만료되었습니다. 다시 로그인해주세요.");
        }
        headers.token = token;
    }

    if (body != null && !(body instanceof FormData)) {
        headers["Content-Type"] = "application/json";
        if (typeof body !== "string") requestBody = JSON.stringify(body);
    }

    const response = await fetch(path, { method, headers, body: requestBody });
    const contentType = response.headers.get("content-type") || "";
    const data = contentType.includes("application/json")
        ? await response.json().catch(() => null)
        : await response.text().catch(() => "");

    if (!response.ok) {
        let message = data?.msg || data?.message || data?.error
            || (typeof data === "string" && data) || `요청 실패 (${response.status})`;
        if (isUploadSizeExceededError(message, response.status)) {
            message = "사진이 너무 커서 추가할 수 없습니다. (장당 최대 10MB)";
        }
        if (auth && (response.status === 401 || response.status === 403 || isAuthFailureMessage(message))) {
            expireSession();
        }
        throw new Error(message);
    }
    return data;
}

function mapMyPageUser(data) {
    if (!data) return null;
    const id = Number(decodeJwtPayload(getAuthToken())?.sub);
    return {
        id: Number.isFinite(id) && id > 0 ? id : data.userId ?? data.id ?? null,
        name: data.userName ?? data.name ?? "",
        nickname: data.userNickname ?? data.nickname ?? "",
        email: data.userEmail ?? data.email ?? "",
        phone: data.userPhone ?? data.phone ?? "",
        birth: data.birth ?? null,
        sex: data.SEX ?? data.sex ?? null,
        photoUrl: data.photoUrl || null,
        provider: String(data.provider ?? "LOCAL").toUpperCase(),
        profileComplete: typeof data.profileComplete === "boolean" ? data.profileComplete : null
    };
}

export const fetchMyPage = async () => mapMyPageUser(await apiRequest("/user/mypage", { auth: true }));
