package com.pvpsit.facility.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;

@Service
public class BrevoEmailService {

    private static final Logger logger = LoggerFactory.getLogger(BrevoEmailService.class);
    private static final String BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";

    @Value("${app.brevo.api-key:}")
    private String apiKey;

    @Value("${app.brevo.sender-email:noreply@pvpsit.edu}")
    private String senderEmail;

    @Value("${app.brevo.sender-name:PVPSIT Facility Manager}")
    private String senderName;

    @Value("${app.brevo.required:false}")
    private boolean brevoRequired;

    @Value("${app.otp.expiration-seconds:600}")
    private long otpExpirationSeconds;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    public boolean isConfigured() {
        return apiKey != null && !apiKey.trim().isEmpty();
    }

    public void sendOtpEmail(String recipientEmail, String recipientName, String otpCode, String purpose) {
        if (!isConfigured()) {
            if (brevoRequired) {
                throw new IllegalStateException("Email verification service (Brevo) is not configured.");
            }
            logger.warn("[BREVO NOT CONFIGURED - DEV OTP] Purpose={} | To={} | Code={}", purpose, recipientEmail, otpCode);
            return;
        }

        long minutes = Math.max(1, otpExpirationSeconds / 60);
        String safeName = HtmlUtils.htmlEscape(recipientName != null && !recipientName.isBlank() ? recipientName : "User");
        String safeCode = HtmlUtils.htmlEscape(otpCode);
        String actionLabel = switch (purpose == null ? "" : purpose.toUpperCase()) {
            case "SIGNUP" -> "complete your registration";
            case "PASSWORD_RESET" -> "reset your password";
            default -> "sign in to your account";
        };

        String subject = "PVPSIT Facility Manager — Your verification code (" + otpCode + ")";
        String htmlContent = """
                <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px; color: #111827;">
                  <p style="font-size: 13px; color: #6b7487; margin: 0 0 8px;">PVPSIT Campus Facility Manager</p>
                  <h2 style="font-size: 20px; font-weight: 600; margin: 0 0 16px;">Verification code</h2>
                  <p style="font-size: 14px; line-height: 1.5; color: #374151; margin: 0 0 20px;">
                    Hello %s, use the 6-digit code below to %s:
                  </p>
                  <div style="background: #f5f7fa; border: 1px solid #e5e7eb; border-radius: 10px; padding: 16px; text-align: center; margin: 0 0 20px;">
                    <span style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #111827;">%s</span>
                  </div>
                  <p style="font-size: 13px; color: #6b7487; margin: 0;">
                    This code expires in %d minutes. If you did not request this, you can safely ignore this email.
                  </p>
                </div>
                """.formatted(safeName, actionLabel, safeCode, minutes);

        String textContent = String.format(
                "Hello %s,\n\nYour PVPSIT Facility Manager verification code to %s is: %s\n\nThis code expires in %d minutes. If you did not request this, ignore this email.",
                recipientName != null && !recipientName.isBlank() ? recipientName : "User",
                actionLabel,
                otpCode,
                minutes
        );

        Map<String, Object> payload = Map.of(
                "sender", Map.of("name", senderName, "email", senderEmail),
                "to", List.of(Map.of("email", recipientEmail, "name", recipientName != null && !recipientName.isBlank() ? recipientName : recipientEmail)),
                "subject", subject,
                "htmlContent", htmlContent,
                "textContent", textContent
        );

        try {
            String jsonBody = objectMapper.writeValueAsString(payload);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(BREVO_API_URL))
                    .timeout(Duration.ofSeconds(15))
                    .header("accept", "application/json")
                    .header("content-type", "application/json")
                    .header("api-key", apiKey.trim())
                    .POST(HttpRequest.BodyPublishers.ofString(jsonBody))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                logger.error("Brevo API returned status {} body={}", response.statusCode(), response.body());
                throw new IllegalStateException("Failed to deliver verification email via Brevo.");
            }
            logger.info("Sent {} OTP email via Brevo to {}", purpose, recipientEmail);
        } catch (IllegalStateException ex) {
            throw ex;
        } catch (Exception ex) {
            logger.error("Error calling Brevo API for {}", recipientEmail, ex);
            throw new IllegalStateException("Unable to send verification email right now.", ex);
        }
    }
}
