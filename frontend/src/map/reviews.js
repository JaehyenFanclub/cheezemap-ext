// 리뷰 공용 도우미 (예전 reviews.js에서 옮김).
import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../api.js";
import { cachedTranslate } from "./translate.js";

export const REVIEWS_CHANGED_EVENT = "cheese:reviews-changed";
export const notifyReviewsChanged = placeId => window.dispatchEvent(new CustomEvent(REVIEWS_CHANGED_EVENT, { detail: { placeId: Number(placeId) } }));

export const stars = rating => {
    const score = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
    return "★".repeat(score) + "☆".repeat(5 - score);
};

export function formatReviewDate(value, language) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
    return date.toLocaleDateString({ ja: "ja-JP", en: "en-US" }[language] || "ko-KR");
}

// 서버 제한에 맞춘다: 장당 10MB, 한 번에 30MB, 새 리뷰는 최대 5장.
const MAX_FILE = 10 * 1024 * 1024;
const MAX_REQUEST = 30 * 1024 * 1024;
const PHOTO_TOO_BIG = "사진이 너무 커서 추가할 수 없습니다. (장당 최대 10MB)";
const PHOTOS_TOO_BIG = "toast.photosTooBig";

// 새로 고른 사진을 기존 목록에 더한다. 너무 큰 사진은 빼고, 합계가 넘치면 아무것도 더하지 않는다.
export function addPhotos(current, picked, limit = Infinity) {
    const files = Array.from(picked || []);
    const accepted = files.filter(file => Number(file.size) <= MAX_FILE);
    const next = [...current, ...accepted].slice(0, limit);
    if (next.reduce((sum, file) => sum + Number(file.size || 0), 0) > MAX_REQUEST) return { photos: current, error: PHOTOS_TOO_BIG };
    return { photos: next, error: accepted.length < files.length ? PHOTO_TOO_BIG : "" };
}

export function reviewForm({ rating, content, newPhotos = [], deletePhotoIds = [] }) {
    const form = new FormData();
    form.append("rating", String(rating));
    form.append("content", content.trim());
    newPhotos.forEach(file => form.append("images", file));
    deletePhotoIds.forEach(id => form.append("deleteImageIds", String(id)));
    return form;
}

export const existingPhotos = review => (Array.isArray(review?.photoUrls) ? review.photoUrls : [])
    .map((url, index) => ({ url, id: review.photoIds?.[index] ?? null }))
    .filter(photo => photo.url);

// 리뷰 작성/수정 폼 상태: 별점, 내용, 남겨 둘 기존 사진, 새 사진, 지울 사진 id.
export function useReviewDraft(review, showToast, limit = Infinity) {
    const [rating, setRating] = useState(Number(review?.rating) || 0);
    const [content, setContent] = useState(review?.content || "");
    const [kept, setKept] = useState(() => existingPhotos(review));
    const [newPhotos, setNewPhotos] = useState([]);
    const [deletePhotoIds, setDeletePhotoIds] = useState([]);

    const previews = useMemo(() => newPhotos.map(file => URL.createObjectURL(file)), [newPhotos]);
    useEffect(() => () => previews.forEach(url => URL.revokeObjectURL(url)), [previews]);

    const add = files => {
        const { photos, error } = addPhotos(newPhotos, files, limit);
        if (error) showToast(error);
        setNewPhotos(photos);
    };
    const removeKept = index => {
        const photo = kept[index];
        if (photo?.id != null) setDeletePhotoIds(prev => [...prev, photo.id]);
        setKept(prev => prev.filter((_, i) => i !== index));
    };
    const removeNew = index => setNewPhotos(prev => prev.filter((_, i) => i !== index));
    const reset = () => {
        setRating(0);
        setContent("");
        setNewPhotos([]);
    };
    const form = () => reviewForm({ rating, content, newPhotos, deletePhotoIds });

    // 수정 저장. 성공하면 true.
    const saveEdit = async (placeId, reviewId) => {
        if (!content.trim()) {
            showToast("toast.reviewContentRequired");
            return false;
        }
        try {
            await apiRequest(`/place/${placeId}/review/${reviewId}/edit`, { method: "PUT", auth: true, body: form() });
            notifyReviewsChanged(placeId);
            showToast("toast.reviewUpdated");
            return true;
        } catch (error) {
            console.error("리뷰 수정 실패:", error);
            showToast(error.message);
            return false;
        }
    };

    return { rating, setRating, content, setContent, kept, previews, add, removeKept, removeNew, reset, form, saveEdit };
}

// 리뷰 삭제: 확인 → 삭제 → 열린 화면들에 알림.
export async function deleteReview(placeId, reviewId, t, showToast) {
    if (!window.confirm(t("place.reviewDeleteConfirm"))) return;
    try {
        await apiRequest(`/place/${placeId}/review/${reviewId}/delete`, { method: "DELETE", auth: true });
        notifyReviewsChanged(placeId);
        showToast(t("place.reviewDeleteDone"));
    } catch (error) {
        showToast(error.message);
    }
}

// 리뷰 번역: 서버 번역 API 결과를 브라우저에 최대 300개까지 저장해 같은 리뷰는 다시 요청하지 않는다.
const TRANSLATION_KEY = "cheeseMapReviewTranslationV1";

export function detectLanguage(text) {
    const value = String(text || "").trim();
    if (/[가-힣ㄱ-ㅎㅏ-ㅣ]/u.test(value)) return "ko";
    if (/[ぁ-んァ-ヶー]/u.test(value)) return "ja";
    if (/[A-Za-z]/.test(value)) return "en";
    return "";
}

export const translateReview = (reviewId, text, targetLanguage) =>
    cachedTranslate({ storageKey: TRANSLATION_KEY, key: `${reviewId}:${targetLanguage}`, text, targetLanguage, limit: 300 });
