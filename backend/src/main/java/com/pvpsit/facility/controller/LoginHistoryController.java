package com.pvpsit.facility.controller;

import com.pvpsit.facility.model.LoginHistory;
import com.pvpsit.facility.repository.LoginHistoryRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/login-history")
public class LoginHistoryController {

    @Autowired
    private LoginHistoryRepository loginHistoryRepository;

    private Map<String, Object> toResponse(LoginHistory entry) {
        Map<String, Object> map = new HashMap<>();
        map.put("id", entry.getId());
        map.put("userId", entry.getUserId());
        map.put("email", entry.getEmail());
        map.put("fullName", entry.getFullName());
        map.put("action", entry.getAction());
        map.put("timestamp", entry.getTimestamp() != null
                ? entry.getTimestamp().atOffset(ZoneOffset.UTC).toInstant().toString()
                : null);
        return map;
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public List<Map<String, Object>> getAllLoginHistory() {
        return loginHistoryRepository.findAllByOrderByTimestampDesc().stream()
                .map(this::toResponse)
                .toList();
    }

    @GetMapping("/user/{userId}")
    @PreAuthorize("hasRole('ADMIN') or #userId == authentication.principal.id")
    public List<Map<String, Object>> getLoginHistoryByUser(@PathVariable Long userId) {
        return loginHistoryRepository.findByUserIdOrderByTimestampDesc(userId).stream()
                .map(this::toResponse)
                .toList();
    }
}
