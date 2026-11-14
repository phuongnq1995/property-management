package com.property.transaction.domain;

import jakarta.persistence.*;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.AllArgsConstructor;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "import_batches")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class ImportBatch {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String fileName;

    @Column(nullable = false)
    private String bankName;

    private LocalDate statementStartDate;
    private LocalDate statementEndDate;

    @Column(nullable = false)
    private String status = "COMPLETED";

    @Column(nullable = false)
    private int totalRecords;

    @Column(nullable = false)
    private int autoTaggedRecords;

    @Column(nullable = false)
    private int manualTaggedRecords;

    @Column(nullable = false)
    private int uncategorizedRecords;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column
    private LocalDateTime updatedAt;
}