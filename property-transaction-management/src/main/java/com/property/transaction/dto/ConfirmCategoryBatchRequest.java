package com.property.transaction.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.util.List;

/**
 * Body for confirming (or rejecting) a proposed category batch.
 */
public record ConfirmCategoryBatchRequest(

        @NotNull Long batchId,

        String category,

        List<Long> recordIds   // optional: subset of records to apply
) {
}
