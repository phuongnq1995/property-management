package com.property.transaction.repository;

import com.property.transaction.domain.CategoryConfirmationBatch;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CategoryConfirmationBatchRepository
        extends JpaRepository<CategoryConfirmationBatch, Long> {

    List<CategoryConfirmationBatch> findByImportBatchIdAndStatus(Long importBatchId, String status);

    List<CategoryConfirmationBatch> findByStatus(String status);
}