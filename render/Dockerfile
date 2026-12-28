# Render 무료 요금제용: 화면(nginx)과 백엔드(Spring)를 컨테이너 하나로 묶는다. 빌드 기준 폴더는 저장소 루트
FROM node:22-alpine AS web
WORKDIR /app
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/index.html frontend/vite.config.js ./
COPY frontend/src src
COPY frontend/public public
RUN npm run build

FROM eclipse-temurin:17-jdk-alpine AS api
WORKDIR /app
COPY Chizu/gradlew Chizu/build.gradle Chizu/settings.gradle ./
COPY Chizu/gradle gradle
COPY Chizu/src src
RUN sh gradlew bootJar -x test --no-daemon

FROM eclipse-temurin:17-jre-alpine
WORKDIR /app
RUN apk add --no-cache nginx && adduser -S spring && chown -R spring /app /var/lib/nginx /var/log/nginx /run/nginx
COPY render/nginx.conf /etc/nginx/nginx.conf
COPY --from=web /app/dist /usr/share/nginx/html
COPY --from=api /app/build/libs/*.jar app.jar
USER spring
# nginx는 Spring이 준비된 뒤에 연다. 그 전까지는 Render가 대기 화면을 보여 준다
CMD (until wget -qO- http://127.0.0.1:8080/api/public/config; do sleep 2; done >/dev/null 2>&1; nginx) & \
    exec java -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -Duser.timezone=Asia/Seoul -jar app.jar \
    --server.address=127.0.0.1 --spring.jpa.show-sql=false
