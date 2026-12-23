package org.example;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.time.LocalDateTime;
import org.example.auth.enums.SocialProvider;
import org.example.autoPlace.Entity.AutoPlace;
import org.example.autoPlace.Entity.AutoPlacePhoto;
import org.example.autoPlace.Repository.AutoPlaceRepository;
import org.example.config.JwtTokenProvider;
import org.example.group.entity.Group;
import org.example.group.repository.GroupRepository;
import org.example.place.domain.Place;
import org.example.place.repository.PlaceRepository;
import org.example.support.FakeRedis;
import org.example.user.entity.User;
import org.example.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

// 실제 HTTP 요청으로 권한·인증 규칙을 확인한다 (DB는 H2, Redis는 FakeRedis)
@SpringBootTest(webEnvironment = RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:security;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;NON_KEYWORDS=USER,GROUP,VALUE",
        "spring.datasource.username=sa", "spring.datasource.password=", "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.jpa.hibernate.ddl-auto=create", "spring.jpa.show-sql=false",
        "spring.jpa.properties.hibernate.globally_quoted_identifiers=true",
        "spring.jpa.properties.hibernate.globally_quoted_identifiers_skip_column_definitions=true",
        "jwt.secret=test-only-secret-test-only-secret-0123456789",
        "google.api.key=SERVERKEY", "google.browser.api.key=BROWSERKEY",
        "OAUTH2_GOOGLE_CLIENT_ID=x", "OAUTH2_GOOGLE_CLIENT_SECRET=x", "OAUTH2_NAVER_CLIENT_ID=x",
        "OAUTH2_NAVER_CLIENT_SECRET=x", "OAUTH2_LINE_CLIENT_ID=x", "OAUTH2_LINE_CLIENT_SECRET=x"})
class SecurityIntegrationTest {

    static final FakeRedis REDIS = new FakeRedis();
    static final String J = "application/json";
    static int n;

    @TestConfiguration
    static class RedisConfig {
        @Bean
        @Primary
        StringRedisTemplate fakeRedis() {
            return REDIS.template;
        }
    }

    @Value("${local.server.port}") int port;
    @Autowired UserRepository users;
    @Autowired PlaceRepository places;
    @Autowired GroupRepository groups;
    @Autowired AutoPlaceRepository autoPlaces;
    @Autowired PasswordEncoder encoder;
    @Autowired JwtTokenProvider jwt;
    final HttpClient http = HttpClient.newHttpClient();

    @BeforeEach
    void clearRedis() {
        REDIS.store.clear();
    }

    User user(boolean admin) {
        n++;
        User u = User.builder().userName("u").userNickname("nick" + n).password(encoder.encode("password")).email("u" + n + "@t.com")
                .phone("010" + n).birth(LocalDate.of(2000, 1, 1)).sex(true).isAdmin(admin).provider(SocialProvider.LOCAL).build();
        u.markCreated(null);
        return users.save(u);
    }

    String token(User u) {
        return jwt.createToken(users.findById(u.getId()).orElseThrow());
    }

    long place() {
        return places.save(Place.builder().placeName("p").placeCategory("c").placeAddress("a")
                .placeLatitude(1.0).placeLongitude(1.0).build()).getPlaceId();
    }

