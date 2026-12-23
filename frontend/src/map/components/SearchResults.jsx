import { useEffect, useRef } from "react";
import { useApp } from "../AppContext.jsx";
import { panelPadding } from "../googleMaps.js";
import { categoryLabel, poiVisual } from "../googlePlaces.js";
import { sheetDrag } from "./Modal.jsx";

const TEXT = {
    ko: { title: n => `검색 결과 ${n}곳`, close: "검색 결과 닫기" },
    ja: { title: n => `検索結果 ${n}件`, close: "検索結果を閉じる" },
    en: { title: n => `${n} results`, close: "Close search results" }
};

// 검색 결과 목록 + 지도 번호 핀. 하나를 누르면 장소 상세를 연다 (장소 패널을 접으면 목록이 다시 보인다).
export default function SearchResults({ results, map, onOpen, onClose }) {
    const { language } = useApp();
    const text = TEXT[language] || TEXT.ko;
    const panelRef = useRef(null);
    const openRef = useRef(onOpen);
    openRef.current = onOpen;

    useEffect(() => {
        const { maps } = window.google;
        const bounds = new maps.LatLngBounds();
        const markers = results.map((item, i) => {
            bounds.extend(item.position);
            const marker = new maps.Marker({ map, position: item.position, label: String(i + 1), title: item.name });
            marker.addListener("click", () => openRef.current(item));
            return marker;
        });
        map.fitBounds(bounds, panelPadding(map, panelRef.current));
        return () => markers.forEach(marker => marker.setMap(null));
    }, [results, map]);

    return (
        <section ref={panelRef} className="recommend-panel search-results" {...sheetDrag(panelRef, onClose)}>
            <div className="recommend-header">
                <h2>{text.title(results.length)}</h2>
                <button type="button" className="schedule-close" aria-label={text.close} onClick={onClose}><i className="ti ti-x"></i></button>
            </div>
            <div className="place-list">
                {results.map((item, i) => {
                    const visual = poiVisual(item.primaryType);
                    return (
                        <button type="button" key={item.id} className="mini-place" onClick={() => onOpen(item)}>
                            <span className="mini-image" style={{ background: visual.bg }}>
                                <i className={visual.iconClass} style={{ color: visual.iconColor }} aria-hidden="true"></i>
                            </span>
                            <span className="mini-place-copy">
                                <span className="mini-place-category">{categoryLabel(item.primaryType, language)}</span>
                                <strong>{i + 1}. {item.name}</strong>
                                <small className="mini-place-stats"><span>{item.address}</span></small>
                            </span>
                            <i className="ti ti-chevron-right mini-place-arrow" aria-hidden="true"></i>
                        </button>
                    );
                })}
            </div>
        </section>
    );
}
