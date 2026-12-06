package com.pvpsit.facility.config;

import java.util.regex.Pattern;

public final class InputSanitizer {

    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[A-Za-z0-9._%+\\-]+@[A-Za-z0-9.\\-]+\\.[A-Za-z]{2,}$");
    private static final Pattern SAFE_DATA_IMAGE = Pattern.compile("^data:image/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\\s]+$", Pattern.CASE_INSENSITIVE);
    private static final int MAX_IMAGE_LENGTH = 3_000_000; // ~2.2 MB binary image as Base64

    private InputSanitizer() {}

    public static boolean isBlank(String value) {
        return value == null || value.trim().isEmpty();
    }

    public static boolean isValidEmail(String email) {
        return !isBlank(email) && EMAIL_PATTERN.matcher(email.trim()).matches();
    }

    public static String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase();
    }

    public static boolean isSafeImageUrl(String url) {
        if (url == null || url.trim().isEmpty()) {
            return true;
        }
        String trimmed = url.trim();
        if (trimmed.length() > MAX_IMAGE_LENGTH) {
            return false;
        }
        String lower = trimmed.toLowerCase();
        if (lower.startsWith("https://") || lower.startsWith("http://")) {
            return true;
        }
        return SAFE_DATA_IMAGE.matcher(trimmed).matches();
    }
}
