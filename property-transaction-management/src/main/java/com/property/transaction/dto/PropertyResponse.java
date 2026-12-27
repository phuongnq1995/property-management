package com.property.transaction.dto;

import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Response DTO for a property.
 */
@Data
public class PropertyResponse {

    private Long id;
    private String title;
    private String description;
    private String address;
    private String city;
    private String state;
    private String zipCode;
    private String type;
    private BigDecimal price;
    private Integer bedrooms;
    private Integer bathrooms;
    private Integer squareFootage;
    private String status;
    private Long ownerId;
    private LocalDate purchaseDate;
    private boolean primaryResidence;
    private String notes;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}