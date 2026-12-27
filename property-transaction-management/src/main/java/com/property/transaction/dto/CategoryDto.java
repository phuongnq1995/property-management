package com.property.transaction.dto;

import lombok.Data;

import java.time.LocalDateTime;

/**
 * A category used to tag bank transaction records.
 * Categories can be user-defined or system-defined.
 */
@Data
public class CategoryDto {

    private Long id;
    private String name;
    private String description;
    private String type;            // INCOME, EXPENSE, TRANSFER
    private boolean systemDefined;  // true if shipped with the app, false if user-created
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}