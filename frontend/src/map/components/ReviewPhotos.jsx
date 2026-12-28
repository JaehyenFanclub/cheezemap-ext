import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useApp, useEscapeKey } from "../AppContext.jsx";
import { rt } from "../routes.js";
import Avatar from "./Avatar.jsx";

// 리뷰 사진 전체보기: 사진 + 작성자 + 리뷰 내용. 좌우로 돌려 보고 ESC/배경으로 닫는다.
function PhotoViewer({ photos, index, review, onClose }) {
    const { language, t } = useApp();
    const [current, setCurrent] = useState(index);
    const move = step => setCurrent(value => (value + step + photos.length) % photos.length);

    useEscapeKey(onClose);
    useEffect(() => {
        document.body.classList.add("review-photo-viewer-open");
        return () => document.body.classList.remove("review-photo-viewer-open");
    }, []);

    return (
        <div className="review-photo-viewer">
            <div className="review-photo-viewer-backdrop" onClick={onClose}></div>
            <div className="review-photo-viewer-content">
                <button type="button" className="review-photo-viewer-close" aria-label={t("schedule.close")} onClick={onClose}>×</button>
                <button type="button" className="review-photo-viewer-prev" aria-label={rt(language, "이전 사진", "前の写真", "Previous photo")} hidden={photos.length <= 1} onClick={() => move(-1)}>‹</button>
                <div className="review-photo-viewer-main">
                    <div className="review-photo-viewer-image-wrap">
                        <img className="review-photo-viewer-image" src={photos[current]} alt={`${t("review.photoLabel")} ${current + 1}`} />
                    </div>
                    <div className="review-photo-viewer-info">
                        <div className="review-photo-viewer-profile">
                            <Avatar photoUrl={review?.userPhotoUrl} className="review-photo-viewer-avatar" />
                            <span className="review-photo-viewer-nickname">{review?.userNickname || "CHEESE USER"}</span>
                        </div>
                        <p className="review-photo-viewer-text">{review?.content || ""}</p>
                    </div>
                </div>
                <button type="button" className="review-photo-viewer-next" aria-label={rt(language, "다음 사진", "次の写真", "Next photo")} hidden={photos.length <= 1} onClick={() => move(1)}>›</button>
            </div>
        </div>
    );
}

// 리뷰 사진은 4장까지 보여 주고, 더 있으면 4번째 사진 위에 +N을 표시한다.
export default function ReviewPhotos({ review }) {
    const { t } = useApp();
    const photos = (Array.isArray(review?.photoUrls) ? review.photoUrls : []).filter(Boolean);
    const [viewerIndex, setViewerIndex] = useState(null);
    const closeViewer = useCallback(() => setViewerIndex(null), []);
    if (!photos.length) return null;
    const layout = ["", "is-one", "is-two", "is-three"][photos.length] || "is-four";

    return (
        <>
            <div className={`place-review-photos ${layout}`}>
                {photos.slice(0, 4).map((url, index) => (
                    <button key={url} type="button" className="place-review-photo-item" aria-label={`${t("review.photoLabel")} ${index + 1}`}
                        onClick={() => setViewerIndex(index)}>
                        <img src={url} alt="" loading="lazy" />
                        {index === 3 && photos.length > 4 && <span className="place-review-photo-more">+{photos.length - 4}</span>}
                    </button>
                ))}
            </div>
            {/* 장소 패널 안의 transform/overflow에 갇히지 않게 body에 띄운다. */}
            {viewerIndex != null && createPortal(<PhotoViewer photos={photos} index={viewerIndex} review={review} onClose={closeViewer} />, document.body)}
        </>
    );
}
