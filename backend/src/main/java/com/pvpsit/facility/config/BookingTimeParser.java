package com.pvpsit.facility.config;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class BookingTimeParser {

    // Pattern for: 2026-10-06 at 10:00 AM - 12:00 PM or 12-10-2026 at 9:00 AM - 11:00 AM
    private static final Pattern RANGE_PATTERN = Pattern.compile(
        "^(\\d{2,4}[-/]\\d{1,2}[-/]\\d{2,4})\\s+at\\s+(\\d{1,2}:\\d{2}\\s*[AP]M)\\s*-\\s*(\\d{1,2}:\\d{2}\\s*[AP]M)$",
        Pattern.CASE_INSENSITIVE
    );

    // Pattern for: 2026-10-06 at 10:00 AM
    private static final Pattern SINGLE_PATTERN = Pattern.compile(
        "^(\\d{2,4}[-/]\\d{1,2}[-/]\\d{2,4})\\s+at\\s+(\\d{1,2}:\\d{2}\\s*[AP]M)$",
        Pattern.CASE_INSENSITIVE
    );

    private static final DateTimeFormatter TIME_FORMATTER = DateTimeFormatter.ofPattern("h:mm a", Locale.US);
    private static final DateTimeFormatter TIME_FORMATTER_2 = DateTimeFormatter.ofPattern("hh:mm a", Locale.US);

    public record TimeSlot(LocalDate date, LocalTime start, LocalTime end) {}

    private BookingTimeParser() {}

    public static LocalDate parseDate(String dateStr) {
        String trimmed = dateStr.trim();
        if (trimmed.contains("-")) {
            String[] parts = trimmed.split("-");
            if (parts[0].length() == 4) {
                return LocalDate.of(Integer.parseInt(parts[0]), Integer.parseInt(parts[1]), Integer.parseInt(parts[2]));
            } else if (parts[2].length() == 4) {
                return LocalDate.of(Integer.parseInt(parts[2]), Integer.parseInt(parts[1]), Integer.parseInt(parts[0]));
            }
        } else if (trimmed.contains("/")) {
            String[] parts = trimmed.split("/");
            if (parts[0].length() == 4) {
                return LocalDate.of(Integer.parseInt(parts[0]), Integer.parseInt(parts[1]), Integer.parseInt(parts[2]));
            } else if (parts[2].length() == 4) {
                return LocalDate.of(Integer.parseInt(parts[2]), Integer.parseInt(parts[0]), Integer.parseInt(parts[1]));
            }
        }
        throw new IllegalArgumentException("Unsupported date format: " + dateStr);
    }

    public static LocalTime parseTime(String timeStr) {
        String normalized = timeStr.trim().toUpperCase(Locale.US);
        if (!normalized.contains(" ")) {
            normalized = normalized.replace("AM", " AM").replace("PM", " PM");
        }
        try {
            return LocalTime.parse(normalized, TIME_FORMATTER);
        } catch (Exception e) {
            return LocalTime.parse(normalized, TIME_FORMATTER_2);
        }
    }

    public static TimeSlot parseSlot(String timeStr) {
        if (timeStr == null || timeStr.trim().isEmpty()) {
            return null;
        }
        String trimmed = timeStr.trim();
        Matcher rangeMatcher = RANGE_PATTERN.matcher(trimmed);
        if (rangeMatcher.matches()) {
            LocalDate date = parseDate(rangeMatcher.group(1));
            LocalTime start = parseTime(rangeMatcher.group(2));
            LocalTime end = parseTime(rangeMatcher.group(3));
            return new TimeSlot(date, start, end);
        }

        Matcher singleMatcher = SINGLE_PATTERN.matcher(trimmed);
        if (singleMatcher.matches()) {
            LocalDate date = parseDate(singleMatcher.group(1));
            LocalTime start = parseTime(singleMatcher.group(2));
            return new TimeSlot(date, start, start.plusHours(1));
        }
        return null;
    }

    public static boolean isCurrentlyActive(String timeStr) {
        try {
            TimeSlot slot = parseSlot(timeStr);
            if (slot == null) {
                return false;
            }
            LocalDateTime now = LocalDateTime.now(ZoneId.of("Asia/Kolkata"));
            if (!slot.date().equals(now.toLocalDate())) {
                return false;
            }
            LocalTime currentTime = now.toLocalTime();
            return !currentTime.isBefore(slot.start()) && !currentTime.isAfter(slot.end());
        } catch (Exception e) {
            return false;
        }
    }

    public static boolean overlaps(TimeSlot a, TimeSlot b) {
        if (a == null || b == null || !a.date().equals(b.date())) {
            return false;
        }
        return a.start().isBefore(b.end()) && b.start().isBefore(a.end());
    }
}
