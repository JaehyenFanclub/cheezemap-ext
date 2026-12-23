import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { apiRequest, getAuthToken } from "../../api.js";
import { useApp } from "../AppContext.jsx";
import { useAuth } from "../AuthContext.jsx";
import {
    REVIEWS_CHANGED_EVENT, deleteReview, detectLanguage, formatReviewDate, notifyReviewsChanged, stars, translateReview, useReviewDraft
} from "../reviews.js";
import Avatar from "./Avatar.jsx";
import Modal from "./Modal.jsx";
import ReviewPhotos from "./ReviewPhotos.jsx";
import { DraftPhotos, StarButtons } from "./ReviewFormParts.jsx";

const TEXT = {
    ko: { more: "더보기", less: "접기", translate: "번역", translating: "번역 중...", translateFailed: "리뷰를 번역하지 못했습니다.", by: "Google 번역", count: n => `리뷰 ${n}개` },
    ja: { more: "もっと見る", less: "閉じる", translate: "翻訳", translating: "翻訳中...", translateFailed: "レビューを翻訳できませんでした。", by: "Google翻訳", count: n => `レビュー ${n}件` },
    en: { more: "More", less: "Less", translate: "Translate", translating: "Translating...", translateFailed: "Could not translate the review.", by: "Google Translate", count: n => `${n} review${n === 1 ? "" : "s"}` }
};
const LANGUAGE_NAMES = { ko: "한국어", ja: "日本語", en: "English" };

// 리뷰 본문은 한 줄로 접어 두고, 실제로 두 줄 이상일 때만 "더보기"를 보여 준다.
function ReviewContent({ content, text }) {
    const ref = useRef(null);
    const [expanded, setExpanded] = useState(false);
    const [overflows, setOverflows] = useState(false);

    useLayoutEffect(() => {
        const element = ref.current;
        if (!element || expanded) return;
        const measure = () => setOverflows(element.scrollHeight > element.clientHeight + 1);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
    }, [content, expanded]);

    return (
        <div className="place-review-content-wrap">
            <p ref={ref} className={`place-review-content${expanded ? "" : " review-content-collapsed"}`}>{content}</p>
            {(overflows || expanded) && (
                <button type="button" className="place-review-more-button" onClick={() => setExpanded(value => !value)}>
                    {expanded ? text.less : text.more}
                </button>
            )}
        </div>
    );
}

