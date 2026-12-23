import { useEffect, useRef } from "react";
import { useApp, useLeave } from "../AppContext.jsx";

// 손잡이(::before)가 보이는 시트·패널: 맨 위에서(안쪽 목록도 맨 위일 때) 아래로 90px 넘게 끌면 onDown, 위로 끌면 onUp.
export function sheetDrag(ref, onDown, onUp) {
    const end = event => {
        const box = ref.current;
        if (box.dragY == null) return;
        const dy = event.type === "touchend" ? event.changedTouches[0].clientY - box.dragY : 0; // touchcancel은 제자리로
        box.dragY = null;
        box.style.transition = "transform .3s var(--ease-out)";
        box.style.transform = dy > 90 && onDown ? "translateY(100%)" : "";
        if (dy > 90 && onDown) setTimeout(() => { onDown(); box.style.transform = ""; }, 200);
        if (dy < -40 && onUp) onUp();
    };
    return {
        onTouchStart: event => {
            const box = ref.current;
            const atTop = el => el.scrollTop <= 0 && (el === box || atTop(el.parentElement));
            box.dragY = atTop(event.target) && getComputedStyle(box, "::before").content.startsWith('"') ? event.touches[0].clientY : null;
        },
        onTouchMove: event => {
            const box = ref.current;
            if (box.dragY == null || !onDown) return;
            box.style.transition = "none";
            box.style.transform = `translateY(${Math.max(0, event.touches[0].clientY - box.dragY)}px)`;
        },
        onTouchEnd: end,
        onTouchCancel: end
    };
}

// 예전 .modal-backdrop/.modal 마크업 그대로. 항상 렌더링해 두고 show 클래스로 열고 닫는다 (CSS 전환 효과 유지).
// onClose: 닫기(× / 바깥 클릭) 대신 할 일. 없으면 그냥 닫는다.
// draft: 글을 쓰는 창. 입력한 뒤 바깥 클릭/ESC로 닫으면 먼저 확인한다.
export default function Modal({ id, name, className, labelledBy, onClose, draft, children }) {
    const { t, modal, closeModal: closeAll } = useApp();
    const closeModal = onClose || closeAll;
    const open = modal === name;
    const boxRef = useRef(null);
    const { leave, touch } = useLeave(closeModal, open);

    // 열리면 첫 입력칸에 포커스
    useEffect(() => {
        if (!open) return;
        const timer = setTimeout(() => boxRef.current?.querySelector("input")?.focus(), 50);
        return () => clearTimeout(timer);
    }, [open]);

    return (
        <div
            id={id}
            className={`modal-backdrop${open ? " show" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy}
            onClick={event => event.target === event.currentTarget && leave()}
        >
            <div className={`modal ${className}`} ref={boxRef} onChange={draft ? touch : undefined} {...sheetDrag(boxRef, leave)}>
                <button type="button" className="modal-close" aria-label={t("schedule.close")} onClick={closeModal}>×</button>
                {children}
            </div>
        </div>
    );
}
