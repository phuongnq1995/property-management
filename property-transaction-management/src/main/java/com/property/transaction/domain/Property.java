package com.property.transaction.domain;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.AllArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "properties")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class Property {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    private String title;

    @Column(columnDefinition = "TEXT")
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
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private PropertyType type;

    @NotNull
    private BigDecimal price;

    private Integer bedrooms;
    private Integer bathrooms;
    private Integer squareFootage;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private PropertyStatus status = PropertyStatus.AVAILABLE;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "owner_id", nullable = false)
    private User owner;

    /** Date the property was purchased, if known. */
    private LocalDate purchaseDate;

    /** Whether this is the owner's primary residence. */
    @Column(nullable = false)
    private boolean primaryResidence;

    /** Free-form notes, e.g. "rented out", "under renovation". */
    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column
    private LocalDateTime updatedAt;

    public enum PropertyType {
        HOUSE,
        APARTMENT,
        CONDO,
        LAND,
        COMMERCIAL
    }

    public enum PropertyStatus {
        AVAILABLE,
        UNDER_CONTRACT,
        SOLD,
        DELISTED
    }
}