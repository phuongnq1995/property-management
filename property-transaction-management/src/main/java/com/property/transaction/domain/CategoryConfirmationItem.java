package com.property.transaction.domain;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;

/**
 * Join row: which bank transaction belongs to which confirmation batch.
 */
@Entity
@Table(name = "category_confirmation_items")
@IdClass(CategoryConfirmationItem.ItemId.class)
@Data
@NoArgsConstructor
@AllArgsConstructor
public class CategoryConfirmationItem {

    @Id
    @Column(name = "confirmation_batch_id", nullable = false)
    private Long confirmationBatchId;

    @Id
    @Column(name = "bank_transaction_id", nullable = false)
    private Long bankTransactionId;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ItemId implements Serializable {
        private Long confirmationBatchId;
        private Long bankTransactionId;
    }
}
