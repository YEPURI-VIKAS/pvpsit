package com.pvpsit.facility.controller;

import com.pvpsit.facility.config.InputSanitizer;
import com.pvpsit.facility.model.User;
import com.pvpsit.facility.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.ZoneOffset;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/users")
@PreAuthorize("hasRole('ADMIN')")
public class UserController {

    private static final Set<String> VALID_ROLES = Set.of("Student", "Faculty / Staff", "Admin");
    private static final int MAX_ADMINS = 3;

    @Autowired
    private UserRepository userRepository;

    @GetMapping
    public List<Map<String, Object>> getAllUsers() {
        return userRepository.findAll().stream().map(user -> {
            Map<String, Object> map = new HashMap<>();
            map.put("id", user.getId());
            map.put("email", user.getEmail());
            map.put("fullName", user.getFullName());
            map.put("role", user.getRole());
            map.put("createdAt", user.getCreatedAt() != null
                    ? user.getCreatedAt().atOffset(ZoneOffset.UTC).toInstant().toString()
                    : null);
            map.put("lastLogin", user.getLastLogin() != null
                    ? user.getLastLogin().atOffset(ZoneOffset.UTC).toInstant().toString()
                    : null);
            map.put("avatarUrl", user.getAvatarUrl());
            return map;
        }).collect(Collectors.toList());
    }

    @PatchMapping("/{id}/role")
    public ResponseEntity<?> updateUserRole(@PathVariable Long id, @RequestBody Map<String, String> request) {
        String requestedRole = request == null ? null : request.get("role");
        if (InputSanitizer.isBlank(requestedRole) || !VALID_ROLES.contains(requestedRole.trim())) {
            return ResponseEntity.badRequest().body(Map.of("message", "Role must be Student, Faculty / Staff, or Admin."));
        }
        String newRole = requestedRole.trim();

        Optional<User> userOpt = userRepository.findById(id);
        if (userOpt.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        User user = userOpt.get();

        if ("Admin".equals(newRole) && !"Admin".equals(user.getRole())) {
            long adminCount = userRepository.findAll().stream()
                    .filter(u -> "Admin".equals(u.getRole()))
                    .count();
            if (adminCount >= MAX_ADMINS) {
                return ResponseEntity.badRequest().body(Map.of("message", "Maximum of 3 Admin accounts allowed."));
            }
        }

        user.setRole(newRole);
        userRepository.save(user);
        return ResponseEntity.ok(Map.of("message", "Role updated successfully"));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteUser(@PathVariable Long id, Authentication authentication) {
        if (authentication != null && authentication.getPrincipal() instanceof User currentUser
                && currentUser.getId() != null && currentUser.getId().equals(id)) {
            return ResponseEntity.badRequest().body(Map.of("message", "Cannot delete your own active administrator account."));
        }
        if (!userRepository.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        userRepository.deleteById(id);
        return ResponseEntity.ok(Map.of("message", "User deleted successfully"));
    }
}
