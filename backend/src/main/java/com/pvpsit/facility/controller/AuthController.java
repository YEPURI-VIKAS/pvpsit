package com.pvpsit.facility.controller;

import com.pvpsit.facility.config.InputSanitizer;
import com.pvpsit.facility.config.JwtTokenProvider;
import com.pvpsit.facility.model.EmailOtp;
import com.pvpsit.facility.model.LoginHistory;
import com.pvpsit.facility.model.User;
import com.pvpsit.facility.repository.EmailOtpRepository;
import com.pvpsit.facility.repository.LoginHistoryRepository;
import com.pvpsit.facility.repository.UserRepository;
import com.pvpsit.facility.service.BrevoEmailService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final int MAX_LOGIN_FAILURES = 10;
    private static final long RATE_WINDOW_MS = 5 * 60 * 1000L;
    private static final int MAX_RESENDS = 3;
    private static final String PURPOSE_PASSWORD_RESET = "PASSWORD_RESET";
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private final Map<String, Deque<Long>> loginFailures = new ConcurrentHashMap<>();

    private record OtpCheckResult(EmailOtp record, User user, ResponseEntity<?> error) {}

    @Value("${app.otp.required:true}")
    private boolean otpRequired;

    @Value("${app.otp.expiration-seconds:600}")
    private long otpExpirationSeconds;

    @Value("${app.otp.max-attempts:5}")
    private int otpMaxAttempts;

    @Value("${app.otp.resend-cooldown-seconds:30}")
    private long resendCooldownSeconds;

    @Value("${app.otp.dev-expose:false}")
    private boolean otpDevExpose;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private EmailOtpRepository emailOtpRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtTokenProvider tokenProvider;

    @Autowired
    private LoginHistoryRepository loginHistoryRepository;

    @Autowired
    private BrevoEmailService brevoEmailService;

    private Map<String, Object> buildUserMap(User user) {
        Map<String, Object> userMap = new HashMap<>();
        userMap.put("id", user.getId());
        userMap.put("email", user.getEmail());
        userMap.put("fullName", user.getFullName());
        userMap.put("role", user.getRole());
        userMap.put("emailVerified", Boolean.TRUE.equals(user.getEmailVerified()));
        userMap.put("avatarUrl", user.getAvatarUrl() != null ? user.getAvatarUrl() : "");
        userMap.put("avatar_url", user.getAvatarUrl() != null ? user.getAvatarUrl() : "");
        userMap.put("createdAt", user.getCreatedAt() != null
                ? user.getCreatedAt().atOffset(ZoneOffset.UTC).toInstant().toString()
                : null);
        userMap.put("lastLogin", user.getLastLogin() != null
                ? user.getLastLogin().atOffset(ZoneOffset.UTC).toInstant().toString()
                : null);
        return userMap;
    }

    private boolean isRateLimited(String key) {
        long now = Instant.now().toEpochMilli();
        Deque<Long> timestamps = loginFailures.get(key);
        if (timestamps == null) return false;
        while (!timestamps.isEmpty() && now - timestamps.peekFirst() > RATE_WINDOW_MS) {
            timestamps.pollFirst();
        }
        return timestamps.size() >= MAX_LOGIN_FAILURES;
    }

    private void recordFailure(String key) {
        long now = Instant.now().toEpochMilli();
        loginFailures.computeIfAbsent(key, k -> new ConcurrentLinkedDeque<>()).addLast(now);
    }

    private User getAuthenticatedUser(Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof User user)) {
            return null;
        }
        return userRepository.findByEmail(user.getEmail()).orElse(null);
    }

    private String generateSixDigitOtp() {
        return String.format("%06d", SECURE_RANDOM.nextInt(1_000_000));
    }

    private Map<String, Object> issueOtpChallenge(User user, String purpose) {
        // Invalidate any previous unused OTP challenges for this email and purpose
        List<EmailOtp> previous = emailOtpRepository.findByEmailAndPurposeAndUsedFalse(user.getEmail(), purpose);
        if (!previous.isEmpty()) {
            previous.forEach(p -> p.setUsed(true));
            emailOtpRepository.saveAll(previous);
        }

        String code = generateSixDigitOtp();
        String challengeId = UUID.randomUUID().toString();
        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);

        EmailOtp record = new EmailOtp();
        record.setChallengeId(challengeId);
        record.setEmail(user.getEmail());
        record.setPurpose(purpose);
        record.setOtpHash(passwordEncoder.encode(code));
        record.setCreatedAt(now);
        record.setLastSentAt(now);
        record.setExpiresAt(now.plusSeconds(otpExpirationSeconds));
        record.setAttempts(0);
        record.setResendCount(0);
        record.setUsed(false);
        emailOtpRepository.save(record);

        brevoEmailService.sendOtpEmail(user.getEmail(), user.getFullName(), code, purpose);

        String challengeToken = tokenProvider.generateOtpChallengeToken(user.getEmail(), challengeId, purpose);
        Map<String, Object> response = new HashMap<>();
        response.put("otpRequired", true);
        response.put("challengeToken", challengeToken);
        response.put("email", user.getEmail());
        response.put("purpose", purpose);
        response.put("expiresInSeconds", otpExpirationSeconds);
        response.put("resendCooldownSeconds", resendCooldownSeconds);
        response.put("brevoConfigured", brevoEmailService.isConfigured());
        response.put("message", "A 6-digit verification code has been sent to " + user.getEmail() + ".");
        if (otpDevExpose && !brevoEmailService.isConfigured()) {
            response.put("devOtp", code);
        }
        return response;
    }

    @PostMapping("/signup")
    public ResponseEntity<?> registerUser(@RequestBody Map<String, String> request) {
        if (request == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Request body is required."));
        }
        String email = InputSanitizer.normalizeEmail(request.get("email"));
        String password = request.get("password");
        String fullName = request.get("fullName");
        String requestedRole = request.get("role");

        if (!InputSanitizer.isValidEmail(email)) {
            return ResponseEntity.badRequest().body(Map.of("message", "A valid email address is required."));
        }
        if (password == null || password.length() < 6) {
            return ResponseEntity.badRequest().body(Map.of("message", "Password must be at least 6 characters."));
        }
        if (InputSanitizer.isBlank(fullName)) {
            return ResponseEntity.badRequest().body(Map.of("message", "Full name is required."));
        }

        String avatarUrl = request.get("avatarUrl");
        if (!InputSanitizer.isSafeImageUrl(avatarUrl)) {
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid or oversized avatar image."));
        }

        // Self-signup can never assign Admin
        String role = "Faculty / Staff".equals(requestedRole) ? "Faculty / Staff" : "Student";

        Optional<User> existingOpt = userRepository.findByEmail(email);
        User user;
        if (existingOpt.isPresent()) {
            User existing = existingOpt.get();
            if (!Boolean.FALSE.equals(existing.getEmailVerified())) {
                return ResponseEntity.badRequest().body(Map.of("message", "Email address already in use."));
            }
            // Refresh unverified account details so user can complete verification
            existing.setPassword(passwordEncoder.encode(password));
            existing.setFullName(fullName.trim());
            existing.setRole(role);
            if (avatarUrl != null) {
                existing.setAvatarUrl(avatarUrl.trim());
            }
            user = userRepository.save(existing);
        } else {
            user = new User(email, passwordEncoder.encode(password), fullName.trim(), role);
            if (avatarUrl != null) {
                user.setAvatarUrl(avatarUrl.trim());
            }
            user.setEmailVerified(!otpRequired);
            user = userRepository.save(user);
        }

        if (!otpRequired) {
            loginHistoryRepository.save(new LoginHistory(user.getId(), user.getEmail(), user.getFullName(), "SIGNUP", null));
            String token = tokenProvider.generateToken(user.getEmail(), user.getRole(), user.getFullName());
            Map<String, Object> response = new HashMap<>();
            response.put("otpRequired", false);
            response.put("token", token);
            response.put("user", buildUserMap(user));
            return ResponseEntity.ok(response);
        }

        try {
            return ResponseEntity.ok(issueOtpChallenge(user, "SIGNUP"));
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(Map.of("message", ex.getMessage()));
        }
    }

    @PostMapping("/login")
    public ResponseEntity<?> authenticateUser(@RequestBody Map<String, String> request, HttpServletRequest httpRequest) {
        if (request == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Email and password are required."));
        }
        String email = InputSanitizer.normalizeEmail(request.get("email"));
        String password = request.get("password");

        if (InputSanitizer.isBlank(email) || password == null || password.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Email and password are required."));
        }

        String rateKey = httpRequest.getRemoteAddr() + "|" + email;
        if (isRateLimited(rateKey)) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("message", "Too many failed login attempts. Please try again in a few minutes."));
        }

        Optional<User> userOpt = userRepository.findByEmail(email);
        if (userOpt.isEmpty() || !passwordEncoder.matches(password, userOpt.get().getPassword())) {
            recordFailure(rateKey);
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid email or password."));
        }

        loginFailures.remove(rateKey);
        User user = userOpt.get();

        if (!otpRequired || Boolean.TRUE.equals(user.getEmailVerified())) {
            user.setLastLogin(LocalDateTime.now(ZoneOffset.UTC));
            userRepository.save(user);
            loginHistoryRepository.save(new LoginHistory(user.getId(), user.getEmail(), user.getFullName(), "LOGIN", null));
            String token = tokenProvider.generateToken(user.getEmail(), user.getRole(), user.getFullName());
            Map<String, Object> response = new HashMap<>();
            response.put("otpRequired", false);
            response.put("token", token);
            response.put("user", buildUserMap(user));
            return ResponseEntity.ok(response);
        }

        try {
            return ResponseEntity.ok(issueOtpChallenge(user, "LOGIN"));
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(Map.of("message", ex.getMessage()));
        }
    }

    private OtpCheckResult validateAndConsumeOtp(String challengeToken, String otp, boolean resetFlow) {
        String restartMsg = resetFlow
                ? "Verification session expired. Please request a new password reset."
                : "Verification session expired. Please sign in again.";

        if (InputSanitizer.isBlank(challengeToken) || !tokenProvider.validateOtpChallengeToken(challengeToken)) {
            return new OtpCheckResult(null, null, ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", restartMsg)));
        }
        if (otp == null || !otp.matches("^\\d{6}$")) {
            return new OtpCheckResult(null, null, ResponseEntity.badRequest()
                    .body(Map.of("message", "Enter a valid 6-digit verification code.")));
        }

        String challengeId = tokenProvider.getChallengeIdFromToken(challengeToken);
        String email = tokenProvider.getUsernameFromToken(challengeToken);

        Optional<EmailOtp> otpOpt = emailOtpRepository.findByChallengeId(challengeId);
        if (otpOpt.isEmpty()) {
            return new OtpCheckResult(null, null, ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Verification challenge not found.")));
        }

        EmailOtp record = otpOpt.get();
        boolean isResetRecord = PURPOSE_PASSWORD_RESET.equalsIgnoreCase(record.getPurpose());
        if (resetFlow != isResetRecord) {
            return new OtpCheckResult(null, null, ResponseEntity.badRequest()
                    .body(Map.of("message", "This verification code is not valid for this action.")));
        }
        if (record.isUsed() || !record.getEmail().equalsIgnoreCase(email)) {
            return new OtpCheckResult(null, null, ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "This verification code is no longer valid. Please request a new one.")));
        }
        if (LocalDateTime.now(ZoneOffset.UTC).isAfter(record.getExpiresAt())) {
            record.setUsed(true);
            emailOtpRepository.save(record);
            return new OtpCheckResult(null, null, ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Verification code expired. Please request a new one.")));
        }
        if (record.getAttempts() >= otpMaxAttempts) {
            record.setUsed(true);
            emailOtpRepository.save(record);
            return new OtpCheckResult(null, null, ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("message", "Too many incorrect codes entered. Please request a new one.")));
        }

        if (!passwordEncoder.matches(otp, record.getOtpHash())) {
            int updatedAttempts = record.getAttempts() + 1;
            record.setAttempts(updatedAttempts);
            if (updatedAttempts >= otpMaxAttempts) {
                record.setUsed(true);
            }
            emailOtpRepository.save(record);
            int remaining = Math.max(0, otpMaxAttempts - updatedAttempts);
            String msg = remaining > 0
                    ? "Incorrect verification code. " + remaining + " attempt(s) remaining."
                    : "Too many incorrect codes entered. Please request a new one.";
            return new OtpCheckResult(null, null, ResponseEntity.badRequest().body(Map.of("message", msg)));
        }

        Optional<User> userOpt = userRepository.findByEmail(email);
        if (userOpt.isEmpty()) {
            return new OtpCheckResult(null, null, ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "User account no longer exists.")));
        }

        record.setUsed(true);
        emailOtpRepository.save(record);
        return new OtpCheckResult(record, userOpt.get(), null);
    }

    @PostMapping("/verify-otp")
    public ResponseEntity<?> verifyOtp(@RequestBody Map<String, String> request) {
        if (request == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Verification payload is required."));
        }
        String challengeToken = request.get("challengeToken");
        String otp = request.get("otp") == null ? "" : request.get("otp").trim();

        OtpCheckResult check = validateAndConsumeOtp(challengeToken, otp, false);
        if (check.error() != null) {
            return check.error();
        }

        EmailOtp record = check.record();
        User user = check.user();
        user.setEmailVerified(true);
        user.setLastLogin(LocalDateTime.now(ZoneOffset.UTC));
        userRepository.save(user);

        String historyAction = "SIGNUP".equalsIgnoreCase(record.getPurpose()) ? "SIGNUP" : "LOGIN";
        loginHistoryRepository.save(new LoginHistory(user.getId(), user.getEmail(), user.getFullName(), historyAction, null));

        String accessToken = tokenProvider.generateToken(user.getEmail(), user.getRole(), user.getFullName());
        Map<String, Object> response = new HashMap<>();
        response.put("token", accessToken);
        response.put("user", buildUserMap(user));
        return ResponseEntity.ok(response);
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<?> forgotPassword(@RequestBody Map<String, String> request, HttpServletRequest httpRequest) {
        String email = request == null ? null : InputSanitizer.normalizeEmail(request.get("email"));
        if (!InputSanitizer.isValidEmail(email)) {
            return ResponseEntity.badRequest().body(Map.of("message", "Please enter a valid email address."));
        }

        String rateKey = "pwreset|" + httpRequest.getRemoteAddr() + "|" + email;
        if (isRateLimited(rateKey)) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("message", "Too many password reset requests. Please try again in a few minutes."));
        }
        recordFailure(rateKey);

        Optional<User> userOpt = userRepository.findByEmail(email);
        if (userOpt.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "No account found with that email address."));
        }

        try {
            Map<String, Object> challenge = issueOtpChallenge(userOpt.get(), PURPOSE_PASSWORD_RESET);
            challenge.put("message", "A 6-digit password reset code has been sent to " + userOpt.get().getEmail() + ".");
            return ResponseEntity.ok(challenge);
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(Map.of("message", ex.getMessage()));
        }
    }

    @PostMapping("/reset-password")
    public ResponseEntity<?> resetPassword(@RequestBody Map<String, String> request, HttpServletRequest httpRequest) {
        if (request == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Password reset payload is required."));
        }
        String challengeToken = request.get("challengeToken");
        String otp = request.get("otp") == null ? "" : request.get("otp").trim();
        String newPassword = request.get("newPassword");

        if (newPassword == null || newPassword.length() < 6) {
            return ResponseEntity.badRequest().body(Map.of("message", "New password must be at least 6 characters."));
        }

        OtpCheckResult check = validateAndConsumeOtp(challengeToken, otp, true);
        if (check.error() != null) {
            return check.error();
        }

        User user = check.user();
        user.setPassword(passwordEncoder.encode(newPassword));
        user.setEmailVerified(true);
        userRepository.save(user);

        loginFailures.remove(httpRequest.getRemoteAddr() + "|" + user.getEmail());
        return ResponseEntity.ok(Map.of("message", "Password reset successfully. You can now sign in with your new password."));
    }

    @PostMapping("/resend-otp")
    public ResponseEntity<?> resendOtp(@RequestBody Map<String, String> request) {
        if (request == null || InputSanitizer.isBlank(request.get("challengeToken"))) {
            return ResponseEntity.badRequest().body(Map.of("message", "Challenge token is required."));
        }
        String challengeToken = request.get("challengeToken");
        if (!tokenProvider.validateOtpChallengeToken(challengeToken)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Verification session expired. Please sign in again."));
        }

        String challengeId = tokenProvider.getChallengeIdFromToken(challengeToken);
        String email = tokenProvider.getUsernameFromToken(challengeToken);

        Optional<EmailOtp> otpOpt = emailOtpRepository.findByChallengeId(challengeId);
        if (otpOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "Verification session not found."));
        }

        EmailOtp record = otpOpt.get();
        if (record.isUsed() || LocalDateTime.now(ZoneOffset.UTC).isAfter(record.getExpiresAt())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Verification session expired. Please sign in again."));
        }
        if (record.getResendCount() >= MAX_RESENDS) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("message", "Resend limit reached. Please start over."));
        }

        long elapsed = Duration.between(record.getLastSentAt(), LocalDateTime.now(ZoneOffset.UTC)).getSeconds();
        if (elapsed < resendCooldownSeconds) {
            long wait = resendCooldownSeconds - elapsed;
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("message", "Please wait " + wait + " seconds before requesting a new code."));
        }

        Optional<User> userOpt = userRepository.findByEmail(email);
        if (userOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "User account no longer exists."));
        }

        String newCode = generateSixDigitOtp();
        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);
        record.setOtpHash(passwordEncoder.encode(newCode));
        record.setAttempts(0);
        record.setResendCount(record.getResendCount() + 1);
        record.setLastSentAt(now);
        record.setExpiresAt(now.plusSeconds(otpExpirationSeconds));
        emailOtpRepository.save(record);

        try {
            User user = userOpt.get();
            brevoEmailService.sendOtpEmail(user.getEmail(), user.getFullName(), newCode, record.getPurpose());
            Map<String, Object> response = new HashMap<>();
            response.put("message", "A new 6-digit verification code has been sent to " + user.getEmail() + ".");
            response.put("expiresInSeconds", otpExpirationSeconds);
            response.put("resendCooldownSeconds", resendCooldownSeconds);
            if (otpDevExpose && !brevoEmailService.isConfigured()) {
                response.put("devOtp", newCode);
            }
            return ResponseEntity.ok(response);
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(Map.of("message", ex.getMessage()));
        }
    }

    @GetMapping("/profile")
    public ResponseEntity<?> getProfile(Authentication authentication) {
        User user = getAuthenticatedUser(authentication);
        if (user == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "Unauthorized"));
        }
        return ResponseEntity.ok(buildUserMap(user));
    }

    @PutMapping("/profile")
    public ResponseEntity<?> updateProfile(Authentication authentication, @RequestBody Map<String, String> request) {
        User user = getAuthenticatedUser(authentication);
        if (user == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "Unauthorized"));
        }
        if (request == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Request body is required."));
        }

        if (request.containsKey("fullName")) {
            String fullName = request.get("fullName");
            if (InputSanitizer.isBlank(fullName)) {
                return ResponseEntity.badRequest().body(Map.of("message", "Full name cannot be empty."));
            }
            user.setFullName(fullName.trim());
        }

        String avatar = request.containsKey("avatarUrl") ? request.get("avatarUrl") : request.get("avatar_url");
        if (avatar != null) {
            if (!InputSanitizer.isSafeImageUrl(avatar)) {
                return ResponseEntity.badRequest().body(Map.of("message", "Invalid or oversized avatar image."));
            }
            user.setAvatarUrl(avatar.trim());
        }
        userRepository.save(user);

        String newToken = tokenProvider.generateToken(user.getEmail(), user.getRole(), user.getFullName());

        Map<String, Object> response = new HashMap<>();
        response.put("token", newToken);
        response.put("user", buildUserMap(user));
        return ResponseEntity.ok(response);
    }

    @PutMapping("/password")
    public ResponseEntity<?> changePassword(Authentication authentication, @RequestBody Map<String, String> request) {
        User user = getAuthenticatedUser(authentication);
        if (user == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "Unauthorized"));
        }
        if (request == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Request body is required."));
        }

        String currentPassword = request.get("currentPassword");
        String newPassword = request.get("newPassword");

        if (currentPassword == null || newPassword == null || newPassword.length() < 6) {
            return ResponseEntity.badRequest().body(Map.of("message", "New password must be at least 6 characters."));
        }
        if (!passwordEncoder.matches(currentPassword, user.getPassword())) {
            return ResponseEntity.badRequest().body(Map.of("message", "Current password is incorrect."));
        }

        user.setPassword(passwordEncoder.encode(newPassword));
        userRepository.save(user);

        return ResponseEntity.ok(Map.of("message", "Password updated successfully"));
    }
}
