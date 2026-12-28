import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const backend = process.env.BACKEND_URL || "http://localhost:8080";

// Spring은 API만 담당한다. 이 경로들만 백엔드로 넘기고 나머지(페이지, css, js, png)는 프론트가 응답한다.
// nginx.conf의 백엔드 경로 목록과 같이 바꿔야 한다.
const BACKEND_PATHS =
    "^/(api|user|place|group|message|oauth2|login|userImg|reviewImg|placeImg|menuImg|swagger-ui|swagger-ui[.]html|v3)(/|[?]|$)";

export default defineConfig({
    plugins: [react()],
    server: {
        port: 5173,
        proxy: {
            [BACKEND_PATHS]: { target: backend, changeOrigin: false }
        }
    }
});
