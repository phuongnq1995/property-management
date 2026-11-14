package com.property.transaction.repository;

import com.property.transaction.domain.Property;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface PropertyRepository extends JpaRepository<Property, Long> {

    Optional<Property> findByTitle(String title);

    Optional<Property> findByCityAndState(String city, String state);

    boolean existsByTitle(String title);
}