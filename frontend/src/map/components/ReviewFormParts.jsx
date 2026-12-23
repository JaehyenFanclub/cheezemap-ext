import { useRef } from "react";
import { useApp } from "../AppContext.jsx";
import { rt } from "../routes.js";

// 리뷰 작성/수정 창이 같이 쓰는 별점 버튼.
export function StarButtons({ rating, onChange, className }) {
    return (
        <div className={className}>
            {[1, 2, 3, 4, 5].map(value => (
                <button key={value} type="button" className={value <= rating ? "selected" : ""} onClick={() => onChange(value)}>
                    {value <= rating ? "★" : "☆"}
                </button>
            ))}
        </div>
    );
}

// 리뷰 수정 사진 목록 (장소 패널 / 마이페이지). 두 곳은 CSS 클래스 앞부분(prefix)만 다르다.
export function DraftPhotos({ draft, prefix, title, empty }) {
    const { language, t } = useApp();
    const fileRef = useRef(null);
    const total = draft.kept.length + draft.previews.length;
    const photo = (url, onRemove) => (
        <div key={url} className={`${prefix}-photo`}>
            <img src={url} alt="" />
            <button type="button" className={`${prefix}-photo-delete`} aria-label={t("review.photoDelete")} onClick={onRemove}>×</button>
        </div>
    );

    return (
        <>
            <div className={`${prefix}-photo-header`}>
                {title}
                <span>{rt(language, `${total}장`, `${total}枚`, total)}</span>
            </div>
            <div className={`${prefix}-photos`}>
                {!total && empty}
                {draft.kept.map((item, index) => photo(item.url, () => draft.removeKept(index)))}
                {draft.previews.map((url, index) => photo(url, () => draft.removeNew(index)))}
            </div>
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={event => { draft.add(event.target.files); event.target.value = ""; }} />
            <button type="button" className={`${prefix}-add-photo`} onClick={() => fileRef.current?.click()}>
                <i className="ti ti-camera-plus"></i> {t("review.photoAdd")}
            </button>
        </>
    );
}
