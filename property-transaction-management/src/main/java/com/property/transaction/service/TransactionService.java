package com.property.transaction.service;

import com.property.transaction.domain.Property;
import com.property.transaction.domain.Transaction;
import com.property.transaction.domain.User;
import com.property.transaction.dto.TransactionRequest;
import com.property.transaction.dto.TransactionResponse;
import com.property.transaction.repository.PropertyRepository;
import com.property.transaction.repository.TransactionRepository;
import com.property.transaction.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class TransactionService {

    private final TransactionRepository transactionRepository;
    private final PropertyRepository propertyRepository;
    private final UserRepository userRepository;

    public TransactionResponse createTransaction(TransactionRequest request, Long buyerId) {
        Property property = propertyRepository.findById(request.getPropertyId())
                .orElseThrow(() -> new IllegalArgumentException("Property not found: " + request.getPropertyId()));

        User buyer = userRepository.findById(buyerId)
                .orElseThrow(() -> new IllegalArgumentException("Buyer not found: " + buyerId));

        if (property.getStatus() != Property.PropertyStatus.AVAILABLE) {
            throw new IllegalArgumentException("Property is not available for purchase");
        }

        if (property.getOwner().getId().equals(buyerId)) {
            throw new IllegalArgumentException("Cannot purchase your own property");
        }

        Transaction transaction = new Transaction();
        transaction.setProperty(property);
        transaction.setBuyer(buyer);
        transaction.setSeller(property.getOwner());
        transaction.setOfferPrice(request.getOfferPrice());
        transaction.setNotes(request.getNotes());

        property.setStatus(Property.PropertyStatus.UNDER_CONTRACT);
        propertyRepository.save(property);

        Transaction saved = transactionRepository.save(transaction);
        return toResponse(saved);
    }

    public TransactionResponse getTransaction(Long id) {
        Transaction transaction = transactionRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Transaction not found: " + id));
        return toResponse(transaction);
    }

    public TransactionResponse updateTransactionStatus(Long id, Transaction.TransactionStatus status) {
        Transaction transaction = transactionRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Transaction not found: " + id));

        transaction.setStatus(status);
        if (status == Transaction.TransactionStatus.COMPLETED) {
            transaction.setCompletedAt(java.time.LocalDateTime.now());
            transaction.getProperty().setStatus(Property.PropertyStatus.SOLD);
            propertyRepository.save(transaction.getProperty());
        } else if (status == Transaction.TransactionStatus.CANCELLED) {
            transaction.getProperty().setStatus(Property.PropertyStatus.AVAILABLE);
            propertyRepository.save(transaction.getProperty());
        }

        Transaction saved = transactionRepository.save(transaction);
        return toResponse(saved);
    }

    private TransactionResponse toResponse(Transaction transaction) {
        TransactionResponse response = new TransactionResponse();
        response.setId(transaction.getId());
        response.setPropertyId(transaction.getProperty().getId());
        response.setBuyerId(transaction.getBuyer().getId());
        response.setSellerId(transaction.getSeller().getId());
        response.setOfferPrice(transaction.getOfferPrice());
        response.setStatus(transaction.getStatus().name());
        response.setNotes(transaction.getNotes());
        response.setCreatedAt(transaction.getCreatedAt());
        response.setUpdatedAt(transaction.getUpdatedAt());
        response.setCompletedAt(transaction.getCompletedAt());
        return response;
    }
}