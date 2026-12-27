package com.property.transaction.controller;

import com.property.transaction.dto.PropertyRequest;
import com.property.transaction.dto.PropertyResponse;
import com.property.transaction.service.PropertyService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;

@RestController
@RequestMapping("/api/v1/properties")
@RequiredArgsConstructor
public class PropertyController {

    private final PropertyService propertyService;

    @PostMapping
    public ResponseEntity<PropertyResponse> createProperty(
            @Valid @RequestBody PropertyRequest request,
            @RequestHeader("X-User-Id") Long ownerId) {
        PropertyResponse created = propertyService.createProperty(request, ownerId);
        return ResponseEntity.created(URI.create("/api/v1/properties/" + created.getId())).body(created);
    }

    @GetMapping("/{id}")
    public ResponseEntity<PropertyResponse> getProperty(@PathVariable Long id) {
        return ResponseEntity.ok(propertyService.getProperty(id));
    }

    @GetMapping
    public ResponseEntity<PropertyResponse> getProperties() {
        return ResponseEntity.ok(propertyService.getProperties());
    }
}