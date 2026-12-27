package com.property.transaction.controller;

import com.property.transaction.dto.CategoryDto;
import com.property.transaction.dto.CategoryRuleDto;
import com.property.transaction.service.CategoryService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.List;

/**
 * Category management: list categories, create user-defined categories,
 * and manage auto-categorization rules.
 */
@RestController
@RequestMapping("/api/v1/categories")
@RequiredArgsConstructor
public class CategoryController {

    private final CategoryService categoryService;

    @GetMapping
    public ResponseEntity<List<CategoryDto>> listCategories(
            @RequestParam(required = false) String type) {
        return ResponseEntity.ok(categoryService.listCategories(type));
    }

    @PostMapping
    public ResponseEntity<CategoryDto> createCategory(@Valid @RequestBody CategoryDto request) {
        CategoryDto created = categoryService.createCategory(request);
        return ResponseEntity.created(URI.create("/api/v1/categories/" + created.getId())).body(created);
    }

    @PutMapping("/{id}")
    public ResponseEntity<CategoryDto> updateCategory(@PathVariable Long id,
                                                      @Valid @RequestBody CategoryDto request) {
        return ResponseEntity.ok(categoryService.updateCategory(id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteCategory(@PathVariable Long id) {
        categoryService.deleteCategory(id);
        return ResponseEntity.noContent().build();
    }

    // --- Rules ---

    @GetMapping("/rules")
    public ResponseEntity<List<CategoryRuleDto>> listRules() {
        return ResponseEntity.ok(categoryService.listRules());
    }

    @PostMapping("/rules")
    public ResponseEntity<CategoryRuleDto> createRule(@Valid @RequestBody CategoryRuleDto request) {
        CategoryRuleDto created = categoryService.createRule(request);
        return ResponseEntity.created(URI.create("/api/v1/categories/rules/" + created.getId())).body(created);
    }

    @PutMapping("/rules/{ruleId}")
    public ResponseEntity<CategoryRuleDto> updateRule(@PathVariable Long ruleId,
                                                      @Valid @RequestBody CategoryRuleDto request) {
        return ResponseEntity.ok(categoryService.updateRule(ruleId, request));
    }

    @DeleteMapping("/rules/{ruleId}")
    public ResponseEntity<Void> deleteRule(@PathVariable Long ruleId) {
        categoryService.deleteRule(ruleId);
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/rules/{ruleId}/toggle")
    public ResponseEntity<CategoryRuleDto> toggleRule(@PathVariable Long ruleId,
                                                      @RequestParam boolean enabled) {
        return ResponseEntity.ok(categoryService.toggleRule(ruleId, enabled));
    }
}