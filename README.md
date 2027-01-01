# 🧀 치즈맵 (Cheezemap)
<img src="docimg/mainpage.png" width="800" />
<br>

## ❇️ [프로젝트 개요](https://github.com/JaehyenFanclub/cheezemap)

### 개발 기간 및 인원

- 26.12.02 - 26.12.29
- 3인 개발(프론트 1, 백엔드 2)

### 프로젝트 소개
**치즈맵(Cheezemap)** 은 지도 위에서 원하는 장소를 탐색하고, 관심 장소를 그룹으로 모아 공유할 수 있는 위치 기반 웹 서비스입니다.  
서비스명은 일본어로 지도를 의미하는 **地図(ちず, Chizu)** 와 **Cheese** 의 발음이 비슷한 점에서 착안해 지었습니다.

설계 단계에서는 단순한 장소 검색 서비스를 넘어 **개인화된 장소 추천**과 **사용자 간의 경험 공유**에 중점을 두었습니다. 사용자의 좋아요·즐겨찾기·리뷰·그룹 활동과 연령·성별 등의 사용자 세그먼트 데이터를 활용해 개인의 취향에 맞는 주변 장소를 추천하고, 그룹과 리뷰, 메시지 기능을 통해 함께 방문할 장소를 계획하고 경험을 공유할 수 있도록 구성했습니다.

관심 있는 장소를 저장하고 그룹으로 공유하는 것부터 리뷰와 메시지를 통한 사용자 간 소통, 개인화된 장소 추천, AI 여행 일정 제안, 경로 탐색 및 번역 기능까지 하나의 서비스 흐름으로 연결하여 장소 탐색부터 방문 계획과 경험 공유까지 지원하도록 구현했습니다.

