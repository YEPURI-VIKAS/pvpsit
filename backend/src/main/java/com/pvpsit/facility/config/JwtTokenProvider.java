package com.pvpsit.facility.config;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.HashMap;
import java.util.Map;
import java.util.function.Function;

@Component
public class JwtTokenProvider {

    private static final Logger logger = LoggerFactory.getLogger(JwtTokenProvider.class);
    public static final String TOKEN_TYPE_ACCESS = "ACCESS";
    public static final String TOKEN_TYPE_OTP_CHALLENGE = "OTP_CHALLENGE";

    @Value("${app.jwt.secret:}")
    private String jwtSecret;

    @Value("${app.jwt.expiration-ms:86400000}")
    private long jwtExpirationInMs;

    @Value("${app.otp.expiration-seconds:600}")
    private long otpExpirationSeconds;

    private SecretKey signingKey;

    @PostConstruct
    public void init() {
        String trimmed = jwtSecret == null ? "" : jwtSecret.trim();
        if (trimmed.isEmpty()) {
            logger.warn("APP_JWT_SECRET is not set; generating an ephemeral HS256 signing key for this process.");
            this.signingKey = Keys.secretKeyFor(SignatureAlgorithm.HS256);
            return;
        }

        byte[] keyBytes;
        try {
            byte[] decoded = Decoders.BASE64.decode(trimmed);
            keyBytes = decoded.length >= 32 ? decoded : trimmed.getBytes(StandardCharsets.UTF_8);
        } catch (IllegalArgumentException ex) {
            keyBytes = trimmed.getBytes(StandardCharsets.UTF_8);
        }

        if (keyBytes.length < 32) {
            throw new IllegalStateException("APP_JWT_SECRET must be at least 256 bits (32 bytes).");
        }
        this.signingKey = Keys.hmacShaKeyFor(keyBytes);
    }

    private SecretKey getSigningKey() {
        return signingKey;
    }

    public String generateToken(String email, String role, String fullName) {
        Map<String, Object> claims = new HashMap<>();
        claims.put("role", role);
        claims.put("fullName", fullName);
        claims.put("tokenType", TOKEN_TYPE_ACCESS);
        return createToken(claims, email, jwtExpirationInMs);
    }

    public String generateOtpChallengeToken(String email, String challengeId, String purpose) {
        Map<String, Object> claims = new HashMap<>();
        claims.put("tokenType", TOKEN_TYPE_OTP_CHALLENGE);
        claims.put("challengeId", challengeId);
        claims.put("purpose", purpose);
        return createToken(claims, email, otpExpirationSeconds * 1000L);
    }

    private String createToken(Map<String, Object> claims, String subject, long ttlMs) {
        long now = System.currentTimeMillis();
        return Jwts.builder()
                .setClaims(claims)
                .setSubject(subject)
                .setIssuedAt(new Date(now))
                .setExpiration(new Date(now + ttlMs))
                .signWith(getSigningKey(), SignatureAlgorithm.HS256)
                .compact();
    }

    public String getUsernameFromToken(String token) {
        return getClaimFromToken(token, Claims::getSubject);
    }

    public String getTokenTypeFromToken(String token) {
        return getClaimFromToken(token, claims -> claims.get("tokenType", String.class));
    }

    public String getChallengeIdFromToken(String token) {
        return getClaimFromToken(token, claims -> claims.get("challengeId", String.class));
    }

    public Date getExpirationDateFromToken(String token) {
        return getClaimFromToken(token, Claims::getExpiration);
    }

    public <T> T getClaimFromToken(String token, Function<Claims, T> claimsResolver) {
        final Claims claims = getAllClaimsFromToken(token);
        return claimsResolver.apply(claims);
    }

    private Claims getAllClaimsFromToken(String token) {
        return Jwts.parserBuilder()
                .setSigningKey(getSigningKey())
                .build()
                .parseClaimsJws(token)
                .getBody();
    }

    private Boolean isTokenExpired(String token) {
        final Date expiration = getExpirationDateFromToken(token);
        return expiration.before(new Date());
    }

    public Boolean validateToken(String token, String userEmail) {
        final String username = getUsernameFromToken(token);
        final String tokenType = getTokenTypeFromToken(token);
        return (TOKEN_TYPE_ACCESS.equals(tokenType) && username.equals(userEmail) && !isTokenExpired(token));
    }

    public boolean validateOtpChallengeToken(String token) {
        try {
            final String tokenType = getTokenTypeFromToken(token);
            final String challengeId = getChallengeIdFromToken(token);
            return TOKEN_TYPE_OTP_CHALLENGE.equals(tokenType)
                    && challengeId != null && !challengeId.isBlank()
                    && !isTokenExpired(token);
        } catch (Exception ex) {
            return false;
        }
    }
}
