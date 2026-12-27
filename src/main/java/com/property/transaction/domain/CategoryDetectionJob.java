package com.property.transaction.domain;

import jakarta.persistence.*;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.AllArgsConstructor;

import java.time.LocalDateTime;

/**
 * Tracks one async category-detection run for a specific import batch.
 */
@Entity
@Table(name = "category_detection_jobs")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class CategoryDetectionJob {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "import_batch_id", nullable = false)
    private Long importBatchId;

    @Column(nullable = false, length = 30)
    private String status = "PENDING";   // PENDING, RUNNING, COMPLETED, FAILED

    @Column(length = 50)
    private String phase;

    @Column(nullable = false)
    private int recordsScanned = 0;

    @Column(nullable = false)
    private int autoCategorized = 0;

    @Column(nullable = false)
    private int needsConfirmation = 0;

    @Column(nullable = false)
    private int categoriesCreated = 0;

    @Column(columnDefinition = "TEXT")
    private String errorMessage;

    private LocalDateTime startedAt;
    private LocalDateTime finishedAt;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();
}