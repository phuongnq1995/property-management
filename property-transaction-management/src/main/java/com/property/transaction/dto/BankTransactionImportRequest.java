package com.property.transaction.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.time.LocalDate;

/**
 * Metadata sent when uploading a bank Excel file for import.
 * The actual file bytes are handled by a multipart controller; this DTO
 * carries the descriptive fields for the import batch.
 */
@Data
public class BankTransactionImportRequest {

    @NotBlank
    private String fileName;

    @NotBlank
    private String bankName;

    @NotNull
    private LocalDate statementStartDate;

    @NotNull
    private LocalDate statementEndDate;

    private String notes;
}