// 화면 언어와 다른 언어로 쓴 글(리뷰, 쪽지)만 번역 버튼을 보여 준다. translate(원문, 언어) → 번역문.
export function TranslateBox({ content, translate, failedText, className = "" }) {
    const { language, showToast } = useApp();
    const text = TEXT[language] || TEXT.ko;
    const [busy, setBusy] = useState(false);
    const [translated, setTranslated] = useState("");
    const source = String(content || "").trim();
    const sourceLanguage = detectLanguage(source);
    if (!source || (sourceLanguage && sourceLanguage === language)) return null;

    const run = async () => {
        setBusy(true);
        try {
            const result = await translate(source, language);
            if (!result) throw new Error({ ko: "번역 결과를 가져오지 못했습니다.", ja: "翻訳結果を取得できませんでした。", en: "Could not get the translation." }[language]);
            setTranslated(result);
        } catch (error) {
            showToast(error?.message || failedText || text.translateFailed);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className={`place-review-translation ${className}`}>
            <button type="button" className="place-review-translate-toggle" disabled={busy} onClick={run}>
                <i className="ti ti-language"></i>
                <span>{busy ? text.translating : text.translate}</span>
            </button>
            <div className="place-review-translated-box" hidden={!translated}>
                <div className="place-review-translated-head">
                    <span>{LANGUAGE_NAMES[language]} · {text.by}</span>
                    <button type="button" className="place-review-original-button" onClick={() => setTranslated("")}>×</button>
                </div>
                <p className="place-review-translated-text">{translated}</p>
            </div>
        </div>
    );
}

// 장소 패널 안에서 내 리뷰 바로 수정.
function InlineEdit({ review, placeId, onDone }) {
    const { t, showToast } = useApp();
    const draft = useReviewDraft(review, showToast);

    const save = async () => {
        if (await draft.saveEdit(placeId, review.reviewId)) onDone();
    };

    return (
        <div className="place-review-edit">
            <StarButtons rating={draft.rating} onChange={draft.setRating} className="place-review-edit-stars" />
            <textarea autoFocus maxLength={500} value={draft.content} onChange={event => draft.setContent(event.target.value)} />
            <div className="place-review-edit-photo-section">
                <DraftPhotos draft={draft} prefix="place-review-edit" title={<strong>{t("review.photoLabel")}</strong>}
                    empty={<span className="place-review-edit-photo-empty">{t("review.photoEmpty")}</span>} />
            </div>
            <div className="place-review-edit-actions">
                <button type="button" className="place-review-edit-cancel" onClick={onDone}>{t("place.reviewEditCancel")}</button>
                <button type="button" className="place-review-edit-save" onClick={save}>{t("place.reviewEditSave")}</button>
            </div>
        </div>
    );
}

function ReviewItem({ review, mine, placeId, text, onChanged, editing, setEditing }) {
    const { language, t, showToast } = useApp();
    const { requireLogin } = useAuth();

    const like = async () => {
        if (!requireLogin()) return;
        try {
            const result = await apiRequest(`/place/${placeId}/review/${review.reviewId}/like`, { method: "POST", auth: true });
            onChanged();
            showToast(result.msg);
        } catch (error) {
            showToast(error.message);
        }
    };

    return (
        <article className="place-review-item">
            <div className="place-review-top">
                <div className="place-review-user-wrap">
                    <Avatar photoUrl={review.userPhotoUrl} className="place-review-avatar" />
                    <div className="place-review-user-meta">
                        <span className="place-review-user">{review.userNickname || "CHEESE USER"}</span>
                        <span className="place-review-rating">{stars(review.rating)}</span>
                    </div>
                </div>
                <div className="place-review-actions">
                    {mine ? (
                        <>
                            <button type="button" className="place-review-edit-toggle" onClick={() => setEditing(!editing)}>{t("place.reviewEdit")}</button>
                            <button type="button" className="place-review-edit-toggle" onClick={() => deleteReview(placeId, review.reviewId, t, showToast)}>{t("place.reviewDelete")}</button>
                        </>
                    ) : (
                        <button type="button" className="place-review-edit-toggle" onClick={like}>
                            <i className="ti ti-heart"></i> {Number(review.likeCount || 0)}
                        </button>
                    )}
                </div>
            </div>
            {editing ? (
                <InlineEdit review={review} placeId={placeId} onDone={() => setEditing(false)} />
            ) : (
                <div className="place-review-view">
                    <ReviewContent content={review.content} text={text} />
                    <TranslateBox content={review.content} translate={(source, lang) => translateReview(review.reviewId, source, lang)} />
                    <ReviewPhotos review={review} />
                    <span className="place-review-date">{formatReviewDate(review.createdAt, language)}</span>
                </div>
            )}
        </article>
    );
}

// 새 리뷰 작성 창.
function ComposeModal({ placeId, placeName }) {
    const { t, modal, closeModal, showToast } = useApp();
    const draft = useReviewDraft(null, showToast, 5);
    const { rating, content } = draft;
    const [busy, setBusy] = useState(false);
    const fileRef = useRef(null);
    const open = modal === "review";

    useEffect(() => {
        if (open) draft.reset();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const submit = async () => {
        if (!rating) return showToast(t("review.ratingHelp"));
        if (!content.trim()) return showToast("toast.reviewContentRequired");
        if (!(placeId > 0)) return showToast("toast.reviewPlaceMissing");
        setBusy(true);
        try {
            await apiRequest(`/place/${placeId}/review`, { method: "POST", auth: true, body: draft.form() });
            closeModal();
            notifyReviewsChanged(placeId);
            showToast("toast.reviewCreated");
        } catch (error) {
            console.error("리뷰 등록 실패:", error);
            showToast(error.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal draft name="review" className="review-compose-modal" labelledBy="reviewComposeTitle">
            <h2 id="reviewComposeTitle">{t("review.writeTitle")}</h2>
            <p className="review-compose-place">{placeName}</p>
            <div className="review-compose-block">
                <strong>{t("review.ratingLabel")}</strong>
                <StarButtons rating={rating} onChange={draft.setRating} className="review-star-picker" />
                <p className="review-rating-message">{rating ? t(`review.rating${rating}`) : t("review.ratingHelp")}</p>
            </div>
            <label className="review-compose-block">
                <strong>{t("review.contentLabel")}</strong>
                <textarea id="reviewContent" maxLength={500} rows={6} placeholder={t("review.contentPlaceholder")} value={content} onChange={event => draft.setContent(event.target.value)} />
                <span className="review-character-count">{content.length}/500</span>
            </label>
            <div className="review-compose-block">
                <strong>{t("review.photoLabel")}</strong>
                <div className="review-photo-grid">
                    <button type="button" className="review-photo-add" onClick={() => fileRef.current?.click()}>
                        <i className="ti ti-camera-plus"></i>
                        <span>{t("review.photoAdd")}</span>
                    </button>
                    {draft.previews.map((url, index) => (
                        <div key={url} className="review-photo-item">
                            <img src={url} alt="" />
                            <button type="button" onClick={() => draft.removeNew(index)}>×</button>
                        </div>
                    ))}
                </div>
                <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={event => { draft.add(event.target.files); event.target.value = ""; }} />
            </div>
            <div className="review-compose-actions">
                <button type="button" className="secondary-button" onClick={closeModal}>{t("review.cancel")}</button>
                <button type="button" className="primary-button" id="reviewComposeSubmitButton" disabled={busy} onClick={submit}>{t("review.submit")}</button>
            </div>
        </Modal>
    );
}

// 장소 패널의 리뷰 섹션.
export default function PlaceReviews({ placeId, placeName, loading }) {
    const { language, t, openModal } = useApp();
    const { user, requireLogin } = useAuth();
    const text = TEXT[language] || TEXT.ko;
    const [state, setState] = useState({ reviews: null, error: "" });
    const [editingId, setEditingId] = useState(null);

    const load = useCallback(async () => {
        if (!(placeId > 0)) {
            setState({ reviews: [], error: getAuthToken() ? "" : t("place.reviewEmpty") });
            return;
        }
        try {
            const list = await apiRequest(`/place/${placeId}/review`);
            setState({ reviews: Array.isArray(list) ? list : [], error: "" });
        } catch (error) {
            setState({ reviews: [], error: getAuthToken() ? error.message : t("place.reviewEmpty") });
        }
    }, [placeId, t]);

    useEffect(() => {
        if (loading) {
            setState({ reviews: null, error: "" });
            return;
        }
        load();
    }, [loading, load]);

    useEffect(() => {
        const onChanged = event => Number(event.detail?.placeId) === Number(placeId) && load();
        window.addEventListener(REVIEWS_CHANGED_EVENT, onChanged);
        return () => window.removeEventListener(REVIEWS_CHANGED_EVENT, onChanged);
    }, [placeId, load]);

    const { reviews, error } = state;
    const isMine = review => Boolean(user) && Number(review.userId) === Number(user.id);
    // 리뷰는 장소마다 한 번만 쓸 수 있어서, 이미 썼으면 그 리뷰를 고치게 한다.
    const mine = reviews?.find(isMine);
    const write = () => (mine ? setEditingId(mine.reviewId) : requireLogin() && openModal("review"));
    const average = reviews?.length ? reviews.reduce((sum, review) => sum + Number(review.rating || 0), 0) / reviews.length : NaN;

    return (
        <section className="place-detail-section">
            <div className="place-section-header">
                <div>
                    <span className="place-section-eyebrow">REVIEWS</span>
                    <h3>{t("place.reviews")}</h3>
                </div>
                <button type="button" className="place-section-link" id="placeReviewWriteButton" onClick={write}>
                    <span>{t(mine ? "place.reviewEdit" : "place.reviewWrite")}</span>
                </button>
            </div>
            <div className="place-review-summary">
                <strong>{Number.isFinite(average) ? average.toFixed(1) : "-"}</strong>
                <div>
                    <div className="place-review-stars">{Number.isFinite(average) ? stars(average) : "☆☆☆☆☆"}</div>
                    <span>{text.count(reviews?.length || 0)}</span>
                </div>
            </div>
            <div className="place-review-list">
                {!reviews && <p className="place-empty-text">{t("place.reviewLoading")}</p>}
                {reviews && !reviews.length && <p className="place-empty-text">{error || t("place.reviewEmpty")}</p>}
                {reviews?.map(review => (
                    <ReviewItem key={review.reviewId} review={review} placeId={placeId} text={text} onChanged={load}
                        mine={isMine(review)} editing={editingId === review.reviewId}
                        setEditing={on => setEditingId(on ? review.reviewId : null)} />
                ))}
            </div>
            {createPortal(<ComposeModal placeId={placeId} placeName={placeName} />, document.body)}
        </section>
    );
}