    HttpResponse<String> call(String method, String path, String body, String... headers) throws Exception {
        var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .method(method, body == null ? BodyPublishers.noBody() : BodyPublishers.ofString(body));
        if (headers.length > 0) b.headers(headers);
        if (body != null && b.build().headers().firstValue("Content-Type").isEmpty()) b.header("Content-Type", J);
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    int changePassword(String token, String next) throws Exception {
        StringBuilder form = new StringBuilder();
        String[][] fields = {{"currentPassword", "password"}, {"newPassword", next}, {"newPasswordConfirm", next}};
        for (String[] f : fields) form.append("--B\r\nContent-Disposition: form-data; name=\"%s\"\r\n\r\n%s\r\n".formatted(f[0], f[1]));
        return call("PUT", "/user/mypage/edit", form + "--B--\r\n", "token", token, "Content-Type", "multipart/form-data; boundary=B").statusCode();
    }

    @Test
    void 장소와_메뉴_쓰기는_관리자만() throws Exception {
        long id = place();
        String member = token(user(false));
        String edit = "{\"placeName\":\"x\"}";
        for (String path : new String[]{"/place/" + id, "/place/" + id + "/photo/1", "/place/" + id + "/menu/1", "/place/" + id + "/menu/1/photo/1"}) {
            assertThat(call("DELETE", path, null, "token", "").statusCode()).as(path).isEqualTo(401);
            assertThat(call("DELETE", path, null, "token", member).statusCode()).as(path).isEqualTo(403);
        }
        assertThat(call("PUT", "/place/" + id, edit, "token", "").statusCode()).isEqualTo(401);
        assertThat(call("PUT", "/place/" + id, edit, "token", member).statusCode()).isEqualTo(403);
        assertThat(call("POST", "/place", edit, "token", member).statusCode()).isEqualTo(403);
        assertThat(call("POST", "/place/" + id + "/menu", "{\"menuName\":\"m\"}", "token", member).statusCode()).isEqualTo(403);

        assertThat(call("GET", "/place/" + id, null).statusCode()).isEqualTo(200);
        assertThat(call("GET", "/place/" + id + "/review", null).statusCode()).isEqualTo(200);
        assertThat(call("POST", "/place/" + id + "/preference/like", null, "token", member).statusCode()).isEqualTo(204);
        assertThat(call("DELETE", "/place/" + place(), null, "token", token(user(true))).statusCode()).isEqualTo(200);
    }

    @Test
    void 비밀번호를_바꾸거나_탈퇴하면_기존_토큰은_못_쓴다() throws Exception {
        User u = user(false);
        String old = token(u);
        assertThat(changePassword(token(u), "password2")).isEqualTo(200);
        assertThat(call("GET", "/user/mypage", null, "token", old).statusCode()).isEqualTo(401);
        // 변경 전에 조회한 회원으로 뒤늦게 발급된 토큰(로그인 처리 중 변경)도 막는다
        assertThat(call("GET", "/user/mypage", null, "token", jwt.createToken(u)).statusCode()).isEqualTo(401);

        String a = token(u);
        String b = token(u); // 변경 직후 다시 로그인한 토큰은 바로 쓸 수 있다
        assertThat(call("GET", "/user/mypage", null, "token", a).statusCode()).isEqualTo(200);
        assertThat(call("DELETE", "/user/delete", null, "token", b).statusCode()).isEqualTo(200);
        assertThat(call("POST", "/group/create", "{\"groupDate\":\"2026-01-01 00:00:00\",\"groupName\":\"g\"}", "token", a).statusCode()).isEqualTo(401);
    }

    @Test
    void 공유한_그룹만_다른_회원에게_보인다() throws Exception {
        User owner = user(false);
        String other = token(user(false));
        String path = "/group/" + groups.save(Group.builder().groupDate(LocalDateTime.now()).groupMemo("비밀 메모").groupName("g").user(owner).build()).getGroupId();

        assertThat(call("GET", path, null).statusCode()).isEqualTo(401);
        assertThat(call("GET", path, null, "token", other).statusCode()).isEqualTo(400);
        assertThat(call("GET", path + "/share", null, "token", other).statusCode()).isEqualTo(400);
        assertThat(call("POST", path + "/clone", "{\"groupName\":\"c\"}", "token", other).statusCode()).isEqualTo(400);
        assertThat(call("GET", path, null, "token", token(owner)).body()).contains("비밀 메모");

        assertThat(call("GET", path + "/share", null, "token", token(owner)).statusCode()).isEqualTo(200);
        assertThat(call("GET", path, null, "token", other).statusCode()).isEqualTo(200);
        assertThat(call("POST", path + "/clone", "{\"groupName\":\"c\"}", "token", other).statusCode()).isEqualTo(201);
    }

    @Test
    void 응답에는_브라우저_키만_나간다() throws Exception {
        AutoPlace p = AutoPlace.builder().autoPlaceId("ChIJ1234567890").build();
        p.setName("n");
        p.setAddress("a");
        p.setRating(4.0);
        p.setUserRatingCount(1);
        p.addPhoto(AutoPlacePhoto.builder().photoUrl("https://places.googleapis.com/v1/places/a/photos/b/media?key=OLDKEY&maxHeightPx=400").build());
        autoPlaces.save(p);

        assertThat(call("GET", "/api/places/ChIJ1234567890", null).body())
                .contains("media?key=BROWSERKEY&maxHeightPx=400").doesNotContain("OLDKEY");
        assertThat(call("GET", "/api/public/config", null).body()).contains("BROWSERKEY").doesNotContain("SERVERKEY");
        assertThat(call("GET", "/api/places/photo?photoName=places/a/photos/b", null).headers().firstValue("location")).isEmpty();
    }

    @Test
    void 유료_API와_메일은_호출을_제한한다() throws Exception {
        for (int i = 0; i < 5; i++) assertThat(call("POST", "/user/email/send", "{}").statusCode()).isEqualTo(400);
        assertThat(call("POST", "/user/email/send", "{}").statusCode()).isEqualTo(429);

        assertThat(call("POST", "/api/translate", "{\"targetLanguage\":\"ko\",\"text\":\"" + "a".repeat(2001) + "\"}").body()).contains("2000자");
        assertThat(call("GET", "/api/places/tokyo", null).body()).contains("유효하지 않은 Google Place ID 형식입니다.");
    }

    @Test
    void 비밀번호는_8자_이상() throws Exception {
        String body = "{\"userName\":\"a\",\"userNickname\":\"pw\",\"password\":\"%s\",\"email\":\"pw@t.com\",\"phone\":\"0\",\"birth\":\"2000-01-01\"}";
        REDIS.store.put("email:verified:pw@t.com", "1");
        assertThat(call("POST", "/user/signup", body.formatted("1234567")).statusCode()).isEqualTo(400);
        assertThat(call("POST", "/user/signup", body.formatted("12345678")).statusCode()).isEqualTo(201);
        assertThat(changePassword(token(user(false)), "1234567")).isEqualTo(400);
    }

    @Test
    void 다른_출처와_비로그인_닉네임_조회를_막는다() throws Exception {
        assertThat(call("GET", "/api/public/config", null, "Origin", "https://evil.example")
                .headers().firstValue("access-control-allow-origin")).isEmpty();
        User u = user(false);
        String path = "/message/" + u.getUserNickname() + "/find";
        assertThat(call("GET", path, null).statusCode()).isEqualTo(401);
        assertThat(call("GET", path, null, "token", token(u)).body()).isEqualTo(String.valueOf(u.getId()));
    }

    @Test
    void 그룹_날짜와_메모를_저장하고_공유하면_장소_메모까지_복제한다() throws Exception {
        String owner = token(user(false));
        String other = token(user(false));
        long place = place();
        String created = call("POST", "/group/create", "{\"groupDate\":\"2027-01-01 09:00:00\",\"groupMemo\":\"m\",\"groupName\":\"g\"}", "token", owner).body();
        String path = "/group/" + created.replaceAll("\\D*201\\D*(\\d+)\\D*", "$1");
        String add = "{\"groupId\":" + path.substring(7) + ",\"placeId\":" + place + "%s}";

        // 메모 없이 다시 추가하면 막고, 메모가 있으면 메모만 바꾼다
        assertThat(call("POST", path + "/addPlace", add.formatted(""), "token", owner).statusCode()).isEqualTo(201);
        assertThat(call("POST", path + "/addPlace", add.formatted(""), "token", owner).statusCode()).isEqualTo(400);
        assertThat(call("POST", path + "/addPlace", add.formatted(",\"memo\":\"창가 자리\""), "token", owner).statusCode()).isEqualTo(201);
        assertThat(call("POST", path + "/addPlace", add.formatted(",\"memo\":\"x\""), "token", other).statusCode()).isEqualTo(400);
        assertThat(call("POST", path + "/addPlace", add.formatted(",\"memo\":\"" + "a".repeat(201) + "\""), "token", owner).statusCode()).isEqualTo(400);

        // 고른 날짜를 그대로 쓰고, 비운 메모는 지운다
        call("PUT", path + "/update", "{\"groupDate\":\"2027-02-03 10:30:00\",\"groupMemo\":\"\",\"groupName\":\"g2\"}", "token", owner);
        assertThat(call("GET", path, null, "token", owner).body())
                .contains("2027-02-03 10:30:00", "\"groupMemo\":\"\"", "g2", "\"placeMemos\":{\"" + place + "\":\"창가 자리\"}");

        // 복제할 때 비운 칸은 원본 값을 쓴다
        call("GET", path + "/share", null, "token", owner);
        assertThat(call("POST", path + "/clone", "{}", "token", other).statusCode()).isEqualTo(201);
        String copy = call("GET", "/group/my", null, "token", other).body().replaceAll("\\D", "");
        assertThat(call("GET", "/group/" + copy, null, "token", other).body()).contains("2027-02-03 10:30:00", "g2", "창가 자리");
    }

    @Test
    void 메뉴_목록은_누구나_본다() throws Exception {
        String path = "/place/" + place() + "/menu";
        assertThat(call("GET", path, null).body()).isEqualTo("[]");
        assertThat(call("POST", path, "{\"menuName\":\"라멘\",\"menuValue\":\"900\"}", "token", token(user(true))).statusCode()).isEqualTo(201);
        assertThat(call("GET", path, null).body()).contains("라멘", "900");
    }

    @Test
    void 리뷰는_장소마다_한_번만() throws Exception {
        String member = token(user(false));
        String path = "/place/" + place() + "/review";
        String form = "--B\r\nContent-Disposition: form-data; name=\"rating\"\r\n\r\n5\r\n--B\r\nContent-Disposition: form-data; name=\"content\"\r\n\r\nc\r\n--B--\r\n";
        String type = "multipart/form-data; boundary=B";
        assertThat(call("POST", path, form, "token", member, "Content-Type", type).statusCode()).isEqualTo(201);
        var again = call("POST", path, form, "token", member, "Content-Type", type);
        assertThat(again.statusCode()).isEqualTo(400);
        assertThat(again.body()).contains("이미 이 장소에 리뷰를 작성했습니다");
        assertThat(call("POST", path, form, "token", token(user(false)), "Content-Type", type).statusCode()).isEqualTo(201);
    }
}