- [ERD](https://www.erdcloud.com/d/g47ek3tiHtyLd5HNY)
- [API 명세서](https://app.notion.com/p/be6fac4c960783bb85188138d1710d4c?v=3e1fac4c9607837c83250868f457399a)
- [프로젝트 링크](https://cheezemap.life)
</br>

## 👨‍👩‍👧‍👦 팀원 소개

| <div align="center">김태일<br>[kimkkorry](https://github.com/kimkkorry)</div><div align="center"> | <div align="center">한규원<br>[akaneblue](https://github.com/akaneblue)</div> | <div align="center">한재헌<br>[woolee1209-png](https://github.com/woolee1209-png)</div> |
| :---------------------------------------------------------------------------- | :---------------------------------------------------------------------------- | :---------------------------------------------------------------------------- |
| <div align="center"><img src="https://via.placeholder.com/150" width=150 /></div> | <div align="center"><img src="docimg/hangw.png" width=150 /></div> | <div align="center"><img src="https://via.placeholder.com/150" width=150 /></div> |
| <div align="center">`공통`<br>DB 설계<br>PR 리뷰·머지<br>`협업`<br>브랜치 관리<br>`장소 수집`<br>Google Places API(New) 연동·다단계 Fallback·AutoPlace<br>`장소 관리`<br>외부 Google ID·내부 placeId 분리·Stripe Lock 동시성 제어<br>`메뉴`<br>Place 종속 메뉴 CRUD·이미지 Multipart 업로드<br>`인프라`<br>Docker·GHCR·GitHub Actions CI/CD</div> | <div align="center">`공통`<br>저장소 운영<br>PR 리뷰·머지<br>`협업`<br>브랜치 관리<br>`인증/인가`<br>JWT·회원관리·Blacklist 로그아웃<br>Google/Naver/LINE OAuth2 통합<br>이메일 인증·로그인 시도 제한<br>`리뷰`<br>CRUD·이미지·좋아요 / 추천 데이터 연동<br>`추천`<br>행동·세그먼트·통계 기반 개인화 랭킹<br>`경로`<br>NAVITIME 대중교통 API Backend Proxy<br>`AI 일정`<br>Gemini 기반 여행 일정 제안<br>`프론트엔드`<br>정적 HTML/JS → React 전환<br>`인프라`<br>Docker·GHCR·GitHub Actions CI/CD<br>Render 배포 전환</div> | <div align="center">`프론트엔드`<br>지도 UI 구현<br>Google Maps API 연동<br>카테고리별 지도 필터링<br>장소 검색 및 상세 정보 UI<br>Google Directions 경로 안내<br>Wikimedia 이미지 Fallback<br>`사용자 UI`<br>회원가입·로그인<br>마이페이지<br>리뷰·좋아요·즐겨찾기<br>그룹 관리 화면<br>`UI/UX`<br>다크모드·날씨 카드<br>한국어·일본어 전환</div> |

## 🚀 기술 스택

Category | Stack
--- | --- |
Language | ![Java](https://img.shields.io/badge/java%2017-007396?style=for-the-badge&logo=java&logoColor=white)
IDE | ![intellij-idea](https://img.shields.io/badge/intellij%20idea-000000?style=for-the-badge&logo=intellijidea&logoColor=white)
Framework | ![Spring Boot](https://img.shields.io/badge/Spring%20Boot%204.1.4-6DB33F?style=for-the-badge&logo=springboot&logoColor=white)
Build Tool | ![gradle](https://img.shields.io/badge/gradle-02303A?style=for-the-badge&logo=gradle&logoColor=white)
Database | ![PostgreSQL](https://img.shields.io/badge/postgresql%2018-4169E1?style=for-the-badge&logo=postgresql&logoColor=white) ![Redis](https://img.shields.io/badge/redis-FF4438?style=for-the-badge&logo=redis&logoColor=white)
Library | ![Spring Security](https://img.shields.io/badge/spring%20security-6DB33F?style=for-the-badge&logo=springsecurity&logoColor=white) ![JPA](https://img.shields.io/badge/JPA-6DB33F?style=for-the-badge) ![Lombok](https://img.shields.io/badge/lombok-BC3A2C?style=for-the-badge) ![JWT](https://img.shields.io/badge/JWT-000000?style=for-the-badge&logo=jsonwebtokens&logoColor=white)
API | ![Swagger](https://img.shields.io/badge/springdoc%20openapi-85EA2D?style=for-the-badge&logo=swagger&logoColor=black) ![Google Maps](https://img.shields.io/badge/google%20maps-4285F4?style=for-the-badge&logo=googlemaps&logoColor=white) ![Google Places](https://img.shields.io/badge/google%20places%20api-EA4335?style=for-the-badge&logo=google&logoColor=white) ![OAuth2](https://img.shields.io/badge/oauth2-000000?style=for-the-badge) ![NAVITIME](https://img.shields.io/badge/NAVITIME-0066FF?style=for-the-badge) ![Google Translate](https://img.shields.io/badge/google%20translate-4285F4?style=for-the-badge&logo=googletranslate&logoColor=white) ![Gemini](https://img.shields.io/badge/gemini-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white)
Frontend | ![React](https://img.shields.io/badge/react%2019-61DAFB?style=for-the-badge&logo=react&logoColor=black) ![Vite](https://img.shields.io/badge/vite%207-646CFF?style=for-the-badge&logo=vite&logoColor=white) ![JavaScript](https://img.shields.io/badge/javascript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
Infra | ![Docker](https://img.shields.io/badge/docker-2496ED?style=for-the-badge&logo=docker&logoColor=white) ![Render](https://img.shields.io/badge/render-000000?style=for-the-badge&logo=render&logoColor=white) ![nginx](https://img.shields.io/badge/nginx-009639?style=for-the-badge&logo=nginx&logoColor=white)
Tools | ![GitHub](https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=GitHub&logoColor=white) ![git](https://img.shields.io/badge/git-F05032?style=for-the-badge&logo=git&logoColor=white)

<details>
<summary><strong>📣기술 & 라이브러리 선정 이유</strong></summary>
<div markdown="1">
  <br/>
  <details>
  <summary><strong> 1️⃣ Spring Boot 4.1.4</strong></summary>
    <div markdown="1">

    1. 스타터 의존성으로 웹·보안·JPA를 빠르게 구성할 수 있습니다.
    2. 내장 서버로 별도의 WAS 없이 `Chizu` 모듈을 바로 실행할 수 있습니다.
    3. Spring Security OAuth2 Client와 JWT 필터를 함께 쓰기 좋습니다.
    4. springdoc-openapi로 Swagger UI를 바로 붙일 수 있습니다.

  </details>

  <details>
  <summary><strong> 2️⃣ PostgreSQL & Redis</strong></summary>
    <div markdown="1">

    1. 장소·리뷰·그룹 등 관계형 데이터가 많아 RDB가 적합합니다.
    2. Render가 PostgreSQL과 Redis 호환 Key Value를 함께 제공해 `render.yaml` 하나로 연결할 수 있습니다.
    3. JPA `ddl-auto=update`로 엔티티와 스키마를 맞춰가며 개발합니다.
    4. 이메일 인증코드·로그아웃 토큰·로그인 실패 횟수처럼 만료가 필요한 값은 Redis TTL로 관리합니다.
    5. 테스트는 H2 인메모리 DB(PostgreSQL 모드)로 실행합니다.

  </details>

  <details>
  <summary><strong> 3️⃣ JWT & Spring Security & OAuth2</strong></summary>
    <div markdown="1">

    1. 로컬 회원가입/로그인은 JWT 헤더 인증으로 Stateless하게 처리합니다.
    2. Google, Naver, LINE 소셜 로그인을 Spring Security OAuth2 Client로 연동합니다.
    3. 로그아웃한 토큰은 만료 시각까지 Redis 블랙리스트에 두어 재사용을 막습니다.
    4. 화면과 API를 같은 도메인에서 제공해 CORS를 열지 않습니다.

  </details>

  <details>
  <summary><strong> 4️⃣ Google Maps & Places API</strong></summary>
    <div markdown="1">

    1. 커스텀 마커 대신 Google 기본 POI를 사용해 지도 UX를 유지합니다.
    2. 카테고리별 Cloud Map ID로 음식점/카페/의료/관광/교통 POI를 필터링합니다.
    3. Places API(New)로 장소 상세·사진을 가져와 `AutoPlace`에 캐시합니다.
    4. Place ID가 바뀌는 경우 Text Search로 재조회하는 fallback이 있습니다.

  </details>

  <details>
  <summary><strong> 5️⃣ springdoc-openapi</strong></summary>
    <div markdown="1">

    1. 컨트롤러 어노테이션만으로 API 문서를 생성합니다.
    2. `/swagger-ui.html`에서 인증·장소·그룹 API를 바로 호출할 수 있습니다.
    3. 프론트와 백엔드가 같은 저장소에 있어 계약 확인이 쉽습니다.

  </details>

  <details>
  <summary><strong> 6️⃣ React & Vite</strong></summary>
    <div markdown="1">

    1. 정적 HTML/JS로 만든 화면을 React 컴포넌트로 나눠 유지보수하기 쉽게 바꿨습니다.
    2. 지도·회원가입·프로필 수정·추가 정보 입력 페이지를 React Router로 나누고 페이지 단위로 lazy 로드합니다.
    3. 개발 중에는 Vite 프록시, 배포 환경에서는 nginx가 API 경로만 Spring으로 넘깁니다.
    4. 지도 클릭 → 장소 카드 → 그룹/리뷰 흐름을 한 화면에서 처리합니다.

  </details>

  <details>
  <summary><strong> 7️⃣ Docker & Render</strong></summary>
    <div markdown="1">

    1. Multi-stage 빌드로 실행 이미지에는 JRE·nginx·빌드 결과물만 담고 Non-root(`spring`)로 실행합니다.
    2. `render.yaml`(Blueprint)에 웹 서비스·PostgreSQL·Redis를 함께 선언해 인프라 설정을 코드로 관리합니다.
    3. Push하면 Render가 직접 빌드·배포하므로 별도의 이미지 저장소나 SSH 배포 스크립트가 필요 없습니다.
    4. 무료 요금제에 맞춰 화면(nginx)과 백엔드(Spring)를 컨테이너 하나로 묶었습니다.

  </details>

  <details>
  <summary><strong> 8️⃣ NAVITIME & Translation & Gemini API</strong></summary>
    <div markdown="1">

    1. RapidAPI NAVITIME TotalNavi를 Backend Proxy로 호출해 API Key를 프론트에 노출하지 않습니다.
    2. Google Cloud Translation으로 리뷰·쪽지 텍스트를 ko/ja/en으로 번역합니다.
    3. Gemini가 그룹에 담은 장소로 날짜별 일정을 만들고, 서버가 휴무일·이동 거리를 다시 검증합니다.

  </details>

</div>
</details>
</br>

## 📁 아키텍처
```
Cheezemap/
├── render.yaml                     # Render Blueprint (웹 서비스 + PostgreSQL + Redis)
├── render/                         # Render 배포용: 화면 + 백엔드를 컨테이너 하나로 묶음
│   ├── Dockerfile                  # Vite 빌드 → Gradle 빌드 → JRE + nginx 실행
│   └── nginx.conf                  # API 경로는 Spring으로, 나머지는 React로
├── docker-compose.yml              # 로컬: 백엔드(app) + 프론트(web) 빌드·실행
├── Chizu/                          # 백엔드 (Gradle Spring Boot 모듈)
│   ├── Dockerfile                  # 로컬 Compose용 백엔드 이미지
│   ├── build.gradle
│   ├── src/main/java/org/example/
│   │   ├── auth/                   # 소셜 로그인 (Google / Naver / LINE)
│   │   ├── user/                   # 회원가입, 이메일 인증, JWT 로그인, 마이페이지
│   │   ├── place/                  # 장소 CRUD, 좋아요·즐겨찾기, 선호도, 주변 추천
│   │   ├── autoPlace/              # Google Places 연동·캐시
│   │   ├── menu/                   # 장소별 메뉴·메뉴 사진
│   │   ├── group/                  # 그룹 CRUD, 공유, 복제
│   │   ├── placeGroup/             # 그룹-장소 매핑, 장소별 메모
│   │   ├── schedule/               # AI 여행 일정 제안 (Gemini)
│   │   ├── review/                 # 리뷰·사진·좋아요
│   │   ├── message/                # 1:1 메시지
│   │   ├── route/                  # NAVITIME 대중교통 경로 Proxy
│   │   ├── translate/              # Google Translate 리뷰·쪽지 번역
│   │   ├── common/                 # 공통 엔티티·enum, 이미지 저장 (S3 / 로컬)
│   │   ├── config/                 # Security, JWT, Redis 블랙리스트, 호출 제한, OpenAPI
│   │   └── exception/
│   ├── src/main/resources/         # application.properties
│   └── src/test/                   # 단위·보안 통합 테스트
├── frontend/                       # 프론트엔드 (React + Vite)
│   ├── Dockerfile, nginx.conf      # 로컬 Compose용 프론트 이미지
│   ├── vite.config.js              # 개발 서버, API 프록시
│   ├── public/                     # 이미지, 약관 페이지
│   └── src/
│       ├── pages/                  # 지도, 회원가입, 프로필 수정, 추가 정보 입력
│       ├── map/                    # 지도·장소·그룹·일정·경로 컴포넌트와 로직
│       └── styles/
└── docimg/                         # README 이미지
```

```
요청 흐름:
- 브라우저 → nginx → React 화면 (Google Maps JS)
- 브라우저 → nginx → Spring REST API (JWT 헤더 또는 OAuth2 콜백)
- Google Places API → AutoPlace 저장 후 Place와 연결
- 추천 API → 반경 내 장소를 평점·리뷰 수·연령/성별 히트로 정렬
- 일정 API → 영업시간·이동 시간 계산 → Gemini → 서버 검증 후 저장
- 대중교통 경로 API → Backend Proxy → RapidAPI NAVITIME
- 자동차·도보 경로 → 브라우저에서 Google Maps JS 경로 라이브러리 호출
- 번역 API → Google Cloud Translation (ko / ja / en)
```

<br>

## 📊 ERD 설계
<img src="docimg/erd.png" width="800px" />

> 위 그림은 초기 설계 기준이라 이후 추가된 장소 좋아요·일정 테이블이 빠져 있습니다. 현재 구조는 아래 목록을 참고해 주세요.

### 테이블 구조 (엔티티 기준)
<details>
<summary><strong>상세 테이블 구조</strong></summary>

#### 👤 유저 관련
- 유저 (`users`) — 로컬/소셜 계정, 생년월일·성별, Soft Delete
- 유저 사진 (`UserPhoto`)

#### 📍 장소 관련
- 장소 (`place`) — 좌표, 카테고리, Google Place ID, 평점 집계
- 장소 사진 (`PlacePhoto`)
- 장소 좋아요 (`PlaceLike`)
- 장소 즐겨찾기 (`PlaceSaved`)
- 장소 선호도 (`place_preference`) — 연령대·성별 세그먼트 hit
- 자동 수집 장소 (`autoPlace`) — Google Places 캐시
- 자동 수집 사진 (`AutoPlacePhoto`)

#### 🍽️ 메뉴 관련
- 메뉴 (`menu`)
- 메뉴 사진 (`MenuPhoto`)

#### 📁 그룹 관련
- 그룹 (`table_group`) — `group`은 SQL 예약어라 테이블명 변경
- 그룹-장소 (`PlaceGroup`) — 장소별 메모

#### 🗓️ 일정 관련
- 일정 (`Schedule`) — 시작일·일수, 출발 시간, 숙소, 테마
- 일정 장소 (`ScheduleItem`) — 날짜별 방문 순서, 이동 시간·메모

#### ⭐ 리뷰 관련
- 리뷰 (`reviews`)
- 리뷰 사진 (`ReviewPhoto`)
- 리뷰 좋아요 (`ReviewLike`)

#### 💬 메시지 관련
- 메시지 (`Message`) — 송신/수신, 읽음, 수정 여부

</details>

<br>

## 🌐 API 설계
- Swagger UI: [https://cheezemap.life/swagger-ui.html](https://cheezemap.life/swagger-ui.html)

### 도메인 구성
```
✅ 인증/인가: 이메일 인증 회원가입·로그인, JWT, 토큰 블랙리스트 로그아웃, 로그인 시도 제한
✅ 소셜 로그인: Google / Naver / LINE OAuth2 (+ Google People API 프로필 보강)
✅ 장소: 등록/수정/삭제·사진(관리자), 좋아요·즐겨찾기, 클릭 선호도 기록
✅ 추천: 현재 위치 반경 내 평점·리뷰·세그먼트 히트 가중 정렬 (Top 20)
✅ Google Places: Place ID로 상세 조회, DB 캐시
✅ 메뉴: 장소별 메뉴 조회, 등록/수정/삭제·사진(관리자)
✅ 그룹: 생성/수정/삭제, 장소 추가, 공유, 복제
✅ 일정: 그룹 장소로 AI 일정 제안, 조회/삭제 (`/api/schedules`)
✅ 리뷰: 작성/수정/삭제, 사진, 좋아요 토글, 별점→선호도(`+5~-5`), 사용자 리뷰 최신순 조회
✅ 메시지: 송수신, 수정/삭제, 미읽음 개수, 닉네임 검색
✅ 유저: 마이페이지 조회/수정, 프로필 사진, Soft Delete 탈퇴
✅ 경로: NAVITIME 대중교통 경로 Backend Proxy (`GET /api/route/transit`)
✅ 번역: Google Translate 리뷰, 쪽지 번역 (`POST /api/translate`)
```

<br>

##  🛠 주요 기능
```
🔐 인증: 이메일 인증 회원가입 | JWT 로그인 | 로그인 시도 제한 | Blacklist 로그아웃 | Google/Naver/LINE
👤 유저: 마이페이지 | 프로필 사진 | 비밀번호 변경 | Soft Delete 탈퇴 | 내 리뷰
🗺️ 지도: Google 기본 POI | 카테고리 Map ID 필터 | 장소 클릭 카드 | 휠체어 접근 장소 표시
📍 장소: 등록·수정·삭제·사진(관리자) | 좋아요 | 즐겨찾기 | 선호도(hit)
🎯 추천: 반경 검색 | 평점 Shrinkage | 리뷰 Log 가중 | 세그먼트 hit 0.6
🍽️ 메뉴: 조회 | 등록·수정·삭제·사진(관리자)
📁 그룹: 생성 | 공유 | 복제 | 그룹에 장소 담기
🗓️ 일정: AI 일정 제안 | 테마 | 숙소 기준 동선 | 영업시간 반영
⭐ 리뷰: 작성 | 사진 | 좋아요 | 장소 평점·리뷰 수 갱신 | 별점→선호도 `+5~-5`
💬 메시지: 1:1 채팅 | 미읽음 알림
🚇 경로: NAVITIME 대중교통 (최대 5개, time_optimized) | Google 자동차·도보
🌐 번역: 리뷰, 쪽지 텍스트 ko / ja / en
🐳 인프라: Docker | Render Blueprint 자동 배포
```

<details>
  <summary><strong>1️⃣ JWT 인증/인가 & 소셜 로그인</strong></summary>
  <br>

- [x] 로컬 회원가입/로그인 후 JWT 발급 (BCrypt 비밀번호)
- [x] 회원가입 이메일 인증 — 6자리 코드, 5분 유효, 5회 초과 시 재발급
- [x] 로그인 5회 실패마다 잠금 (5분 → 15분 → 30분), IP별 분당 20회 제한
- [x] 이메일·닉네임·전화번호 중복 검증
- [x] 요청 헤더 기반 JWT 필터
- [x] 로그아웃 시 토큰 블랙리스트 (Redis), 비밀번호 변경 시 기존 토큰 무효화
- [x] Google / Naver / LINE OAuth2 → 서비스 JWT 통합 발급
- [x] 기존 로컬 계정과 소셜 계정 연결
- [x] Google People API로 생일·성별·전화번호 보강
- [x] Soft Delete 기반 회원 탈퇴
- [x] 소셜 제공자 목록 API (`/user/auth/oauth2/providers`)
</details>

<details>
  <summary><strong>2️⃣ 지도 & Google Places</strong></summary>
  <br>

- [x] Google Maps JS로 일본 리전 지도 표시
- [x] 음식점/카페/편의·의료/관광/교통 카테고리별 Map ID 전환
- [x] POI 클릭 시 Places API로 상세 조회
- [x] 조회한 장소를 `AutoPlace`에 캐시해 Google API 재호출 최소화
- [x] 휠체어 접근 정보가 확인된 주변 장소 표시
- [x] 서버용 키와 브라우저용 키 분리, 외부 API·메일 발송 IP별 호출 제한
</details>

<details>
  <summary><strong>3️⃣ 주변 장소 추천</strong></summary>
  <br>

- [x] Haversine 거리로 반경 내 후보 수집 (최대 100개 → Top 20)
- [x] 평점 Shrinkage(베이지안 prior) + 리뷰 수 Log 가중 + 연령/성별 hit
- [x] 기본 가중치: 평점 0.2, 리뷰 0.2, 세그먼트 hit 0.6
- [x] 행동별 선호도 누적 — 좋아요 `+2`, 즐겨찾기 `+3`, 그룹 추가 `+5`, 리뷰 별점 `-5~+5`
- [x] 성별 기반 추천 API (`/place/recommend/gender`)
</details>

<details>
  <summary><strong>4️⃣ 그룹</strong></summary>
  <br>

- [x] 내 그룹 생성/조회/수정/삭제
- [x] 그룹에 장소 추가·삭제 (추가 시 선호도 `+5`)
- [x] 그룹 공유 — 공유한 그룹만 다른 회원이 조회·복제 가능
- [x] 그룹 복제(clone)
</details>

<details>
  <summary><strong>5️⃣ 리뷰 & 메시지</strong></summary>
  <br>

- [x] 장소별 리뷰 CRUD 및 Multipart 이미지 업로드
- [x] 리뷰 수정 시 이미지 추가·선택 삭제
- [x] 리뷰 좋아요 토글
- [x] 리뷰 변경에 따른 장소 평점·리뷰 수 갱신
- [x] 리뷰 별점에 따른 장소 선호도 반영 (`1~5점 → -5~+5`)
  - 1점 `-5` / 2점 `-3` / 3점 `+1` / 4점 `+3` / 5점 `+5`
- [x] 사용자 작성 리뷰 최신순 조회 (`/user/me/reviews`)
- [x] 사용자 간 메시지 송수신
- [x] 미읽음 개수 조회, 닉네임으로 상대 찾기
</details>

<details>
  <summary><strong>6️⃣ 장소 좋아요·즐겨찾기</strong></summary>
  <br>

- [x] 장소 좋아요 토글 (`/api/places/{placeId}/like`)
- [x] 장소 즐겨찾기 저장 (`/api/places/{placeId}/save`)
- [x] 내 좋아요·즐겨찾기 목록 조회
</details>

<details>
  <summary><strong>7️⃣ 경로 & 번역</strong></summary>
  <br>

- [x] `GET /api/route/transit` — NAVITIME TotalNavi Backend Proxy
- [x] 출발·도착 좌표 검증, 출발 시간 미지정 시 도쿄 현지 시간
- [x] `shape` / `time_optimized` 등 옵션 서버 관리, 최대 5개 경로
- [x] API Key 백엔드 관리 (프론트 미노출)
- [x] 자동차·도보 경로는 Google Maps JS 경로 라이브러리로 계산 (자동차는 통행료 포함)
- [x] `POST /api/translate` — Google Translate (ko / ja / en)
</details>

<details>
  <summary><strong>8️⃣ AI 여행 일정</strong></summary>
  <br>

- [x] `POST /api/schedules/suggest` — 그룹에 담은 장소로 최대 7일 일정 생성 (Gemini)
- [x] 가족·커플·친구·혼자 테마별 하루 방문 수와 체류 시간, 추천 장소 종류 적용
- [x] 숙소를 지정하면 매일 숙소에서 출발해 숙소로 돌아오는 동선 구성
- [x] Google Places 영업시간을 반영해 휴무일 배정 방지
- [x] 이동 시간은 서버가 계산하고, 영업시간 위반이 줄거나 거리가 10% 넘게 줄 때만 2-opt로 순서 보정
- [x] 일정에 넣지 못한 장소와 이유 표시
</details>

<br>

## ⭐ 배포

[Render](https://render.com) Blueprint로 배포합니다. 웹 서비스·PostgreSQL·Redis 설정은 모두 `render.yaml`에 있습니다.

**배포 흐름**

`Blueprint에 연결한 브랜치에 Push → Render가 render/Dockerfile 빌드 → 자동 배포`

<details>
  <summary><strong> Render 구성</strong></summary>
  <br>

| 이름 | 종류 | 역할 |
| --- | --- | --- |
| `cheezemap` | Web Service (Docker) | nginx + Spring Boot를 컨테이너 하나로 실행 |
| `cheezemap-db` | PostgreSQL 18 | 서비스 데이터 |
| `cheezemap-redis` | Key Value (Redis 호환) | 이메일 인증코드, 로그아웃 토큰, 호출 제한 |

- nginx가 10000번 포트로 요청을 받아 API 경로는 Spring(8080)으로, 나머지는 React 화면으로 보냅니다.
- nginx는 Spring이 준비된 뒤에 열립니다.
- API 경로를 추가하면 `render/nginx.conf`, `frontend/nginx.conf`, `frontend/vite.config.js`의 경로 목록을 함께 수정해야 합니다.
</details>

<details>
  <summary><strong> 처음 배포하기</strong></summary>
  <br>

1. Render 대시보드에서 **New > Blueprint**를 선택하고 이 저장소를 연결합니다.
2. `render.yaml`에 `sync: false`로 표시된 값(메일, Google, Gemini, NAVITIME, OAuth 키)을 화면에서 입력합니다. DB·Redis 접속 정보와 `JWT_SECRET`은 자동으로 채워집니다.
3. 도메인을 연결했다면 환경변수에 `SITE_URL=https://도메인`을 추가합니다.
4. Google·Naver·LINE 개발자 콘솔에 `https://도메인/login/oauth2/code/{google|naver|line}`을 콜백 주소로 등록합니다.
</details>

<details>
  <summary><strong> 무료 요금제 주의사항</strong></summary>
  <br>

- 15분 동안 요청이 없으면 서버가 잠들어, 다음 첫 접속이 느립니다.
- 서버 디스크는 재배포·재시작·잠들 때마다 초기화됩니다. 업로드한 이미지를 보존하려면 `AWS_S3_BUCKET` 등 S3 환경변수를 설정해야 합니다.
- PostgreSQL은 생성 30일 뒤 만료되고, 14일 안에 유료로 바꾸지 않으면 데이터가 삭제됩니다. 백업도 지원하지 않습니다.
- Key Value는 재시작하면 데이터가 사라집니다.
- SMTP 25·465·587 포트가 막혀 있어 2525 포트를 지원하는 Brevo로 메일을 보냅니다.

자세한 내용은 [Render 무료 요금제 문서](https://render.com/docs/free)를 참고해 주세요.
</details>

<br>

## 💻 로컬 실행

**준비물**: JDK 17, Node.js 22, PostgreSQL, Redis

저장소 루트에 `.env` 파일을 만듭니다.

```properties
# 필수
SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/cheezemap_db
SPRING_DATASOURCE_USERNAME=
SPRING_DATASOURCE_PASSWORD=
# 32바이트 이상
JWT_SECRET=
GOOGLE_API_KEY=

# 필수 (사용하지 않는 소셜 로그인도 비워 두면 실행되지 않으므로 임의 값을 넣습니다)
OAUTH2_GOOGLE_CLIENT_ID=
OAUTH2_GOOGLE_CLIENT_SECRET=
OAUTH2_GOOGLE_REDIRECT_URI=http://localhost:5173/login/oauth2/code/google
OAUTH2_NAVER_CLIENT_ID=
OAUTH2_NAVER_CLIENT_SECRET=
OAUTH2_NAVER_REDIRECT_URI=http://localhost:5173/login/oauth2/code/naver
OAUTH2_LINE_CLIENT_ID=
OAUTH2_LINE_CLIENT_SECRET=
OAUTH2_LINE_REDIRECT_URI=http://localhost:5173/login/oauth2/code/line

# 선택: AI 일정, 대중교통 경로
GEMINI_API_KEY=
NAVITIME_API_KEY=

# 선택: 이메일 회원가입 (Gmail 계정과 앱 비밀번호)
MAIL_USERNAME=
MAIL_PASSWORD=
```

Redis 주소는 기본값이 `localhost:6379`이며 `REDIS_HOST`, `REDIS_PORT`로 바꿀 수 있습니다. 이미지는 S3를 설정하지 않으면 `uploads/` 폴더에 저장됩니다.

**백엔드** — Gradle 모듈은 루트가 아니라 `Chizu/`입니다. IntelliJ에서도 `Chizu` 폴더를 Gradle 프로젝트로 열어야 합니다.

```bash
cd Chizu
./gradlew bootRun
```

**프론트엔드**

```bash
cd frontend
npm install
npm run dev
```

- 화면: `http://localhost:5173`
- Swagger: `http://localhost:8080/swagger-ui.html`

<details>
  <summary><strong> Docker Compose로 실행</strong></summary>
  <br>

`docker-compose.yml`은 백엔드와 프론트만 실행합니다. PostgreSQL과 Redis는 따로 띄우고, 컨테이너에서 접근할 수 있도록 `.env`의 주소를 바꿔야 합니다.

```properties
SPRING_DATASOURCE_URL=jdbc:postgresql://host.docker.internal:5432/cheezemap_db
REDIS_HOST=host.docker.internal
```

소셜 로그인을 쓴다면 `OAUTH2_*_REDIRECT_URI`의 포트도 `3000`으로 바꿉니다.

```bash
docker compose up --build
```

- 화면: `http://localhost:3000`
</details>

</br>

## 🐞 Trouble Shooting

<details>
  <summary><strong>1️⃣ OAuth2 제공자별 사용자 정보 차이로 인한 회원가입 실패</strong></summary>
    <div markdown="1">

**문제 상황**

Google, Naver, LINE 등 소셜 로그인 제공자마다 반환하는 사용자 정보와 제공 범위에 차이가 존재하여, 로컬 회원가입에서 필수값으로 설정한 일부 정보가 OAuth2 인증 과정에서 전달되지 않는 문제 발생.

**원인**

OAuth2 제공자별로 이름, 전화번호 등의 사용자 프로필 제공 여부와 반환 필드가 상이하여 모든 필수 회원정보를 인증 단계에서 확보하기 어려운 구조.

**해결**

소셜 로그인으로 최초 회원 생성 시 바로 회원가입을 완료하지 않고 **추가 정보 입력 단계**를 거치도록 인증 흐름 수정.

- OAuth2 인증 → 기본 프로필 정보 확보
- 필수 정보가 부족한 경우 추가 정보 입력창으로 이동
- 사용자가 부족한 정보를 입력한 후 최종 회원 생성
- 이후 서비스 내부에서는 로컬 회원과 동일한 사용자 정보 구조로 관리

**결과**

소셜 제공자의 사용자 정보 차이에 관계없이 **일관된 회원가입 프로세스 확보** 및 필수 회원정보 누락 문제 해결.

  </details>

<details>
  <summary><strong>2️⃣ 회원 탈퇴 시 연관 데이터로 인한 삭제 실패</strong></summary>
    <div markdown="1">

**문제 상황**

회원 탈퇴 시 리뷰, 그룹 등의 다른 데이터와 회원 정보가 연관되어 있어 회원 레코드를 실제로 삭제할 경우 **외래키 제약 조건으로 인해 삭제가 실패하는 문제 발생**.

**원인**

사용자 데이터가 여러 도메인과 연결되어 있어 물리 삭제 시 연관된 데이터를 함께 삭제하거나 참조 관계를 모두 정리해야 하는 구조.

**해결**

회원 삭제 방식을 **물리 삭제(Hard Delete)에서 논리 삭제(Soft Delete) 방식으로 변경**.

- 회원 데이터에 `deleted` 상태값 추가
- 탈퇴 시 회원 레코드는 유지하고 `deleted = true` 처리
- 개인정보는 랜덤 UUID 기반의 값으로 치환하여 기존 개인정보 제거
- 이메일·전화번호 등 UNIQUE 제약이 존재하는 필드는 더 이상 사용되지 않는 값으로 변경
- 삭제된 계정은 일반 로그인 및 서비스 이용 대상에서 제외

**결과**

연관 데이터의 외래키 제약을 유지하면서도 회원 탈퇴 처리 가능.

또한 탈퇴한 계정의 개인정보를 제거하고, **동일 이메일·전화번호로 재가입하는 경우에도 UNIQUE 제약 충돌이 발생하지 않도록 처리**.

  </details>

<details>
  <summary><strong>3️⃣ GitHub Container Registry (GHCR) 이미지 태그 대소문자 오류 및 배포 실패</strong></summary>
    <div markdown="1">

> Render로 옮기기 전, GitHub Actions와 GHCR로 배포하던 때의 기록입니다. 해당 워크플로는 현재 저장소에 없습니다.

**문제 상황**

GitHub Actions를 통한 CI/CD 배포 중 `docker pull` 과정에서 `unable to get image ... invalid reference format: repository name ... must be lowercase` 에러가 발생하며 배포가 실패함.

**원인**

Docker의 명세 규칙상 이미지 및 레포지토리 이름은 오직 소문자(Lowercase)만 허용함. 하지만 GitHub Organization/User 이름(`JaehyenFanclub`)에 대문자가 포함되어 있어, `${{ github.repository }}` 변수를 그대로 태그로 사용할 경우 Docker 규격 위반이 발생함.

**해결**

CI/CD 파이프라인(Workflow) 내에서 Docker 이미지를 빌드 및 푸시하기 전, GitHub 레포지토리명을 강제로 소문자로 변환하는 로직을 추가함.

- Workflow 실행 시 `${GITHUB_REPOSITORY}` 환경변수 값을 소문자로 변환
- 변환된 소문자 변수(`REPO_LOWER`)를 활용해 GHCR 이미지 태그(`ghcr.io/${{ env.REPO_LOWER }}:main`) 지정 및 빌드/푸시 수행

**결과**

GHCR 이미지 경로가 `ghcr.io/jaehyenfanclub/cheezemap:main`과 같이 소문자로 정상 변환되어 이미지 푸시 및 EC2에서의 `docker pull` 배포 작업이 에러 없이 동작함. 또한 차후 대소문자가 섞인 레포지토리명을 사용하더라도 배포가 안정적으로 유지되도록 구조 개선.

  </details>

<details>
  <summary><strong>4️⃣ 최적화되지 않은 AI 여행 동선</strong></summary>
    <div markdown="1">

**문제 상황**

AI가 만든 일정이 숙소에서 5번째 장소까지 남북을 오가는 비효율적인 동선으로 생성됨.

**원인**

AI가 장소의 좌표만 보고 거리를 짐작해 방문 순서를 정함.

**해결**

세 단계에 걸쳐 개선함.

- 1차: 서버가 거리순으로 재정렬 → 영업시간 검사에서 거부되어 효과 없음
- 2차: **영업시간 위반이 적은 순서를 우선**하고, 위반 수가 같으면 거리가 짧은 순서를 선택
- 3차: 서버가 계산한 **이동 시간표를 AI에 전달**해 거리를 짐작하지 않고 비교만 하도록 변경

**결과**

3일 21곳 테스트에서 20곳을 지역별로 배치했고, 영업시간이 확인된 곳은 모두 영업시간 안에 방문하는 일정이 생성됨.

</div>
</details>

<details>
  <summary><strong>5️⃣ 영업시간 추가 후 장소 조회 실패</strong></summary>
    <div markdown="1">

**문제 상황**

Google Places 응답에 영업시간 항목을 추가한 뒤 새 장소 조회가 모두 실패하고, 장소 저장까지 되지 않음.

```
InvalidDefinitionException: Cannot construct instance of com.fasterxml.jackson…JsonNode
```

**원인**

응답을 읽는 도구는 Jackson 3인데, 추가한 항목은 Jackson 2의 `JsonNode` 타입이었음. 이름은 같지만 패키지가 달라 변환할 수 없음.

**해결**

Jackson 버전과 무관한 `Map` 타입으로 변경하고, 실제와 같은 Jackson 3로 응답을 읽는 테스트를 추가함.

```java
// 변경 전: Jackson 2 타입
JsonNode regularOpeningHours;

// 변경 후: 버전과 무관한 타입
Map<String, Object> regularOpeningHours;
```

**결과**

새 장소 조회가 정상화되고 영업시간도 DB에 저장됨. 같은 오류가 다시 생기면 테스트에서 발견할 수 있음.

</div>
</details>

<details>
  <summary><strong>6️⃣ 비밀번호를 바꿔도 유지되는 다른 기기의 로그인</strong></summary>
    <div markdown="1">

**문제 상황**

비밀번호를 바꿔도 다른 기기의 로그인이 최대 24시간 유지되는 문제를 보안 점검 중 발견함.

**원인**

토큰의 서명, 만료 시간, 로그아웃 여부만 확인해 다른 기기에서 발급받은 토큰을 차단할 수 없는 구조.

**해결**

회원과 토큰에 같은 **버전 번호**를 저장하고 요청마다 비교하도록 변경함.

- 로그인 시 회원의 현재 버전 번호를 토큰에 저장
- 비밀번호를 바꾸면 회원의 버전 번호를 1 증가
- 요청마다 두 번호를 비교해 다르면 401로 거절

| 시점 | 로그인한 기기 | 토큰 | 회원 | 결과 |
| --- | --- | --- | --- | --- |
| 비밀번호 변경 전 | PC | 0번 | 0번 | 통과 |
| 비밀번호 변경 전 | 휴대폰 | 0번 | 0번 | 통과 |
| 비밀번호 변경 후 | PC | 0번 | 1번 | 401 거절 |
| 비밀번호 변경 후 | 휴대폰 | 0번 | 1번 | 401 거절 |
| 비밀번호 변경 후 | 다시 로그인한 기기 | 1번 | 1번 | 통과 |

**결과**

비밀번호를 바꾸는 즉시 모든 기기에서 다시 로그인해야 함. 비밀번호 변경과 회원 탈퇴 모두 기존 토큰이 거절되는 것을 자동 테스트로 확인함.

</div>
</details>
