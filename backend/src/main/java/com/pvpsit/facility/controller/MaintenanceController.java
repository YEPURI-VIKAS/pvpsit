package com.pvpsit.facility.controller;

import com.pvpsit.facility.config.InputSanitizer;
import com.pvpsit.facility.model.MaintenanceTicket;
import com.pvpsit.facility.repository.MaintenanceTicketRepository;
import com.pvpsit.facility.service.NotificationService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/tickets")
public class MaintenanceController {

    private static final Set<String> VALID_PRIORITIES = Set.of("Low", "Medium", "High");
    private static final Set<String> VALID_STATUSES = Set.of("Open", "Pending", "In Progress", "Resolved", "Completed");

    @Autowired
    private MaintenanceTicketRepository ticketRepository;

    @Autowired
    private NotificationService notificationService;

    @GetMapping
    public List<MaintenanceTicket> getAllTickets() {
        return ticketRepository.findAll();
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'FACULTY_STAFF')")
    public ResponseEntity<?> createTicket(@RequestBody MaintenanceTicket ticket) {
        if (ticket == null || InputSanitizer.isBlank(ticket.getTitle())
                || InputSanitizer.isBlank(ticket.getLocation())
                || InputSanitizer.isBlank(ticket.getDate())) {
            return ResponseEntity.badRequest().body(Map.of("message", "Title, location, and date are required."));
        }

        String priority = InputSanitizer.isBlank(ticket.getPriority()) ? "Medium" : ticket.getPriority().trim();
        if (VALID_PRIORITIES.stream().noneMatch(p -> p.equalsIgnoreCase(priority))) {
            return ResponseEntity.badRequest().body(Map.of("message", "Priority must be Low, Medium, or High."));
        }

        String id = InputSanitizer.isBlank(ticket.getId())
                ? "TKT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase()
                : ticket.getId().trim();
        if (ticketRepository.existsById(id)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", "Ticket ID already exists."));
        }

        ticket.setId(id);
        ticket.setTitle(ticket.getTitle().trim());
        ticket.setLocation(ticket.getLocation().trim());
        ticket.setPriority(priority);
        ticket.setStatus("Pending");
        ticket.setDate(ticket.getDate().trim());
        ticket.setAssignedTo(InputSanitizer.isBlank(ticket.getAssignedTo()) ? "Unassigned" : ticket.getAssignedTo().trim());

        MaintenanceTicket saved = ticketRepository.save(ticket);
        notificationService.sendNotificationToRole("Admin",
            "New Maintenance Request",
            "Issue \"" + saved.getTitle() + "\" reported at " + saved.getLocation() + ".");
        return ResponseEntity.ok(saved);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> updateTicketStatus(@PathVariable String id, @RequestBody Map<String, String> request) {
        String status = request == null ? null : request.get("status");
        if (InputSanitizer.isBlank(status) || VALID_STATUSES.stream().noneMatch(s -> s.equalsIgnoreCase(status.trim()))) {
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid ticket status."));
        }
        String normalizedStatus = VALID_STATUSES.stream()
                .filter(s -> s.equalsIgnoreCase(status.trim()))
                .findFirst()
                .orElse(status.trim());

        return ticketRepository.findById(id).<ResponseEntity<?>>map(ticket -> {
            ticket.setStatus(normalizedStatus);
            MaintenanceTicket saved = ticketRepository.save(ticket);
            notificationService.sendNotificationToRole("Student",
                "Maintenance Update",
                "Your ticket \"" + saved.getTitle() + "\" is now " + saved.getStatus() + ".");
            return ResponseEntity.ok(saved);
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> deleteTicket(@PathVariable String id) {
        return ticketRepository.findById(id).map(ticket -> {
            ticketRepository.delete(ticket);
            notificationService.sendNotificationToRole("Admin",
                "Maintenance Ticket Deleted",
                "Ticket \"" + ticket.getTitle() + "\" has been deleted.");
            return ResponseEntity.ok().build();
        }).orElse(ResponseEntity.notFound().build());
    }
}
