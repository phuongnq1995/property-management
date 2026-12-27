package com.property.transaction.domain;

import jakarta.persistence.*;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.AllArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "bank_transactions")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class BankTransaction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "import_batch_id", nullable = false)
    private ImportBatch importBatch;

    @Column(nullable = false)
    private LocalDate transactionDate;

    private LocalDate valueDate;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String description;

    private String reference;

    @Column(nullable = false)
    private BigDecimal amount;

    @Column(nullable = false)
    private String currency = "USD";

    private BigDecimal runningBalance;

    private String category;

    @Column(nullable = false)
    private boolean manualCategory = false;

    @Column(nullable = false)
    private boolean autoTagged = false;

    private String matchedRule;

    private Double confidence;

    /** PENDING / AUTO / NEEDS_CONFIRMATION / CONFIRMED / SKIPPED */
    @Column(name = "detection_status", length = 30)
    private String detectionStatus = "PENDING";

    @Column(name = "detection_confidence")
    private Double detectionConfidence;

    @Column(name = "confirmed_at")
    private LocalDateTime confirmedAt;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column
    private LocalDateTime updatedAt;
}