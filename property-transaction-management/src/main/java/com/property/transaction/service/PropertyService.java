package com.property.transaction.service;

import com.property.transaction.domain.Property;
import com.property.transaction.domain.User;
import com.property.transaction.dto.PropertyRequest;
import com.property.transaction.dto.PropertyResponse;
import com.property.transaction.repository.PropertyRepository;
import com.property.transaction.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class PropertyService {

    private final PropertyRepository propertyRepository;
    private final UserRepository userRepository;

    public PropertyResponse createProperty(PropertyRequest request, Long ownerId) {
        User owner = userRepository.findById(ownerId)
                .orElseThrow(() -> new IllegalArgumentException("Owner not found: " + ownerId));

        if (propertyRepository.existsByTitle(request.getTitle())) {
            throw new IllegalArgumentException("Property title already in use: " + request.getTitle());
        }

        Property property = new Property();
        property.setTitle(request.getTitle());
        property.setDescription(request.getDescription());
        property.setAddress(request.getAddress());
        property.setCity(request.getCity());
        property.setState(request.getState());
        property.setZipCode(request.getZipCode());
        property.setType(request.getType());
        property.setPrice(request.getPrice());
        property.setBedrooms(request.getBedrooms());
        property.setBathrooms(request.getBathrooms());
        property.setSquareFootage(request.getSquareFootage());
        property.setOwner(owner);
        property.setPurchaseDate(request.getPurchaseDate());
        property.setPrimaryResidence(request.isPrimaryResidence());
        property.setNotes(request.getNotes());

        Property saved = propertyRepository.save(property);
        return toResponse(saved);
    }

    public PropertyResponse getProperties() {

        /*User owner = userRepository.findById(ownerId)
            .orElseThrow(() -> new IllegalArgumentException("Owner not found: " + ownerId));*/

        return null;
    }

    public PropertyResponse getProperty(Long id) {
        Property property = propertyRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Property not found: " + id));
        return toResponse(property);
    }

    private PropertyResponse toResponse(Property property) {
        PropertyResponse response = new PropertyResponse();
        response.setId(property.getId());
        response.setTitle(property.getTitle());
        response.setDescription(property.getDescription());
        response.setAddress(property.getAddress());
        response.setCity(property.getCity());
        response.setState(property.getState());
        response.setZipCode(property.getZipCode());
        response.setType(property.getType().name());
        response.setPrice(property.getPrice());
        response.setBedrooms(property.getBedrooms());
        response.setBathrooms(property.getBathrooms());
        response.setSquareFootage(property.getSquareFootage());
        response.setStatus(property.getStatus().name());
        response.setOwnerId(property.getOwner().getId());
        response.setPurchaseDate(property.getPurchaseDate());
        response.setPrimaryResidence(property.isPrimaryResidence());
        response.setNotes(property.getNotes());
        response.setCreatedAt(property.getCreatedAt());
        response.setUpdatedAt(property.getUpdatedAt());
        return response;
    }

}