package com.property.transaction.service;

import com.property.transaction.domain.BankTransaction;
import com.property.transaction.domain.CategoryAuditLog;
import com.property.transaction.dto.BankTransactionRecordDto;
import com.property.transaction.repository.BankTransactionRepository;
import com.property.transaction.repository.CategoryAuditLogRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Review workflow: the user inspects auto-tagged records and re-assigns
 * categories. Every manual change is written to the audit log and fed back
 * into CategoryRuleService so future imports categorize more wisely.
 */
@Service
@RequiredArgsConstructor
@Slf4j
@Transactional
public class BankTransactionReviewService {

    private final BankTransactionRepository bankTransactionRepository;
    private final CategoryAuditLogRepository auditLogRepository;
    private final CategoryRuleService categoryRuleService;

    /**
     * Re-categorize a single record. If the record was auto-tagged, the
     * override is used to learn a better rule.
     */
    public BankTransactionRecordDto recategorize(Long transactionId, String newCategory,
                                                 String changedBy, String reason) {
        BankTransaction tx = bankTransactionRepository.findById(transactionId)
                .orElseThrow(() -> new IllegalArgumentException("Bank transaction not found: " + transactionId));

        String oldCategory = tx.getCategory();
        if (newCategory.equals(oldCategory)) {
            return toDto(tx);
        }

        tx.setCategory(newCategory);
        tx.setManualCategory(true);
        tx.setAutoTagged(false);
        tx.setNotes(reason != null ? reason : tx.getNotes());
        tx.setUpdatedAt(java.time.LocalDateTime.now());

        // Audit trail
        CategoryAuditLog audit = new CategoryAuditLog();
        audit.setBankTransaction(tx);
        audit.setOldCategory(oldCategory);
        audit.setNewCategory(newCategory);
        audit.setChangedBy(changedBy);
        audit.setReason(reason);
        auditLogRepository.save(audit);

        // Learn from the correction so future imports are smarter
        if (tx.getMatchedRule() != null || tx.isAutoTagged()) {
            categoryRuleService.learnFromOverride(tx.getMatchedRule(), newCategory, tx.getDescription());
        } else {
            categoryRuleService.learnFromOverride(null, newCategory, tx.getDescription());
        }

        bankTransactionRepository.save(tx);
        return toDto(tx);
    }

    /**
     * Bulk re-categorize: apply the same category to many records at once.
     */
    public int recategorizeBulk(List<Long> ids, String newCategory, String changedBy) {
        int count = 0;
        for (Long id : ids) {
            try {
                recategorize(id, newCategory, changedBy, "Bulk update");
                count++;
            } catch (IllegalArgumentException e) {
                log.warn("Skipping record {}: {}", id, e.getMessage());
            }
        }
        return count;
    }

    public BankTransactionRecordDto getRecord(Long id) {
        BankTransaction tx = bankTransactionRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Bank transaction not found: " + id));
        return toDto(tx);
    }

    public List<BankTransactionRecordDto> getRecordsByBatch(Long batchId) {
        return bankTransactionRepository.findByImportBatchId(batchId).stream()
                .map(this::toDto)
                .toList();
    }

    private BankTransactionRecordDto toDto(BankTransaction tx) {
        BankTransactionRecordDto dto = new BankTransactionRecordDto();
        dto.setId(tx.getId());
        dto.setImportBatchId(tx.getImportBatch().getId());
        dto.setTransactionDate(tx.getTransactionDate());
        dto.setValueDate(tx.getValueDate());
        dto.setDescription(tx.getDescription());
        dto.setReference(tx.getReference());
        dto.setAmount(tx.getAmount());
        dto.setCurrency(tx.getCurrency());
        dto.setRunningBalance(tx.getRunningBalance());
        dto.setCategory(tx.getCategory());
        dto.setManualCategory(tx.isManualCategory());
        dto.setAutoTagged(tx.isAutoTagged());
        dto.setMatchedRule(tx.getMatchedRule());
        dto.setConfidence(tx.getConfidence());
        dto.setDetectionStatus(tx.getDetectionStatus());
        dto.setDetectionConfidence(tx.getDetectionConfidence());
        dto.setConfirmedAt(tx.getConfirmedAt());
        dto.setNotes(tx.getNotes());
        dto.setCreatedAt(tx.getCreatedAt());
        dto.setUpdatedAt(tx.getUpdatedAt());
        return dto;
    }
}