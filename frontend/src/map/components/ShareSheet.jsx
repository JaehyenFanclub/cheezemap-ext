import { useApp, useEscapeKey } from "../AppContext.jsx";
import optionsHtml from "./share-options.html?raw";

export const SHARE_QUERY_KEY = "sharedPlace";

const TEXT = {
    ko: { title: "장소 공유", noAddress: "주소 정보 없음", kakao: "카카오톡", other: "다른 앱", copy: "링크 복사", pasteTo: app => `${app}에 붙여넣을 링크를 복사했습니다.` },
    ja: { title: "スポットを共有", noAddress: "住所情報なし", kakao: "カカオトーク", other: "他のアプリ", copy: "リンクをコピー", pasteTo: app => `リンクをコピーしました。${app}に貼り付けてください。` },
    en: { title: "Share place", noAddress: "No address", kakao: "KakaoTalk", other: "Other apps", copy: "Copy link", pasteTo: app => `Link copied. Paste it into ${app}.` }
};

// 공유 링크: Google 장소 ID로 같은 장소를 다시 열고, 이름/좌표는 상세 조회가 실패할 때 쓴다.
function buildShareUrl(info) {
    const url = new URL(window.location.pathname, window.location.origin);
    if (info.googlePlaceId) url.searchParams.set(SHARE_QUERY_KEY, info.googlePlaceId);
    if (info.name) url.searchParams.set("placeName", info.name);
    if (Number.isFinite(info.lat)) url.searchParams.set("placeLat", String(info.lat));
    if (Number.isFinite(info.lng)) url.searchParams.set("placeLng", String(info.lng));
    return url.toString();
}

export async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return;
    }
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
}

// 장소 공유 시트. 버튼 모양(브랜드 SVG)은 예전 마크업을 그대로 쓰고 클릭은 data-place-share-provider로 구분한다.
export default function ShareSheet({ info, onClose }) {
    const { language, t, showToast } = useApp();
    const label = TEXT[language];
    const options = optionsHtml.replace("카카오톡", label.kakao).replace("다른 앱", label.other).replace("링크 복사", label.copy);
    const open = Boolean(info);
    useEscapeKey(onClose, open);

    const copy = async url => {
        try {
            await copyText(url);
            showToast("toast.linkCopied");
            return true;
        } catch (error) {
            console.error("장소 공유 링크 복사 실패:", error);
            showToast("toast.linkFailed");
            return false;
        }
    };

    const handleOption = async event => {
        const provider = event.target.closest("[data-place-share-provider]")?.dataset.placeShareProvider;
        if (!provider || !info) return;
        const url = buildShareUrl(info);
        const text = [info.name, info.address, "CHEESE MAP"].filter(Boolean).join("\n");

        if (provider === "line") {
            window.open(`https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(url)}`, "_blank", "noopener,noreferrer");
        } else if (provider === "x") {
            window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, "_blank", "noopener,noreferrer");
        } else if (provider === "copy") {
            if (await copy(url)) onClose();
        } else if (typeof navigator.share === "function") {
            try {
                await navigator.share({ title: info.name, text, url });
                onClose();
            } catch (error) {
                if (error?.name !== "AbortError") console.error("시스템 공유 실패:", error);
            }
        } else if (await copy(url)) {
            // PC 브라우저처럼 시스템 공유가 없으면 붙여넣을 링크를 복사해 둔다.
            if (provider === "kakao") showToast(label.pasteTo(label.kakao));
            if (provider === "instagram") showToast(label.pasteTo("Instagram"));
        }
    };

    return (
        <div className={`place-share-modal${open ? " show" : ""}`} aria-hidden={!open}>
            <button type="button" className="place-share-backdrop" aria-label={t("schedule.close")} onClick={onClose}></button>
            <section className="place-share-sheet" role="dialog" aria-modal="true" aria-labelledby="placeShareTitle">
                <div className="place-share-head">
                    <div>
                        <span>CHEESE MAP</span>
                        <h3 id="placeShareTitle">{label.title}</h3>
                    </div>
                    <button type="button" className="place-share-close" aria-label={t("schedule.close")} onClick={onClose}>
                        <i className="ti ti-x"></i>
                    </button>
                </div>
                <div className="place-share-place">
                    <strong>{info?.name}</strong>
                    <span>{info?.address || label.noAddress}</span>
                </div>
                {/* 예전 공유 버튼 마크업 (정적 파일, 사용자 입력 없음) */}
                <div style={{ display: "contents" }} onClick={handleOption} dangerouslySetInnerHTML={{ __html: options }} />
            </section>
        </div>
    );
}
