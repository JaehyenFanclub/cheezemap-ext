package org.example.common.service;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import org.example.common.service.ImageStorageService.ImageFolder;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;

class ImageStorageServiceLocalTest {

    @TempDir
    Path tempDir;

    @Test
    void storesAndDeletesLocallyWhenBucketBlank() {
        ImageStorageService service = new ImageStorageService(null, "", "ap-northeast-2", "", tempDir.toString());
        MockMultipartFile file = new MockMultipartFile("photo", "a.png", "image/png", new byte[]{1, 2, 3});

        String path = service.store(file, ImageFolder.REVIEW);

        assertTrue(path.startsWith("/reviewImg/") && path.endsWith(".png"));
        Path saved = tempDir.resolve(path.substring(1));
        assertTrue(Files.exists(saved));

        service.deleteByStoredPath("/reviewImg/../../outside.png"); // 루트 밖 경로는 무시
        service.deleteByStoredPath(path);
        assertFalse(Files.exists(saved));
    }
}
