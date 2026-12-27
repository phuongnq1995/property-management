package com.property.transaction.dto;

import lombok.Data;

import java.time.LocalDateTime;

/**
 * Status snapshot of an async category-detection run.
 */
@Data
public class CategoryDetectionJobResponse {

    private Long id;
    private Long importBatchId;
    private String status;
    private String phase;
    private int recordsScanned;
    private int autoCategorized;
    private int needsConfirmation;
    private int categoriesCreated;
    private String errorMessage;
    private LocalDateTime startedAt;
    private LocalDateTime finishedAt;
}
