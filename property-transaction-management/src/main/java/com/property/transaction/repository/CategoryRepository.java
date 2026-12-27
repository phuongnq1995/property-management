package com.property.transaction.repository;

import com.property.transaction.domain.Category;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface CategoryRepository extends JpaRepository<Category, Long> {

    List<Category> findByTypeOrderByName(String type);

    List<Category> findBySystemDefinedTrueOrderByName();

    List<Category> findBySystemDefinedFalseOrderByName();

    Optional<Category> findByName(String name);
}