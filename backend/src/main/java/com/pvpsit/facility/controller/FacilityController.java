package com.pvpsit.facility.controller;

import com.pvpsit.facility.config.BookingTimeParser;
import com.pvpsit.facility.config.InputSanitizer;
import com.pvpsit.facility.model.Booking;
import com.pvpsit.facility.model.Facility;
import com.pvpsit.facility.repository.BookingRepository;
import com.pvpsit.facility.repository.FacilityRepository;
import com.pvpsit.facility.service.NotificationService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/facilities")
public class FacilityController {

    private static final Set<String> VALID_STATUSES = Set.of("Available", "In Use", "Maintenance");

    @Autowired
    private FacilityRepository facilityRepository;

    @Autowired
    private BookingRepository bookingRepository;

    @Autowired
    private NotificationService notificationService;

    private synchronized void updateFacilityStatuses() {
        List<Facility> facilities = facilityRepository.findAll();
        List<Booking> bookings = bookingRepository.findAll();

        for (Facility facility : facilities) {
            if ("Maintenance".equalsIgnoreCase(facility.getStatus())) {
                continue;
            }

            boolean hasActiveBooking = false;
            for (Booking booking : bookings) {
                boolean matchesFacility = false;
                if (booking.getLocation() != null) {
                    if (booking.getLocation().equalsIgnoreCase(facility.getName()) ||
                        booking.getLocation().equalsIgnoreCase(facility.getId())) {
                        matchesFacility = true;
                    }
                }
                if (booking.getFacilityId() != null && booking.getFacilityId().equalsIgnoreCase(facility.getId())) {
                    matchesFacility = true;
                }

                if (matchesFacility) {
                    String status = booking.getStatus();
                    if (("Approved".equalsIgnoreCase(status) || "Confirmed".equalsIgnoreCase(status) || "Pending".equalsIgnoreCase(status))
                            && BookingTimeParser.isCurrentlyActive(booking.getTime())) {
                        hasActiveBooking = true;
                        break;
                    }
                }
            }

            String targetStatus = hasActiveBooking ? "In Use" : "Available";
            if (!targetStatus.equalsIgnoreCase(facility.getStatus())) {
                facility.setStatus(targetStatus);
                facilityRepository.save(facility);
            }
        }
    }

    @GetMapping
    public List<Facility> getAllFacilities() {
        updateFacilityStatuses();
        return facilityRepository.findAll();
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> createFacility(@RequestBody Facility facility) {
        if (facility == null || InputSanitizer.isBlank(facility.getId())
                || InputSanitizer.isBlank(facility.getName())
                || InputSanitizer.isBlank(facility.getType())
                || facility.getCapacity() == null || facility.getCapacity() <= 0) {
            return ResponseEntity.badRequest().body(Map.of("message", "Valid id, name, type, and positive capacity are required."));
        }
        String id = facility.getId().trim();
        if (facilityRepository.existsById(id)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", "Facility ID already exists."));
        }
        if (!InputSanitizer.isSafeImageUrl(facility.getImage())) {
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid or oversized facility image URL."));
        }

        String status = InputSanitizer.isBlank(facility.getStatus()) ? "Available" : facility.getStatus().trim();
        if (VALID_STATUSES.stream().noneMatch(s -> s.equalsIgnoreCase(status))) {
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid facility status."));
        }

        facility.setId(id);
        facility.setName(facility.getName().trim());
        facility.setType(facility.getType().trim());
        facility.setStatus(status);

        Facility saved = facilityRepository.save(facility);
        notificationService.sendNotification(
            "New Facility Added",
            "Facility \"" + saved.getName() + "\" (Room " + saved.getId() + ") has been added."
        );
        return ResponseEntity.ok(saved);
    }

    @PatchMapping("/{id}")
    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> updateFacility(@PathVariable String id, @RequestBody Facility facilityDetails) {
        if (facilityDetails == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Request body is required."));
        }
        if (facilityDetails.getImage() != null && !InputSanitizer.isSafeImageUrl(facilityDetails.getImage())) {
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid or oversized facility image URL."));
        }
        if (facilityDetails.getCapacity() != null && facilityDetails.getCapacity() <= 0) {
            return ResponseEntity.badRequest().body(Map.of("message", "Capacity must be positive."));
        }
        if (facilityDetails.getStatus() != null && VALID_STATUSES.stream().noneMatch(s -> s.equalsIgnoreCase(facilityDetails.getStatus().trim()))) {
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid facility status."));
        }

        return facilityRepository.findById(id).<ResponseEntity<?>>map(facility -> {
            if (!InputSanitizer.isBlank(facilityDetails.getName())) facility.setName(facilityDetails.getName().trim());
            if (!InputSanitizer.isBlank(facilityDetails.getType())) facility.setType(facilityDetails.getType().trim());
            if (facilityDetails.getCapacity() != null) facility.setCapacity(facilityDetails.getCapacity());
            if (!InputSanitizer.isBlank(facilityDetails.getStatus())) facility.setStatus(facilityDetails.getStatus().trim());
            if (facilityDetails.getImage() != null) facility.setImage(facilityDetails.getImage().trim());
            if (facilityDetails.getEquipment() != null) facility.setEquipment(facilityDetails.getEquipment());
            Facility updated = facilityRepository.save(facility);
            return ResponseEntity.ok(updated);
        }).orElse(ResponseEntity.notFound().build());
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> updateFacilityStatus(@PathVariable String id, @RequestBody Map<String, String> request) {
        String status = request == null ? null : request.get("status");
        if (InputSanitizer.isBlank(status) || VALID_STATUSES.stream().noneMatch(s -> s.equalsIgnoreCase(status.trim()))) {
            return ResponseEntity.badRequest().body(Map.of("message", "Valid status is required (Available, In Use, Maintenance)."));
        }
        String normalized = VALID_STATUSES.stream()
                .filter(s -> s.equalsIgnoreCase(status.trim()))
                .findFirst()
                .orElse(status.trim());
        return facilityRepository.findById(id).<ResponseEntity<?>>map(facility -> {
            facility.setStatus(normalized);
            Facility updated = facilityRepository.save(facility);
            return ResponseEntity.ok(updated);
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> deleteFacility(@PathVariable String id) {
        return facilityRepository.findById(id).map(facility -> {
            facilityRepository.delete(facility);
            notificationService.sendNotification(
                "Facility Removed",
                "Facility \"" + facility.getName() + "\" has been removed."
            );
            return ResponseEntity.ok().build();
        }).orElse(ResponseEntity.notFound().build());
    }
}
