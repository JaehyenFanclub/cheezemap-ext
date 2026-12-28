package org.example.config;

import org.example.common.service.ImageStorageService;
import org.example.common.service.ImageStorageService.ImageFolder;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

// S3 버킷 미설정 시 로컬에 저장된 이미지를 /userImg/** 등으로 서빙
@Configuration
public class WebConfig implements WebMvcConfigurer {

    private final ImageStorageService imageStorageService;
    private final StringRedisTemplate redis;

    public WebConfig(ImageStorageService imageStorageService, StringRedisTemplate redis) {
        this.imageStorageService = imageStorageService;
        this.redis = redis;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        // 번역은 경로 화면이 역·노선 이름을 한꺼번에 요청하므로 넉넉하게 둔다
        limit(registry, "translate", "/api/translate", 120);
        limit(registry, "transit", "/api/route/transit", 20);
        limit(registry, "places", "/api/places/*", 60);
        limit(registry, "mail", "/user/email/send", 5);
        limit(registry, "suggest", "/api/schedules/suggest", 5);
    }

    private void limit(InterceptorRegistry registry, String name, String path, int perMinute) {
        registry.addInterceptor(new RateLimitInterceptor(redis, name, perMinute)).addPathPatterns(path);
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        String root = imageStorageService.localRoot().toUri().toString();
        if (!root.endsWith("/")) {
            root = root + "/";
        }
        for (ImageFolder folder : ImageFolder.values()) {
            registry.addResourceHandler("/" + folder.folderName() + "/**")
                    .addResourceLocations(root + folder.folderName() + "/");
        }
    }
}
