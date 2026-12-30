package com.property.transaction.dto;

import lombok.Data;

import java.time.Instant;
import java.util.UUID;

@Data
public class JobRunStatusResponse {

    private UUID jobId;

    private Long importBatchId;

    private String fileName;

    private String status;

    private long processedRows;

    private Instant startedAt;

    private Instant completedAt;

    private String errorMessage;
}
