package com.property.transaction.repository;

import com.property.transaction.domain.CategoryConfirmationItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CategoryConfirmationItemRepository
        extends JpaRepository<CategoryConfirmationItem, CategoryConfirmationItem.ItemId> {

    List<CategoryConfirmationItem> findByConfirmationBatchId(Long confirmationBatchId);

    List<CategoryConfirmationItem> findByBankTransactionId(Long bankTransactionId);

    void deleteByConfirmationBatchId(Long confirmationBatchId);

    void deleteByBankTransactionIdIn(List<Long> bankTransactionIds);

    long countByConfirmationBatchId(Long confirmationBatchId);
}
