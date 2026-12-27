package com.property.transaction.domain;

import jakarta.persistence.*;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.AllArgsConstructor;

import java.time.LocalDateTime;

/**
 * A proposed grouping of bank transactions that the user should confirm
 * all belong to one category.
 */
@Entity
@Table(name = "category_confirmation_batches")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class CategoryConfirmationBatch {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "detection_job_id", nullable = false)
    private Long detectionJobId;

    @Column(name = "import_batch_id", nullable = false)
    private Long importBatchId;

    @Column(name = "proposed_category", nullable = false, length = 100)
    private String proposedCategory;

    @Column(nullable = false)
    private Double confidence = 0.0;

    @Column(nullable = false)
    private int recordCount = 0;

    @Column(nullable = false, length = 20)
    private String status = "PENDING";   // PENDING, CONFIRMED, REJECTED

    @Column(columnDefinition = "TEXT")
    private String sampleDescription;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    private LocalDateTime resolvedAt;
    private String resolvedBy;
}