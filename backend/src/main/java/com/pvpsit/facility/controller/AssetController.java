package com.pvpsit.facility.controller;

import com.pvpsit.facility.config.InputSanitizer;
import com.pvpsit.facility.model.Asset;
import com.pvpsit.facility.repository.AssetRepository;
import com.pvpsit.facility.service.NotificationService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/assets")
public class AssetController {

    @Autowired
    private AssetRepository assetRepository;

    @Autowired
    private NotificationService notificationService;

    @GetMapping
    public List<Asset> getAllAssets() {
        return assetRepository.findAll();
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> createAsset(@RequestBody Asset asset) {
        if (asset == null || InputSanitizer.isBlank(asset.getName())
                || InputSanitizer.isBlank(asset.getCategory())
                || InputSanitizer.isBlank(asset.getLocation())) {
            return ResponseEntity.badRequest().body(Map.of("message", "Name, category, and location are required."));
        }
        if (!InputSanitizer.isSafeImageUrl(asset.getImage())) {
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid or oversized asset image."));
        }

        String id = InputSanitizer.isBlank(asset.getId())
                ? "AST-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase()
                : asset.getId().trim();
        if (assetRepository.existsById(id)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", "Asset ID already exists."));
        }

        asset.setId(id);
        asset.setName(asset.getName().trim());
        asset.setCategory(asset.getCategory().trim());
        asset.setLocation(asset.getLocation().trim());
        asset.setStatus(InputSanitizer.isBlank(asset.getStatus()) ? "Active" : asset.getStatus().trim());

        Asset saved = assetRepository.save(asset);
        notificationService.sendNotificationToRole("Admin",
            "New Asset Registered",
            "Asset \"" + saved.getName() + "\" (" + saved.getId() + ") has been added to inventory.");
        return ResponseEntity.ok(saved);
    }

    @PatchMapping("/{id}")
    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> updateAsset(@PathVariable String id, @RequestBody Asset assetDetails) {
        if (assetDetails == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Request body is required."));
        }
        if (assetDetails.getImage() != null && !InputSanitizer.isSafeImageUrl(assetDetails.getImage())) {
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid or oversized asset image."));
        }

        return assetRepository.findById(id).<ResponseEntity<?>>map(asset -> {
            if (!InputSanitizer.isBlank(assetDetails.getName())) asset.setName(assetDetails.getName().trim());
            if (!InputSanitizer.isBlank(assetDetails.getCategory())) asset.setCategory(assetDetails.getCategory().trim());
            if (!InputSanitizer.isBlank(assetDetails.getLocation())) asset.setLocation(assetDetails.getLocation().trim());
            if (!InputSanitizer.isBlank(assetDetails.getStatus())) asset.setStatus(assetDetails.getStatus().trim());
            if (assetDetails.getPurchaseDate() != null) asset.setPurchaseDate(assetDetails.getPurchaseDate().trim());
            if (assetDetails.getImage() != null) asset.setImage(assetDetails.getImage().trim());
            Asset updated = assetRepository.save(asset);
            return ResponseEntity.ok(updated);
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> deleteAsset(@PathVariable String id) {
        return assetRepository.findById(id).map(asset -> {
            assetRepository.delete(asset);
            notificationService.sendNotificationToRole("Admin",
                "Asset Removed",
                "Asset \"" + asset.getName() + "\" has been deleted from inventory.");
            return ResponseEntity.ok().build();
        }).orElse(ResponseEntity.notFound().build());
    }
}
