import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useApp, useLeave } from "../AppContext.jsx";
import { useReviewDraft } from "../reviews.js";
import { DraftPhotos, StarButtons } from "./ReviewFormParts.jsx";

// 마이페이지 리뷰 수정 창 (예전 화면 가운데 수정 모달 그대로).
export default function ReviewEditModal({ target, onClose }) {
    const { t, showToast } = useApp();
    const { review, placeId, placeName } = target;
    const draft = useReviewDraft({ ...review, rating: Number(review.rating) || 5 }, showToast);
    const textRef = useRef(null);
    const { leave, touch } = useLeave(onClose);

    useEffect(() => {
        document.body.classList.add("mypage-review-edit-open");
        requestAnimationFrame(() => textRef.current?.focus());
        return () => document.body.classList.remove("mypage-review-edit-open");
    }, []);

    const save = async () => {
        if (await draft.saveEdit(placeId, review.reviewId)) onClose();
    };

    return createPortal(
        <div className="mypage-review-edit-modal" onChange={touch}>
            <div className="mypage-review-edit-backdrop" onClick={leave}></div>
            <section className="mypage-review-edit-dialog" role="dialog" aria-modal="true" aria-labelledby="myPageReviewEditTitle">
                <div className="mypage-review-edit-header">
                    <div>
                        <span className="mypage-review-edit-label">CHEESE REVIEW</span>
                        <h2 id="myPageReviewEditTitle">{t("review.editTitle")}</h2>
                        <p className="mypage-review-edit-place">{placeName || `장소 #${placeId}`}</p>
                    </div>
                    <button type="button" className="mypage-review-edit-close" aria-label={t("schedule.close")} onClick={onClose}>×</button>
                </div>

                <div className="mypage-review-edit-section">
                    <div className="mypage-review-edit-section-title">{t("review.ratingLabel")}</div>
                    <StarButtons rating={draft.rating} onChange={draft.setRating} className="mypage-review-edit-stars" />
                </div>

                <div className="mypage-review-edit-section">
                    <div className="mypage-review-edit-section-title">{t("review.contentLabel")}</div>
                    <textarea ref={textRef} className="mypage-review-edit-textarea" maxLength={500} placeholder={t("review.contentPlaceholder")}
                        value={draft.content} onChange={event => draft.setContent(event.target.value)} />
                    <div className="mypage-review-edit-character-count">{draft.content.length} / 500</div>
                </div>

                <div className="mypage-review-edit-section">
                    <DraftPhotos draft={draft} prefix="mypage-review-edit"
                        title={<div className="mypage-review-edit-section-title">{t("review.photoLabel")}</div>}
                        empty={(
                            <div className="mypage-review-edit-photo-empty">
                                <i className="ti ti-photo"></i>
                                <span>{t("review.photoEmpty")}</span>
                            </div>
                        )} />
                </div>

                <div className="mypage-review-edit-footer">
                    <button type="button" className="mypage-review-edit-cancel" onClick={onClose}>{t("place.reviewEditCancel")}</button>
                    <button type="button" className="mypage-review-edit-save" onClick={save}>{t("place.reviewEditSave")}</button>
                </div>
            </section>
        </div>,
        document.body
    );
}
