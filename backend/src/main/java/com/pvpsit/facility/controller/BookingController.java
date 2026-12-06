package com.pvpsit.facility.controller;

import com.pvpsit.facility.config.BookingTimeParser;
import com.pvpsit.facility.config.InputSanitizer;
import com.pvpsit.facility.model.Booking;
import com.pvpsit.facility.model.User;
import com.pvpsit.facility.repository.BookingRepository;
import com.pvpsit.facility.service.NotificationService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/bookings")
public class BookingController {

    private static final Set<String> VALID_STATUSES = Set.of("Pending", "Confirmed", "Approved", "Rejected");

    @Autowired
    private BookingRepository bookingRepository;

    @Autowired
    private NotificationService notificationService;

    private boolean isSameResource(Booking a, Booking b) {
        if (a.getFacilityId() != null && !a.getFacilityId().isBlank()
                && b.getFacilityId() != null && !b.getFacilityId().isBlank()) {
            return a.getFacilityId().equalsIgnoreCase(b.getFacilityId());
        }
        if (a.getAssetId() != null && !a.getAssetId().isBlank()
                && b.getAssetId() != null && !b.getAssetId().isBlank()) {
            return a.getAssetId().equalsIgnoreCase(b.getAssetId());
        }
        return a.getLocation() != null && b.getLocation() != null
                && a.getLocation().trim().equalsIgnoreCase(b.getLocation().trim());
    }

    private boolean hasConflict(Booking candidate, String excludeId) {
        BookingTimeParser.TimeSlot candidateSlot = BookingTimeParser.parseSlot(candidate.getTime());
        if (candidateSlot == null) {
            return false;
        }
        for (Booking existing : bookingRepository.findAll()) {
            if (excludeId != null && excludeId.equals(existing.getId())) continue;
            if ("Rejected".equalsIgnoreCase(existing.getStatus())) continue;
            if (!isSameResource(candidate, existing)) continue;
            BookingTimeParser.TimeSlot existingSlot = BookingTimeParser.parseSlot(existing.getTime());
            if (BookingTimeParser.overlaps(candidateSlot, existingSlot)) {
                return true;
            }
        }
        return false;
    }

    @GetMapping
    public List<Booking> getAllBookings() {
        return bookingRepository.findAll();
    }

    @PostMapping
    public ResponseEntity<?> createBooking(@RequestBody Booking request, Authentication authentication) {
        if (request == null || InputSanitizer.isBlank(request.getTitle())
                || InputSanitizer.isBlank(request.getTime())
                || InputSanitizer.isBlank(request.getLocation())) {
            return ResponseEntity.badRequest().body(Map.of("message", "Title, time, and location are required."));
        }

        BookingTimeParser.TimeSlot slot;
        try {
            slot = BookingTimeParser.parseSlot(request.getTime());
        } catch (Exception ex) {
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid booking date/time format."));
        }
        if (slot == null || !slot.end().isAfter(slot.start())) {
            return ResponseEntity.badRequest().body(Map.of("message", "End time must be strictly after start time."));
        }

        Booking booking = new Booking();
        booking.setId("BKG-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        booking.setTitle(request.getTitle().trim());
        booking.setTime(request.getTime().trim());
        booking.setLocation(request.getLocation().trim());
        booking.setFacilityId(InputSanitizer.isBlank(request.getFacilityId()) ? null : request.getFacilityId().trim());
        booking.setAssetId(InputSanitizer.isBlank(request.getAssetId()) ? null : request.getAssetId().trim());

        // Always enforce Pending status and authenticated organizer identity server-side
        booking.setStatus("Pending");
        if (authentication != null && authentication.getPrincipal() instanceof User currentUser) {
            booking.setOrganizerEmail(currentUser.getEmail());
            booking.setOrganizer(InputSanitizer.isBlank(request.getOrganizer())
                    ? currentUser.getFullName()
                    : request.getOrganizer().trim());
        } else {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "Unauthorized"));
        }

        if (hasConflict(booking, null)) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("message", "Resource is already booked for the selected time slot."));
        }

        Booking saved = bookingRepository.save(booking);
        notificationService.sendNotificationToRole("Admin",
            "New booking request",
            "A booking request was submitted for " + saved.getLocation() + ".");
        return ResponseEntity.ok(saved);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> updateBookingStatus(@PathVariable String id, @RequestBody Map<String, String> request) {
        String status = request == null ? null : request.get("status");
        if (InputSanitizer.isBlank(status) || VALID_STATUSES.stream().noneMatch(s -> s.equalsIgnoreCase(status.trim()))) {
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid booking status."));
        }
        String normalizedStatus = VALID_STATUSES.stream()
                .filter(s -> s.equalsIgnoreCase(status.trim()))
                .findFirst()
                .orElse(status.trim());

        return bookingRepository.findById(id).<ResponseEntity<?>>map(booking -> {
            if (("Confirmed".equals(normalizedStatus) || "Approved".equals(normalizedStatus))
                    && hasConflict(booking, booking.getId())) {
                return ResponseEntity.status(HttpStatus.CONFLICT)
                        .body(Map.of("message", "Cannot confirm: overlapping booking already exists."));
            }

            booking.setStatus(normalizedStatus);
            Booking saved = bookingRepository.save(booking);

            String title = "Confirmed".equalsIgnoreCase(normalizedStatus)
                ? "Booking confirmed"
                : "Rejected".equalsIgnoreCase(normalizedStatus)
                ? "Booking rejected"
                : "Booking " + normalizedStatus;
            String desc = "Confirmed".equalsIgnoreCase(normalizedStatus)
                ? "Your booking for " + saved.getLocation() + " has been confirmed."
                : "Rejected".equalsIgnoreCase(normalizedStatus)
                ? "Your booking for " + saved.getLocation() + " was rejected by an administrator."
                : "Your booking for " + saved.getLocation() + " changed to " + normalizedStatus + ".";

            String organizerEmail = saved.getOrganizerEmail();
            if (organizerEmail != null && !organizerEmail.trim().isEmpty()) {
                notificationService.sendNotificationToUser(organizerEmail.trim(), title, desc);
            } else {
                notificationService.sendNotificationToRole("Student", title, desc);
            }
            return ResponseEntity.ok(saved);
        }).orElse(ResponseEntity.notFound().build());
    }
}
