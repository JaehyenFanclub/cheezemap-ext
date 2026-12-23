import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "../AppContext.jsx";
import { LOCALES, rt } from "../routes.js";

const WEATHER_URL =
    "https://api.open-meteo.com/v1/forecast?latitude=35.6762&longitude=139.6503" +
    "&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m" +
    "&timezone=Asia%2FTokyo";

function weatherInfo(code) {
    if (code === 0) return { key: "weather.clear", icon: "sun" };
    if ([1, 2].includes(code)) return { key: "weather.mainlyClear", icon: "cloud-sun" };
    if (code === 3) return { key: "weather.overcast", icon: "cloud" };
    if ([45, 48].includes(code)) return { key: "weather.fog", icon: "fog" };
    if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { key: "weather.rain", icon: "rain" };
    if ([71, 73, 75, 77, 85, 86].includes(code)) return { key: "weather.snow", icon: "snow" };
    if ([95, 96, 99].includes(code)) return { key: "weather.thunder", icon: "thunder" };
    return { key: "weather.unknown", icon: "cloud" };
}

const ICON_PATHS = {
    sun: [<circle key="c" cx="12" cy="12" r="3.5" />, "M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.42-1.41M17.66 6.34l1.41-1.41"],
    "cloud-sun": ["M8 7.5a4.5 4.5 0 0 1 8.36-2.32", "M16 2v2M21 7h-2M19.54 3.46l-1.42 1.42", "M7.5 19h9a3.5 3.5 0 0 0 .4-6.98A5.5 5.5 0 0 0 6.4 10.5 4.25 4.25 0 0 0 7.5 19Z"],
    cloud: ["M6.5 19h10a3.5 3.5 0 0 0 .4-6.98A5.5 5.5 0 0 0 6.4 10.5 4.25 4.25 0 0 0 6.5 19Z"],
    fog: ["M7 15h10a3 3 0 0 0 .34-5.98A4.8 4.8 0 0 0 8.2 7.8 3.6 3.6 0 0 0 7 15Z", "M5 18h14M7 21h10"],
    rain: ["M6.5 15h10a3.5 3.5 0 0 0 .4-6.98A5.5 5.5 0 0 0 6.4 6.5 4.25 4.25 0 0 0 6.5 15Z", "M8 18l-1 2M12 18l-1 2M16 18l-1 2"],
    snow: ["M6.5 14h10a3.5 3.5 0 0 0 .4-6.98A5.5 5.5 0 0 0 6.4 5.5 4.25 4.25 0 0 0 6.5 14Z", "M8 18h.01M12 20h.01M16 18h.01"],
    thunder: ["M6.5 14h10a3.5 3.5 0 0 0 .4-6.98A5.5 5.5 0 0 0 6.4 5.5 4.25 4.25 0 0 0 6.5 14Z", "M13 14l-3 5h3l-1 3 4-6h-3l1-2"]
};

function WeatherIcon({ name }) {
    return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            {(ICON_PATHS[name] || ICON_PATHS.cloud).map((d, i) => (typeof d === "string" ? <path key={i} d={d} /> : d))}
        </svg>
    );
}

const tokyoTime = language =>
    new Intl.DateTimeFormat(LOCALES[language], { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit", hour12: false })
        .format(new Date());

export default function WeatherButton() {
    const { language, t, showToast } = useApp();
    const [weather, setWeather] = useState(null);
    const [status, setStatus] = useState("loading");
    const [open, setOpen] = useState(false);
    const [time, setTime] = useState(() => tokyoTime(language));
    const buttonRef = useRef(null);

    const load = useCallback(async () => {
        setStatus("loading");
        try {
            const response = await fetch(WEATHER_URL);
            if (!response.ok) throw new Error(`날씨 API 오류: ${response.status}`);
            const current = (await response.json()).current;
            if (!current) throw new Error("현재 날씨 데이터가 없습니다.");
            setWeather({
                temperature: current.temperature_2m,
                apparentTemperature: current.apparent_temperature,
                humidity: current.relative_humidity_2m,
                weatherCode: current.weather_code,
                windSpeed: current.wind_speed_10m
            });
            setStatus("ready");
        } catch (error) {
            console.error("도쿄 날씨 조회 실패:", error);
            setStatus("failed");
            showToast("toast.weatherFailed");
        }
    }, [showToast]);

    useEffect(() => { load(); }, [load]);

    useEffect(() => {
        setTime(tokyoTime(language));
        const timer = setInterval(() => setTime(tokyoTime(language)), 30 * 1000);
        return () => clearInterval(timer);
    }, [language]);

    // 바깥을 누르거나 ESC를 누르면 상세 정보를 닫는다.
    useEffect(() => {
        const close = event => {
            if (event.type === "keydown" ? event.key === "Escape" : !buttonRef.current?.contains(event.target)) setOpen(false);
        };
        document.addEventListener("click", close);
        document.addEventListener("keydown", close);
        return () => {
            document.removeEventListener("click", close);
            document.removeEventListener("keydown", close);
        };
    }, []);

    const info = weather && weatherInfo(weather.weatherCode);
    const condition = info
        ? t(info.key)
        : status === "failed" ? rt(language, "조회 실패", "取得失敗", "Unavailable") : rt(language, "날씨 확인 중", "天気を確認中", "Checking weather");
    const temperature = weather ? `${Math.round(weather.temperature)}℃` : "--℃";

    return (
        <button
            ref={buttonRef}
            type="button"
            className={`weather-button${open ? " open" : ""}${status === "loading" ? " is-loading" : ""}`}
            aria-label={rt(language, "도쿄 현재 날씨", "東京の現在の天気", "Current weather in Tokyo")}
            aria-expanded={open}
            title={info ? `${rt(language, "도쿄", "東京", "Tokyo")} · ${condition} · ${temperature} · ${time}` : undefined}
            onClick={() => (weather ? setOpen(prev => !prev) : load())}
        >
            <span className="weather-icon" aria-label={info ? condition : undefined}>
                <WeatherIcon name={info?.icon || "cloud"} />
            </span>
            <strong>{temperature}</strong>
            <time>{time}</time>
            <span className="weather-expanded-content" aria-hidden={!open}>
                <span className="weather-divider"></span>
                <span className="weather-condition">{condition}</span>
                <span className="weather-detail-item">
                    <i className="ti ti-temperature" aria-hidden="true"></i>
                    <span>{rt(language, "체감", "体感", "Feels")}</span>
                    <strong>{weather ? `${Math.round(weather.apparentTemperature)}℃` : "--℃"}</strong>
                </span>
                <span className="weather-detail-item">
                    <i className="ti ti-droplet" aria-hidden="true"></i>
                    <span id="weatherHumidityLabel">{rt(language, "습도", "湿度", "Humidity")}</span>
                    <strong id="weatherHumidity">{weather ? `${weather.humidity}%` : "--%"}</strong>
                </span>
                <span className="weather-detail-item">
                    <i className="ti ti-wind" aria-hidden="true"></i>
                    <span id="weatherWindLabel">{rt(language, "풍속", "風速", "Wind")}</span>
                    <strong id="weatherWind">{weather ? `${weather.windSpeed}km/h` : "--km/h"}</strong>
                </span>
            </span>
            <i className="ti ti-chevron-down weather-arrow" aria-hidden="true"></i>
        </button>
    );
}
