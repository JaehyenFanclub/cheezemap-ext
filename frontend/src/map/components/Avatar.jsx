import { useMemo, useState } from "react";

// 서버가 준 프로필 사진 경로를 쓸 수 있는 주소로 바꾼다 (상대 경로면 /를 붙인다).
function normalizePhotoUrl(photoUrl) {
    const raw = String(photoUrl || "").trim();
    if (!raw) return "";
    if (/^https?:\/\//i.test(raw)) return raw;
    return raw.startsWith("/") ? raw : `/${raw}`;
}

// 프로필 사진. 없거나 못 불러오면 기본 아이콘. 사진을 바꾼 직후에도 새 사진이 보이게 캐시를 피한다.
export default function Avatar({ photoUrl, className, imageClassName }) {
    const [failedSrc, setFailedSrc] = useState(null);
    const src = useMemo(() => {
        const url = normalizePhotoUrl(photoUrl);
        return url ? `${url}${url.includes("?") ? "&" : "?"}v=${Date.now()}` : "";
    }, [photoUrl]);
    const showPhoto = src && failedSrc !== src;

    return (
        <span className={`${className}${showPhoto ? " has-photo" : ""}`}>
            {showPhoto
                ? <img src={src} alt="" className={imageClassName} onError={() => setFailedSrc(src)} />
                : <i className="ti ti-user"></i>}
        </span>
    );
}
