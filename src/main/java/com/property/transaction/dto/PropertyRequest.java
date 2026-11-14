package com.property.transaction.dto;

import com.property.transaction.domain.Property;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Request DTO for creating or updating a property.
 */
@Data
public class PropertyRequest {

    @NotBlank
    private String title;

    private String description;

    @NotBlank
    private String address;

    @NotBlank
    private String city;

    @NotBlank
    private String state;

    @NotBlank
    private String zipCode;

    @NotNull
    private Property.PropertyType type;

    @NotNull
    private BigDecimal price;

    private Integer bedrooms;
    private Integer bathrooms;
    private Integer squareFootage;

    /** Purchase date, if known. */
    private LocalDate purchaseDate;

    /** Whether this is the user's primary residence. */
    private boolean primaryResidence;

    /** Free-form notes (e.g. "rented out", "under renovation"). */
    private String notes;
}