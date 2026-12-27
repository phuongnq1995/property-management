package com.property.transaction.dto;

import lombok.Data;

@Data
public class UserResponse {

    private Long id;
    private String email;
    private String fullName;
    private String role;
    private boolean active;
    private String language;
    private String currency;
}